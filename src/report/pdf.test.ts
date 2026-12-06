import { pdfFromJpegs } from './pdf'

// PDF-ja e raportit mujor (V120, SPEC §0.3m), e shkruar nga app-i pa varësi: PDF 1.4 me një faqe A4 (595 × 842 pt)
// për çdo JPEG (`/XObject /Image /DCTDecode`). Prova e lexon strukturën si një lexues PDF: koka, faqet, `xref` me
// offset-et e sakta, `trailer`, `startxref` dhe `%%EOF`.

/** Një "JPEG" i vogël me bajtë jashtë ASCII-së, që prova të shohë që rrjedha kopjohet bajt pas bajti. */
const jpeg = (seed: number, length = 64) => Uint8Array.from({ length }, (_, index) => (index === 0 ? 0xff : index === 1 ? 0xd8 : (seed * 31 + index * 7) % 256))

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')

function parse(bytes: Uint8Array) {
  const text = latin1(bytes)
  const startxref = Number(/startxref\n(\d+)\n%%EOF\n?$/.exec(text)?.[1])
  const table = text.slice(startxref)
  const header = /^xref\n0 (\d+)\n/.exec(table)
  const size = Number(header?.[1])
  const entries = table
    .slice(header![0].length)
    .match(/.{20}/gs)!
    .slice(0, size)
  return { text, startxref, table, size, entries }
}

describe('PDF-ja nga JPEG-të', () => {
  const pages = [
    { jpeg: jpeg(1), width: 1190, height: 1684 },
    { jpeg: jpeg(2, 80), width: 1190, height: 1684 },
  ]

  it('fillon me %PDF-1.4 dhe mbaron me %%EOF; një /Type /Page për çdo JPEG dhe /Count', () => {
    const bytes = pdfFromJpegs(pages)
    const { text } = parse(bytes)
    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.endsWith('%%EOF\n')).toBe(true)
    expect(text.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(2)
    expect(text.match(/\/Type \/Pages\b/g)).toHaveLength(1)
    expect(text).toContain('/Count 2')
    expect(text.match(/\/MediaBox \[0 0 595 842\]/g)).toHaveLength(2)
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(2)
    expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(2)
    expect(text).toContain('/Width 1190 /Height 1684')
    expect(text).toContain('/Root 1 0 R')
  })

  it('xref: çdo offset tregon te "N 0 obj", startxref te "xref"', () => {
    const bytes = pdfFromJpegs(pages)
    const { text, startxref, table, size, entries } = parse(bytes)
    expect(text.slice(startxref, startxref + 4)).toBe('xref')
    expect(entries[0]).toBe('0000000000 65535 f\r\n')
    expect(size).toBe(1 + 2 + 3 * 2)
    entries.slice(1).forEach((entry, index) => {
      expect(entry).toMatch(/^\d{10} 00000 n\r\n$/)
      const offset = Number(entry.slice(0, 10))
      expect(text.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`)
    })
    expect(table).toMatch(new RegExp(`trailer\\n<< /Size ${size} /Root 1 0 R >>\\nstartxref\\n${startxref}\\n%%EOF\\n$`))
  })

  it('rrjedha e imazhit është JPEG-u i paprekur, me /Length e saktë; faqja e mbush me /Im0 Do', () => {
    const bytes = pdfFromJpegs(pages)
    const { text } = parse(bytes)
    const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)]
    const images = streams.filter((match) => text.slice(text.lastIndexOf('obj', match.index), match.index).includes('/Image'))
    expect(images).toHaveLength(2)
    images.forEach((match, index) => {
      const start = match.index! + match[0].length
      const length = Number(match[1])
      expect(length).toBe(pages[index].jpeg.length)
      expect(Array.from(bytes.slice(start, start + length))).toEqual(Array.from(pages[index].jpeg))
      expect(text.slice(start + length, start + length + '\nendstream'.length)).toBe('\nendstream')
    })
    expect(text.match(/q 595 0 0 842 0 0 cm \/Im0 Do Q/g)).toHaveLength(2)
  })

  it('pa faqe nuk ka PDF', () => {
    expect(() => pdfFromJpegs([])).toThrow()
  })
})
