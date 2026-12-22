import { type HistorySet, phaseWeight, type PhaseInput } from './loads'

// Pesha nga faza në fazë (V168): tabela e funksionit të pastër.
let counter = 0
const sets = (kg: number | number[], reps: (number | null)[], values: Partial<HistorySet> = {}): HistorySet[] =>
  reps.map((value, index) => ({
    id: `set-${++counter}`,
    exerciseId: 'x',
    sessionId: 's',
    run: 1,
    blockPosition: 1,
    blockName: 'Faza 1',
    blockWeeks: 4,
    week: 1,
    setNumber: index + 1,
    weightKg: Array.isArray(kg) ? kg[index] : kg,
    reps: value,
    rir: null,
    isWarmup: false,
    loggedAt: '2026-11-01T18:00:00.000Z',
    ...values,
  }))

const INCREASE = { min: 2.5, max: 9 }
const at = (values: Partial<PhaseInput> & Pick<PhaseInput, 'sets'>): PhaseInput => ({
  min: 12,
  max: 15,
  increaseKg: INCREASE,
  stepKg: 2.5,
  oneRmKg: null,
  ...values,
})
const kg = (input: PhaseInput) => phaseWeight(input)?.weightKg

describe('phaseWeight (V168)', () => {
  it('bench 60 kg 12,12,13 me 12–15 dhe shufër: 62,5 ose më shumë, me llogarinë', () => {
    expect(phaseWeight(at({ sets: sets(60, [12, 12, 13]) }))).toEqual({
      weightKg: 62.5,
      basis: { kind: 'phase', blockName: 'Faza 1', blockWeeks: 4, week: 1, lastKg: 60, incrementKg: 2.5, min: 12, held: false },
    })
    // e1RM e lartë e shtyn lart, por jo mbi 10% të peshës (60 + 5); e ulëta nuk e ul nën 62,5.
    expect(kg(at({ sets: sets(60, [12, 12, 13]), oneRmKg: 200 }))).toBe(65)
    expect(kg(at({ sets: sets(60, [12, 12, 13]), oneRmKg: 40 }))).toBe(62.5)
    expect(kg(at({ sets: sets(60, [12, 12, 13]), oneRmKg: 96 }))).toBe(62.5)
  })

  it('mesatarja nën kufirin: pesha mbetet', () => {
    expect(phaseWeight(at({ sets: sets(60, [11, 11, 11]), oneRmKg: 200 }))).toMatchObject({ weightKg: 60, basis: { held: true, lastKg: 60 } })
  })

  it('dumbbell 8 kg: shtesa mbi 10% fitohet vetëm kur çdo set arrin kufirin e sipërm', () => {
    expect(phaseWeight(at({ sets: sets(8, [15, 15, 14]), stepKg: 2 }))).toMatchObject({
      weightKg: 8,
      basis: { held: true, repsFirst: true, repsTarget: 15, incrementKg: 2 },
    })
    expect(phaseWeight(at({ sets: sets(8, [15, 15, 15]), stepKg: 2 }))).toMatchObject({ weightKg: 10, basis: { held: false, incrementKg: 2 } })
    // Pa kufi të sipërm vlen i poshtmi.
    expect(kg(at({ sets: sets(8, [12, 12, 12]), stepKg: 2, max: null }))).toBe(10)
  })

  it('pulpat 25–30 pa e1RM: pesha plus shtesa më e vogël', () => {
    expect(kg(at({ sets: sets(80, [27, 26, 25]), min: 25, max: 30, stepKg: 5 }))).toBe(85)
  })

  it('kabëll me hap 5: shtesa e plotë vetëm me përsëritjet e plota', () => {
    expect(kg(at({ sets: sets(30, [13, 13, 13]), stepKg: 5 }))).toBe(30)
    expect(kg(at({ sets: sets(30, [15, 15, 15]), stepKg: 5 }))).toBe(35)
    expect(kg(at({ sets: sets(60, [13, 13, 13]), stepKg: 5, oneRmKg: 300 }))).toBe(65)
  })

  it('200 kg: shtesa më e madhe është 9 kg e programit, poshtë sipas hapit', () => {
    expect(kg(at({ sets: sets(200, [13, 13, 13]), oneRmKg: 400 }))).toBe(207.5)
    expect(kg(at({ sets: sets(200, [13, 13, 13]), oneRmKg: 400, stepKg: 1 }))).toBe(209)
  })

  it('pesha e punës është ajo e setit në mes: një set më i rëndë ose një ulje në fund nuk vendos', () => {
    expect(phaseWeight(at({ sets: sets([80, 60, 60], [12, 13, 13]) }))?.basis).toMatchObject({ lastKg: 60 })
    expect(phaseWeight(at({ sets: sets([60, 60, 40], [12, 12, 6]) }))).toMatchObject({ weightKg: 62.5, basis: { lastKg: 60 } })
  })

  it('ngrohjet, setet pa peshë dhe pa përsëritje nuk hyjnë; pa sete s’ka propozim', () => {
    const warmup = sets(100, [15], { isWarmup: true })
    expect(kg(at({ sets: [...warmup, ...sets(60, [12, 12]), ...sets(70, [null]), ...sets(0, [12])] }))).toBe(62.5)
    expect(phaseWeight(at({ sets: warmup }))).toBeNull()
  })
})
