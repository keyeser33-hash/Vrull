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
})
