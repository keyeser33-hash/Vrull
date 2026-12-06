// PDF-ja e raportit mujor (V120, SPEC §0.3m), e shkruar nga vetë app-i, pa varësi: PDF 1.4 me një faqe A4
// (595 × 842 pt) për çdo JPEG. JPEG-u hyn i paprekur si imazh `/DCTDecode` dhe mbush faqen; struktura është ajo
// e specifikimit (ISO 32000-1, §7.5): koka me një koment binar, objektet, tabela `xref` me offset-et në bajtë,
// `trailer`, `startxref` dhe `%%EOF`. Objektet: 1 katalogu, 2 faqet, pastaj për çdo faqe: faqja, imazhi, përmbajtja.

/** Faqja A4 në pikat e PDF-së. */
export const A4 = { width: 595, height: 842 } as const

export interface PdfPage {
  jpeg: Uint8Array
  /** Përmasat e JPEG-ut në px. */
  width: number
  height: number
}

const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0))

export function pdfFromJpegs(pages: readonly PdfPage[]): Uint8Array {
  if (pages.length === 0) throw new Error('PDF pa faqe')
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const write = (bytes: Uint8Array) => {
    chunks.push(bytes)
    length += bytes.length
  }
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length
    if (stream) {
      write(ascii(`${id} 0 obj\n${body}\nstream\n`))
      write(stream)
      write(ascii('\nendstream\nendobj\n'))
    } else write(ascii(`${id} 0 obj\n${body}\nendobj\n`))
  }

  // Koka; komenti me bajtë mbi 127 u thotë programeve që skedari është binar.
  write(ascii('%PDF-1.4\n'))
  write(Uint8Array.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  const pageId = (index: number) => 3 + index * 3
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, `<< /Type /Pages /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(' ')}] /Count ${pages.length} >>`)
  pages.forEach((page, index) => {
    const id = pageId(index)
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${id + 2} 0 R >>`,
    )
    object(
      id + 1,
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>`,
      page.jpeg,
    )
    // Imazhi mbush faqen: matrica e shkallëzon nga 1 × 1 në 595 × 842 pt.
    const content = ascii(`q ${A4.width} 0 0 ${A4.height} 0 0 cm /Im0 Do Q`)
    object(id + 2, `<< /Length ${content.length} >>`, content)
  })

  const size = offsets.length
  const xref = length
  // Çdo rresht i tabelës ka saktësisht 20 bajtë: 10 shifra, 5 shifra, shkronja dhe "\r\n".
  const rows = ['0000000000 65535 f\r\n', ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n\r\n`)]
  write(ascii(`xref\n0 ${size}\n${rows.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`))

  const bytes = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.length
  }
  return bytes
}
