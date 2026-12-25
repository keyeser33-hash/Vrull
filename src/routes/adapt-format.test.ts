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
  it('çdo lloj me emra, në të dyja gjuhët', () => {
    const slots = [slot('a', { swap }), slot('e', { swap }), slot('d', { sets: 2 }), slot('b', { sets: 0 }), slot('c', { sets: 0 })]
    expect(summary(slots)).toBe('Të ndërruara: Squat, Walking Lunge · Me më pak sete: Romanian Deadlift · Sot jo: Front Squat, Leg Extension')
    language.set('en')
    expect(summary(slots)).toBe('Swapped: Squat, Walking Lunge · Fewer sets: Romanian Deadlift · Not today: Front Squat, Leg Extension')
  })

  it('kur emrat e një lloji nuk nxënë, numri i atij lloji', () => {
    expect(summary([slot('b', { sets: 0 }), slot('c', { sets: 0 }), slot('d', { sets: 0 }), slot('e', { sets: 0 })])).toBe('Sot jo: 4 ushtrime')
    expect(summary(['b', 'c', 'd', 'e'].map((id) => slot(id, { swap })))).toBe('4 të ndërruara')
    expect(summary(['b', 'c', 'd', 'e'].map((id) => slot(id, { sets: 1 })))).toBe('4 me më pak sete')
  })

  it('një i vetëm; pa ndryshim, asgjë', () => {
    expect(summary([slot('a', { swap })])).toBe('I ndërruar: Squat')
    expect(summary([slot('a', { sets: 2 })])).toBe('Me më pak sete: Squat')
    expect(summary([slot('a')])).toBeNull()
  })
})
