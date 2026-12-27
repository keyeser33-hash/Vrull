import type { I18n } from '@/i18n'
import { formatWeight, formatWeightNumber, type WeightUnit } from '@/lib/weight-unit'
import type { SharedRecord } from '@/progress/record-share'
import { CARD, DISPLAY, type DrawOp, font, type Measure, TEXT, wrap } from './week-card'

// Karta e rekordit (V232b): 1080 × 1350 me ushtrimin, setin, 1RM-në dhe sa u rrit, datën, trupin me
// muskujt e ushtrimit dhe shenjën e Vrullit. Emri del vetëm kur e ndez përdoruesi. Këtu teksti dhe
// vendosja (pa canvas); vizatimi te `share/record-render.ts`.

const S = CARD.width / 320
const PAD = Math.round(20 * S)
const INNER = CARD.width - 2 * PAD

export interface RecordCardContent {
  brand: string
  date: string
  exercise: string
  oneRmLabel: string
  big: string
  unit: string
  gain: string | null
  setLabel: string
  set: string
  name: string | null
  spoken: string
}

export function recordCardContent(
  data: { exerciseName: string; record: SharedRecord; userName: string | null },
  { t, fmt }: Pick<I18n, 't' | 'fmt'>,
  options: { brand: string; unit: WeightUnit },
): RecordCardContent {
  const { record } = data
  const { unit, brand } = options
  const date = fmt.date(new Date(record.at), { weekday: false, year: true })
  const big = formatWeightNumber(fmt, record.e1rmKg, unit, { maxDigits: 1 })
  const set = `${formatWeight(fmt, record.weightKg, unit)} × ${fmt.number(record.reps)}`
  const gain = record.gainKg === null ? null : t('closing.record.gain', { gain: formatWeight(fmt, record.gainKg, unit, { maxDigits: 1 }) })
  const oneRmLabel = t('closing.record.oneRm')
  const setLabel = t('closing.record.set')
  const spoken = [data.userName, data.exerciseName, `${oneRmLabel} ${big} ${unit}`, gain, `${setLabel} ${set}`, date, brand].filter(Boolean).join(', ')
  return { brand, date, exercise: data.exerciseName, oneRmLabel, big, unit, gain, setLabel, set, name: data.userName, spoken }
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Lart shenja dhe data, ushtrimi deri në tre rreshta; poshtë majtas numrat, djathtas trupi (`figure`). */
export function recordCardLayout(content: RecordCardContent, measure: Measure, lang: string): { ops: DrawOp[]; figure: Box } {
  const upper = (text: string) => text.toLocaleUpperCase(lang)
  const ops: DrawOp[] = [
    { kind: 'fill', x: 0, y: 0, w: CARD.width, h: CARD.height, color: 'background' },
    { kind: 'speed-lines', x: Math.round(180 * S), y: 0, w: CARD.width - Math.round(180 * S), h: CARD.height },
  ]
  const text = (value: string, x: number, y: number, spec: string, color: Extract<DrawOp, { kind: 'text' }>['color'], align: 'left' | 'right' = 'left') =>
    ops.push({ kind: 'text', text: value, x, y, font: spec, color, align, letterSpacing: 0 })

  const markSize = Math.round(32 * S)
  const headMid = PAD + markSize / 2
  ops.push({ kind: 'mark', x: PAD, y: PAD, size: markSize })
  text(upper(content.brand), PAD + markSize + 8 * S, headMid + 0.36 * 20 * S, font(800, 20 * S, DISPLAY), 'foreground')
  text(content.date, CARD.width - PAD, headMid + 0.36 * 12 * S, font(400, 12 * S, TEXT), 'muted', 'right')

  const column = Math.round(150 * S)
  /** Zvogëlon një madhësi derisa teksti të hyjë në kolonën e majtë. */
  const fitted = (value: string, weight: number, start: number, family: string) => {
    let at = start
    while (at > 8 * S && measure(value, font(weight, at, family)) > column) at *= 0.92
    return font(weight, at, family)
  }

  // Nga fundi lart: emri (kur ka), seti, shtesa, njësia, 1RM-ja dhe etiketa e saj.
  let y = CARD.height - PAD - 4 * S
  if (content.name) {
    text(content.name, PAD, y, fitted(content.name, 700, 16 * S, TEXT), 'foreground')
    y -= 30 * S
  }
  text(content.set, PAD, y, fitted(content.set, 800, 30 * S, DISPLAY), 'foreground')
  y -= 34 * S
  text(content.setLabel, PAD, y, font(400, 12 * S, TEXT), 'muted')
  y -= 30 * S
  if (content.gain) {
    const spec = font(700, 13 * S, TEXT)
    const gainLines = wrap(content.gain, column, spec, measure)
    for (const line of [...gainLines].reverse()) {
      text(line, PAD, y, spec, 'foreground')
      y -= 17 * S
    }
    y -= 10 * S
  }
  text(content.unit, PAD, y, font(400, 16 * S, TEXT), 'muted')
  y -= 26 * S
  text(content.big, PAD, y, fitted(content.big, 800, 92 * S, DISPLAY), 'ember')
  y -= 82 * S
  text(content.oneRmLabel, PAD, y, fitted(content.oneRmLabel, 400, 13 * S, TEXT), 'muted')
  /** Maja e kolonës së majtë: emri nuk zbret poshtë saj. */
  const stackTop = y - 13 * S

  // Emri i ushtrimit zvogëlohet derisa të hyjë në tre rreshta brenda gjerësisë dhe mbi kolonën e majtë.
  const top0 = PAD + markSize + 16 * S
  let size = 40 * S
  const linesAt = () => wrap(upper(content.exercise), INNER, font(800, size, DISPLAY), measure)
  let lines = linesAt()
  const tooBig = () =>
    lines.length > 3 || lines.some((line) => measure(line, font(800, size, DISPLAY)) > INNER) || top0 + lines.length * size + 8 * S > stackTop
  while (size > 14 * S && tooBig()) {
    size *= 0.9
    lines = linesAt()
  }
  lines.slice(0, 3).forEach((line, index) => text(line, PAD, top0 + 0.78 * size + index * size, font(800, size, DISPLAY), 'foreground'))
  const top = top0 + Math.min(lines.length, 3) * size + 8 * S

  const x = PAD + column + Math.round(8 * S)
  const figureTop = Math.max(top, Math.round(120 * S))
  return { ops, figure: { x, y: figureTop, w: CARD.width - PAD / 2 - x, h: CARD.height - PAD - figureTop } }
}
