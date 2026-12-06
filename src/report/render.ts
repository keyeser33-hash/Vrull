import type { I18n } from '@/i18n'
import { drawOps, loadFonts, measurer, oledPalette, type SpacedContext } from '@/share/render'
import type { MonthReport } from './month'
import { PAGE, reportPages } from './pages'
import type { PdfPage } from './pdf'

// Vizatimi i faqeve të raportit mujor (V120) me Canvas 2D, si karta e javës (`share/render.ts`): tema OLED nga
// tokenat, fontet e paketuara, shenja e Vrullit. Çdo faqe del JPEG (cilësia 0,9), gati për `pdfFromJpegs`.

const QUALITY = 0.9

function dataUrlBytes(url: string): Uint8Array {
  return Uint8Array.from(atob(url.split(',')[1] ?? ''), (char) => char.charCodeAt(0))
}

/** JPEG-u i canvas-it si bajtë; `toDataURL` kur shfletuesi s'ka `toBlob`. */
async function jpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  if (typeof canvas.toBlob !== 'function') return dataUrlBytes(canvas.toDataURL('image/jpeg', QUALITY))
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob) return dataUrlBytes(canvas.toDataURL('image/jpeg', QUALITY))
  return new Uint8Array(await blob.arrayBuffer())
}

/** Faqet si JPEG 1190 × 1684; null kur shfletuesi nuk vizaton (pa canvas ose pa CSS). */
export async function renderReportPages(report: MonthReport, i18n: Pick<I18n, 't' | 'fmt' | 'lang'>): Promise<PdfPage[] | null> {
  const canvas = document.createElement('canvas')
  canvas.width = PAGE.width
  canvas.height = PAGE.height
  let ctx: SpacedContext | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return null
  }
  const palette = oledPalette()
  if (!ctx || !palette) return null
  await loadFonts()
  const pages: PdfPage[] = []
  for (const ops of reportPages(report, i18n, measurer(ctx))) {
    drawOps(ctx, ops, palette)
    pages.push({ jpeg: await jpegBytes(canvas), width: PAGE.width, height: PAGE.height })
  }
  return pages
}
