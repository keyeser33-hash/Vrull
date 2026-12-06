import type { I18n } from '@/i18n'
import { APP_NAME } from '@/lib/app-name'
import { DISPLAY, type DrawOp, font, type Measure, TEXT, wrap } from '@/share/week-card'
import type { MonthReport } from './month'
import { A4 } from './pdf'
import { monthRangeText, monthTitle, type ReportRow, type ReportSection, type ReportStat, reportSections } from './sections'

// Faqet e PDF-së së raportit mujor (V120, SPEC §0.3m): si karta e javës (`weekCardLayout`), vendosja jeton këtu pa
// canvas (me prova) dhe vizatimi te `report/render.ts`. Një faqe A4 (595 × 842 pt) vizatohet në 1190 × 1684 px
// (2 px për pt), që teksti të mbetet i mprehtë në JPEG. Çdo faqe: shenja dhe VRULL lart, periudha djathtas; faqja e
// parë merr "Raporti i muajit" dhe muajin me shkronja të mëdha mbi vijat e shpejtësisë. Pjesët vijnë me radhë
// (`reportSections`): titulli me vijën sipër, numrat në tri kolona, pastaj rreshtat; një pjesë që s'nxë kalon në
// faqen tjetër pa u ndarë nga titulli i saj. Poshtë djathtas "Faqja 1 nga 2".

/** Madhësia e faqes në px: A4 × 2. */
export const PAGE = { width: 1190, height: 1684 } as const

const S = PAGE.width / A4.width
const PAD = 40 * S
const INNER = PAGE.width - 2 * PAD
const FOOTER_SIZE = 9 * S
const FOOTER_BASELINE = PAGE.height - PAD
/** Fundi i përmbajtjes: mbi numrin e faqes. */
const BOTTOM = FOOTER_BASELINE - FOOTER_SIZE - 16 * S
const GAP = 12 * S
const COLUMN = (INNER - 2 * GAP) / 3
const RULE = Math.max(2, Math.round(S))

interface Block {
  height: number
  /** Mbetet në të njëjtën faqe me bllokun pas tij (titulli i pjesës, titulli i rreshtave). */
  keep?: boolean
  draw(top: number): DrawOp[]
}

/** Teksti i shkurtuar me "…" kur kalon `width`. */
function fit(text: string, width: number, fontSpec: string, measure: Measure, spacing = 0): string {
  if (measure(text, fontSpec, spacing) <= width) return text
  let cut = text
  while (cut.length > 1 && measure(`${cut}…`, fontSpec, spacing) > width) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

const text = (value: string, x: number, y: number, fontSpec: string, color: 'foreground' | 'muted' | 'ember', align: 'left' | 'right' = 'left', letterSpacing = 0): DrawOp => ({
  kind: 'text',
  text: value,
  x,
  y,
  font: fontSpec,
  color,
  align,
  letterSpacing,
})

function sectionHead(title: string, upper: (text: string) => string, measure: Measure): Block {
  const size = 12 * S
  const labelFont = font(700, size, DISPLAY)
  const spacing = 0.06 * size
  return {
    height: 36 * S,
    keep: true,
    draw: (top) => [
      { kind: 'fill', x: PAD, y: top + 4 * S, w: INNER, h: RULE, color: 'border' },
      text(fit(upper(title), INNER, labelFont, measure, spacing), PAD, top + 4 * S + 20 * S, labelFont, 'muted', 'left', spacing),
    ],
  }
}

function statsRow(stats: ReportStat[], measure: Measure): Block {
  const valueSize = 28 * S
  const valueFont = font(800, valueSize, DISPLAY)
  const labelSize = 10 * S
  const labelFont = font(400, labelSize, TEXT)
  const lineHeight = 1.3 * labelSize
  const labels = stats.map((stat) => {
    const lines = wrap(stat.label, COLUMN, labelFont, measure)
    const shown = lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines
    return shown.map((line) => fit(line, COLUMN, labelFont, measure))
  })
  const lines = Math.max(1, ...labels.map((entry) => entry.length))
  const valueBaseline = 0.74 * valueSize
  const firstLabel = valueBaseline + 8 * S + 0.8 * labelSize
  return {
    height: firstLabel + (lines - 1) * lineHeight + 18 * S,
    draw: (top) =>
      stats.flatMap((stat, index) => {
        const x = PAD + index * (COLUMN + GAP)
        return [
          text(fit(stat.value, COLUMN, valueFont, measure), x, top + valueBaseline, valueFont, stat.accent ? 'ember' : 'foreground'),
          ...labels[index].map((line, row) => text(line, x, top + firstLabel + row * lineHeight, labelFont, 'muted')),
        ]
      }),
  }
}

function rowsTitle(title: string, measure: Measure): Block {
  const titleFont = font(400, 10 * S, TEXT)
  return { height: 20 * S, keep: true, draw: (top) => [text(fit(title, INNER, titleFont, measure), PAD, top + 10 * S, titleFont, 'muted')] }
}

function listRow(row: ReportRow, measure: Measure): Block {
  const nameFont = font(400, 13 * S, TEXT)
  const detailFont = font(400, 10 * S, TEXT)
  const valueFont = font(700, 17 * S, DISPLAY)
  const valueWidth = Math.min(measure(row.value, valueFont), INNER * 0.5)
  const nameWidth = INNER - valueWidth - GAP
  return {
    height: 42 * S,
    draw: (top) => [
      { kind: 'fill', x: PAD, y: top, w: INNER, h: Math.max(1, Math.round(S / 2)), color: 'border' },
      text(fit(row.name, nameWidth, nameFont, measure), PAD, top + 18 * S, nameFont, 'foreground'),
      text(fit(row.detail, nameWidth, detailFont, measure), PAD, top + 32 * S, detailFont, 'muted'),
      text(fit(row.value, INNER * 0.5, valueFont, measure), PAD + INNER, top + 26 * S, valueFont, 'foreground', 'right'),
    ],
  }
}

/** Blloqet e një pjese: titulli, numrat tre nga tre, pastaj rreshtat; hapësira pas pjesës. */
function sectionBlocks(section: ReportSection, upper: (text: string) => string, measure: Measure): Block[] {
  const blocks: Block[] = [sectionHead(section.title, upper, measure)]
  for (let index = 0; index < section.stats.length; index += 3) blocks.push(statsRow(section.stats.slice(index, index + 3), measure))
  if (section.rowsTitle && section.rows.length > 0) blocks.push(rowsTitle(section.rowsTitle, measure))
  for (const row of section.rows) blocks.push(listRow(row, measure))
  const last = blocks[blocks.length - 1]
  blocks[blocks.length - 1] = { ...last, height: last.height + 14 * S }
  return blocks
}

/** Faqet e raportit, secila një listë `DrawOp` në 1190 × 1684, në gjuhën e app-it. */
export function reportPages(content: MonthReport, i18n: Pick<I18n, 't' | 'fmt' | 'lang'>, measure: Measure): DrawOp[][] {
  const { t, lang } = i18n
  const upper = (value: string) => value.toLocaleUpperCase(lang)
  const title = monthTitle(i18n, content.month)
  const range = monthRangeText(i18n, content)
  const pages: DrawOp[][] = []
  let ops: DrawOp[] = []
  let y = 0
  let pageTop = 0

  const startPage = () => {
    const first = pages.length === 0
    ops = [{ kind: 'fill', x: 0, y: 0, w: PAGE.width, h: PAGE.height, color: 'background' }]
    pages.push(ops)
    const markSize = 24 * S
    const headMid = PAD + markSize / 2
    // Kreu: shenja, VRULL dhe djathtas periudha (faqja e parë) ose muaji (të tjerat).
    const brandSize = 16 * S
    const brandFont = font(800, brandSize, DISPLAY)
    const brand = upper(APP_NAME)
    const brandX = PAD + markSize + 8 * S
    const brandEnd = brandX + measure(brand, brandFont, 0.02 * brandSize)
    const sideFont = font(400, 10.5 * S, TEXT)
    const side = fit(first ? range : title, PAD + INNER - brandEnd - 16 * S, sideFont, measure)
    let top = PAD + markSize + 20 * S
    if (first) {
      const labelSize = 13 * S
      const labelFont = font(700, labelSize, DISPLAY)
      const labelSpacing = 0.06 * labelSize
      const label = text(fit(upper(t('report.heading')), INNER, labelFont, measure, labelSpacing), PAD, top + 0.86 * labelSize, labelFont, 'muted', 'left', labelSpacing)
      top += 1.3 * labelSize
      let titleSize = 46 * S
      while (titleSize > 30 * S && measure(upper(title), font(800, titleSize, DISPLAY)) > INNER) titleSize *= 0.9
      const titleFont = font(800, titleSize, DISPLAY)
      const heading = text(fit(upper(title), INNER, titleFont, measure), PAD, top + 0.74 * titleSize, titleFont, 'foreground')
      top += 0.9 * titleSize + 22 * S
      const linesX = Math.round(PAGE.width * 0.55)
      ops.push({ kind: 'speed-lines', x: linesX, y: 0, w: PAGE.width - linesX, h: Math.round(top - 8 * S) })
      ops.push({ kind: 'mark', x: PAD, y: PAD, size: markSize })
      ops.push(text(brand, brandX, headMid + 0.36 * brandSize, brandFont, 'foreground', 'left', 0.02 * brandSize))
      ops.push(text(side, PAD + INNER, headMid + 0.36 * 10.5 * S, sideFont, 'muted', 'right'))
      ops.push(label, heading)
    } else {
      ops.push({ kind: 'mark', x: PAD, y: PAD, size: markSize })
      ops.push(text(brand, brandX, headMid + 0.36 * brandSize, brandFont, 'foreground', 'left', 0.02 * brandSize))
      ops.push(text(side, PAD + INNER, headMid + 0.36 * 10.5 * S, sideFont, 'muted', 'right'))
    }
    y = pageTop = top
  }

  startPage()
  const sections = reportSections(content, i18n)
  if (sections.length === 0) {
    const emptyFont = font(400, 13 * S, TEXT)
    wrap(t('report.empty'), INNER, emptyFont, measure).forEach((line, index) => ops.push(text(line, PAD, y + 13 * S + index * 1.4 * 13 * S, emptyFont, 'muted')))
  }
  const blocks = sections.flatMap((section) => sectionBlocks(section, upper, measure))
  blocks.forEach((block, index) => {
    // Titulli i pjesës (dhe i rreshtave) shkon në faqe bashkë me bllokun pas tij.
    let needed = block.height
    for (let next = index; blocks[next]?.keep && next + 1 < blocks.length; next++) needed += blocks[next + 1].height
    if (y + needed > BOTTOM && y > pageTop) startPage()
    ops.push(...block.draw(y))
    y += block.height
  })

  const footerFont = font(400, FOOTER_SIZE, TEXT)
  pages.forEach((page, index) => page.push(text(t('report.page', { page: index + 1, count: pages.length }), PAD + INNER, FOOTER_BASELINE, footerFont, 'muted', 'right')))
  return pages
}
