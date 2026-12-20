import { i18nFor } from '@/i18n'
import type { YearReview } from '@/progress/year-review'
import { CARD, type DrawOp, type Measure, weekCardLayout } from './week-card'
import { yearCardContent, yearRangeText } from './year-card'

// Karta e vitit (V157, SPEC §0.3v): titulli, viti i madh në prush, tre numra (stërvitjet, pesha e ngritur,
// rekordet) dhe poshtë vargu me rritjen më të madhe; vetëm stërvitja, brenda 1080 × 1350.

/** Gjerësia e përafërt: 0,5 em për shkronjë (fonti nuk ngarkohet në jsdom). */
const measure: Measure = (text, font, spacing = 0) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
  return Array.from(text).length * size * 0.5 + spacing * Math.max(Array.from(text).length - 1, 0)
}

const REVIEW: YearReview = {
  year: 2026,
  first: '2026-01-01',
  until: '2026-12-20',
  current: true,
  sessions: 142,
  firstSession: '2026-01-12',
  minutes: 11_160,
  workSets: 2_410,
  volumeKg: 48_640,
  records: 37,
  topGain: { exerciseId: 'squat', name: 'Squat', fromKg: 84, toKg: 106.67 },
  bestStreak: 12,
  bestMonth: { month: '2026-10', sessions: 18 },
}

const texts = (ops: DrawOp[]) => ops.flatMap((op) => (op.kind === 'text' ? [op.text] : []))

describe('karta e vitit', () => {
  it('tekstet: titulli, viti, stërvitjet, tonët, rekordet, vargu dhe rritja', () => {
    const content = yearCardContent(REVIEW, i18nFor('sq'), { brand: 'Vrull', unit: 'kg' })
    expect(content).toMatchObject({
      range: '1 janar – 20 dhjetor 2026',
      label: null,
      title: 'Viti im në Vrull',
      big: '2026',
      bigLabel: '',
      stats: [
        { value: '142', label: 'stërvitje' },
        { value: '48,6', label: 'ton' },
        { value: '37', label: 'rekorde' },
      ],
      footer: '12 javë rresht · Squat +22,7\u00a0kg',
    })
    const english = yearCardContent(REVIEW, i18nFor('en'), { brand: 'Vrull', unit: 'kg' })
    expect(english).toMatchObject({ range: '1 January – 20 December 2026', title: 'My year in Vrull', footer: '12 weeks in a row · Squat +22.7\u00a0kg' })
    expect(english.stats.map((stat) => stat.label)).toEqual(['workouts', 'tonnes', 'records'])
  })

  it('në lb pesha mbetet në lb; nën një ton në kg', () => {
    const lb = yearCardContent(REVIEW, i18nFor('en'), { brand: 'Vrull', unit: 'lb' })
    expect(lb.stats[1]).toEqual({ value: '107,233', label: 'lb' })
    expect(lb.footer).toBe('12 weeks in a row · Squat +50\u00a0lb')
    const small = yearCardContent({ ...REVIEW, volumeKg: 850 }, i18nFor('sq'), { brand: 'Vrull', unit: 'kg' })
    expect(small.stats[1]).toEqual({ value: '850', label: 'kg' })
  })

  it('pa varg dhe pa rritje, rreshti i fundit mbetet bosh', () => {
    const content = yearCardContent({ ...REVIEW, bestStreak: 0, topGain: null, records: 1, sessions: 1 }, i18nFor('sq'), { brand: 'Vrull', unit: 'kg' })
    expect(content.footer).toBe('')
    expect(content.stats.map((stat) => stat.label)).toEqual(['stërvitje', 'ton', 'rekord'])
  })

  it('një vit i mbyllur: 1 janar – 31 dhjetor', () => {
    expect(yearRangeText(i18nFor('sq'), { first: '2025-01-01', until: '2025-12-31' })).toBe('1 janar – 31 dhjetor 2025')
  })

  it('vendosja: çdo tekst brenda kartës, viti në prush poshtë titullit', () => {
    const content = yearCardContent(REVIEW, i18nFor('sq'), { brand: 'Vrull', unit: 'kg' })
    const ops = weekCardLayout(content, measure, 'sq')
    expect(texts(ops)).toEqual(['VRULL', '1 janar – 20 dhjetor 2026', 'VITI IM NË', 'VRULL', '12 javë rresht · Squat +22,7\u00a0kg', '142', 'stërvitje', '48,6', 'ton', '37', 'rekorde', '2026'])
    for (const op of ops) {
      if (op.kind !== 'text') continue
      const width = measure(op.text, op.font, op.letterSpacing)
      const left = op.align === 'right' ? op.x - width : op.x
      expect(left, op.text).toBeGreaterThanOrEqual(60)
      expect(left + width, op.text).toBeLessThanOrEqual(CARD.width - 60)
    }
    const year = ops.find((op): op is Extract<DrawOp, { kind: 'text' }> => op.kind === 'text' && op.text === '2026')!
    expect(year.color).toBe('ember')
  })

  it('kurrë pesha e trupit, ushqimi ose uji: karta s’i ka fare', () => {
    for (const lang of ['sq', 'en'] as const) {
      const all = JSON.stringify(yearCardContent(REVIEW, i18nFor(lang), { brand: 'Vrull', unit: 'kg' }))
      for (const hidden of ['kcal', 'proteinë', 'protein', 'ujë', 'water']) expect(all).not.toContain(hidden)
    }
  })
})
