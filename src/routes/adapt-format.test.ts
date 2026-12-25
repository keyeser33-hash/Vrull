import { currentI18n, language } from '@/i18n'
import type { AdaptedSlot } from '@/program/adapt'
import { adaptSummary } from './adapt-format'

const slot = (slotId: string, values: Partial<AdaptedSlot> = {}) => ({ slotId, sets: 3, planSets: 3, swap: null, light: null, ...values }) as AdaptedSlot
const swap = { id: 'x', name: 'Leg Press' } as AdaptedSlot['swap']
const source = { slots: ['a', 'b', 'c', 'd', 'e'].map((slotId) => ({ slotId, done: 0 })) }
const names: Record<string, string> = { a: 'Squat', b: 'Front Squat', c: 'Leg Extension', d: 'Romanian Deadlift', e: 'Walking Lunge' }
const summary = (slots: AdaptedSlot[]) => adaptSummary(currentI18n(), source, { slots }, (entry) => names[entry.slotId])

afterEach(() => language.set('sq'))

describe('ndryshimet pranë butonit te "Përshtate për sot" (V217)', () => {
  it('të ndërruarat me numër, "Sot jo" me emra, në të dyja gjuhët', () => {
    const slots = [slot('a', { swap }), slot('e', { swap }), slot('b', { sets: 0 }), slot('c', { sets: 0 })]
    expect(summary(slots)).toBe('2 të ndërruara · Sot jo: Front Squat, Leg Extension')
    language.set('en')
    expect(summary(slots)).toBe('2 swapped · Not today: Front Squat, Leg Extension')
  })

  it('kur emrat nuk nxënë, numrat', () => {
    expect(summary([slot('b', { sets: 0 }), slot('c', { sets: 0 }), slot('d', { sets: 0 }), slot('e', { sets: 0 })])).toBe('Sot jo: 4 ushtrime')
  })

  it('më pak sete; pa ndryshim, asgjë', () => {
    expect(summary([slot('a', { sets: 2 })])).toBe('1 me më pak sete')
    expect(summary([slot('a')])).toBeNull()
  })
})
