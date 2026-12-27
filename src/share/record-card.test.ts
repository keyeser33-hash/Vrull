import { i18nFor } from '@/i18n'
import { recordCardContent, recordCardLayout } from './record-card'
import { CARD, type Measure } from './week-card'

const measure: Measure = (text, font) => text.length * Number(/ (\d+(\.\d+)?)px/.exec(font)![1]) * 0.45
const record = { weightKg: 70, reps: 8, e1rmKg: 88.66, gainKg: 2.5, at: new Date(2026, 10, 9, 17, 10).toISOString() }
const content = (lang: 'sq' | 'en', options: { gainKg?: number | null; name?: string | null } = {}) =>
  recordCardContent({ exerciseName: 'Dumbbell Incline Bench Press', record: { ...record, gainKg: options.gainKg === undefined ? 2.5 : options.gainKg }, userName: options.name ?? null }, i18nFor(lang), { brand: 'Vrull', unit: 'kg' })

describe('karta e rekordit (V232b)', () => {
  it('ushtrimi, seti, 1RM-ja, sa u rrit dhe data; pa emër kur s\'jepet', () => {
    const sq = content('sq')
    expect(sq).toMatchObject({ big: '88,7', unit: 'kg', set: '70\u00a0kg × 8', gain: '+2,5\u00a0kg mbi rekordin e mëparshëm', date: '9 nëntor 2026', name: null })
    expect(sq.spoken).toContain('Dumbbell Incline Bench Press')
    expect(content('en').gain).toBe('+2.5\u00a0kg over your previous record')
    expect(content('sq', { gainKg: null }).gain).toBeNull()
    expect(content('sq', { name: 'Arbri' }).spoken).toContain('Arbri')
  })

  it('gjithçka rri brenda kartës, figura në gjysmën e djathtë', () => {
    const { ops, figure } = recordCardLayout(content('sq', { name: 'Arbri' }), measure, 'sq')
    for (const op of ops) {
      if (op.kind !== 'text') continue
      expect(op.y).toBeLessThanOrEqual(CARD.height)
      expect(op.align === 'right' ? op.x : op.x + measure(op.text, op.font)).toBeLessThanOrEqual(CARD.width)
    }
    expect(figure.x).toBeGreaterThan(CARD.width / 2 - 60)
    expect(figure.x + figure.w).toBeLessThanOrEqual(CARD.width)
    expect(figure.y + figure.h).toBeLessThanOrEqual(CARD.height)
  })

  it('asnjë tekst nuk bie mbi një tjetër: emër i gjatë, emri im dhe shtesa', () => {
    const names = ['Romanian Deadlift', 'Dumbbell Overhead Triceps Extension', 'Barbell Deficit Romanian Deadlift With Resistance Bands And Pause']
    for (const lang of ['sq', 'en'] as const) {
      for (const exerciseName of names) {
        const data = recordCardContent({ exerciseName, record, userName: 'Arbri' }, i18nFor(lang), { brand: 'Vrull', unit: 'kg' })
        const boxes = recordCardLayout(data, measure, lang).ops.flatMap((op) => {
          if (op.kind !== 'text') return []
          const size = Number(/ (\d+(\.\d+)?)px/.exec(op.font)![1])
          const w = measure(op.text, op.font)
          const x = op.align === 'right' ? op.x - w : op.x
          return [{ text: op.text, x, right: x + w, top: op.y - 0.75 * size, bottom: op.y + 0.05 * size }]
        })
        const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x < b.right && b.x < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `${lang}: ${a.text} / ${b.text}`))
        expect(overlaps).toEqual([])
      }
    }
  })
})
