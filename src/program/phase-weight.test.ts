import { type HistorySet, phaseWeight, type PhaseInput, weightFor } from './loads'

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
  recentOneRmKg: values.oneRmKg ?? null,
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
    expect(kg(at({ sets: sets(60, [12, 12, 13]), oneRmKg: 80 }))).toBe(62.5)
    expect(kg(at({ sets: sets(60, [12, 12, 13]), oneRmKg: 96 }))).toBe(62.5)
  })

  it('mesatarja nën kufirin: pesha mbetet', () => {
    expect(phaseWeight(at({ sets: sets(60, [11, 11, 11]), oneRmKg: 200 }))).toMatchObject({ weightKg: 60, basis: { held: true, lastKg: 60 } })
  })

  it('forca ra mbi 10% që nga ajo javë (dëmtim, pushim): faza e kaluar nuk vlen dhe mbetet §7', () => {
    const heavy = { sets: sets(87.5, [4, 4, 3, 3]), min: 3, max: 5 }
    // 87,5 × 4 jep 1RM 99,2. Me 66,5 (dëmtim) ose 79,2 (pesë javë pushim), 90 kg do të ishte mbi forcën e tanishme.
    expect(phaseWeight(at({ ...heavy, oneRmKg: 66.5 }))).toBeNull()
    expect(phaseWeight(at({ ...heavy, oneRmKg: 79.2 }))).toBeNull()
    // Vlen edhe kur pesha do të mbetej.
    expect(phaseWeight(at({ sets: sets(87.5, [2, 2, 2]), min: 3, max: 5, oneRmKg: 60 }))).toBeNull()
    // Një ndryshim i vogël vjen nga vetë formula (12–15 kundër 3–5), jo nga forca.
    expect(kg(at({ ...heavy, oneRmKg: 93 }))).toBe(90)
  })

  it('pa sete në 28 ditët e fundit rënia nuk gjykohet: seti i fundit i vetëm nuk është prova e forcës', () => {
    // Cable Crossover: 15 kg te java e krahasimit, seti i fundit (shtatë javë më parë) me 10 kg.
    expect(kg(at({ sets: sets(15, [9, 9, 9]), min: 9, max: 11, stepKg: 5, oneRmKg: 12, recentOneRmKg: null }))).toBe(15)
    const phase = { sets: sets(15, [9, 9, 9], { loggedAt: '2026-10-20T18:00:00.000Z' }), increaseKg: INCREASE }
    const last = sets(10, [6], { sessionId: 'later', loggedAt: '2026-11-01T18:00:00.000Z' })
    const input = { exerciseId: 'x', target: { kind: 'reps' as const, min: 9, max: 11, beyond: false }, exercise: { equipment: 'cable' as const, tracking: 'weight_reps' as const }, history: [...phase.sets, ...last], phase }
    expect(weightFor({ ...input, now: new Date('2026-12-22T10:00:00Z') }).weightKg).toBe(15)
    // I njëjti set brenda 28 ditëve e provon rënien; 1RM-ja e vendosur me dorë gjithashtu.
    expect(weightFor({ ...input, now: new Date('2026-11-25T10:00:00Z') }).basis?.kind).toBe('one_rm')
    expect(weightFor({ ...input, now: new Date('2026-12-22T10:00:00Z'), override: { oneRmKg: 12, setAt: '2026-12-20T10:00:00.000Z' } }).basis?.kind).toBe('one_rm')
  })

  it('çdo set në kufirin e sipërm: pesha ishte e lehtë dhe 1RM-ja vendos mbi kufirin e fazës', () => {
    expect(phaseWeight(at({ sets: sets(40, [15, 15, 15]), oneRmKg: 84.6 }))).toMatchObject({ weightKg: 55, basis: { lastKg: 40, incrementKg: 15, light: true } })
    // Në mes të intervalit pesha ishte e duhur: kufiri mbetet.
    expect(phaseWeight(at({ sets: sets(40, [15, 14, 13]), oneRmKg: 84.6 }))).toMatchObject({ weightKg: 42.5 })
    expect(phaseWeight(at({ sets: sets(40, [15, 14, 13]), oneRmKg: 84.6 }))?.basis).not.toHaveProperty('light')
  })

  it('dumbbell 8 kg: shtesa mbi 10% fitohet me kufirin + 2 në çdo set, ose me kufirin kur e mban 1RM-ja', () => {
    expect(phaseWeight(at({ sets: sets(8, [15, 15, 14]), stepKg: 2 }))).toMatchObject({
      weightKg: 8,
      basis: { held: true, repsFirst: true, repsTarget: 17, incrementKg: 2 },
    })
    expect(kg(at({ sets: sets(8, [15, 15, 15]), stepKg: 2, oneRmKg: 12 }))).toBe(8)
    expect(phaseWeight(at({ sets: sets(8, [17, 17, 18]), stepKg: 2 }))).toMatchObject({ weightKg: 10, basis: { held: false, incrementKg: 2 } })
    expect(kg(at({ sets: sets(8, [15, 15, 15]), stepKg: 2, oneRmKg: 16 }))).toBe(10)
    expect(kg(at({ sets: sets(8, [15, 14, 14]), stepKg: 2, oneRmKg: 16 }))).toBe(8)
    // Pa kufi të sipërm vlen i poshtmi, plus 2.
    expect(kg(at({ sets: sets(8, [12, 12, 12]), stepKg: 2, max: null }))).toBe(8)
    expect(kg(at({ sets: sets(8, [14, 14, 14]), stepKg: 2, max: null }))).toBe(10)
  })

  it('pulpat 25–30 pa e1RM: pesha plus shtesa më e vogël', () => {
    expect(kg(at({ sets: sets(80, [27, 26, 25]), min: 25, max: 30, stepKg: 5 }))).toBe(85)
  })

  it('kabëll me hap 5: shtesa e plotë vetëm me përsëritjet e plota', () => {
    expect(kg(at({ sets: sets(30, [13, 13, 13]), stepKg: 5 }))).toBe(30)
    // 25 × 15 jep 1RM 37,5: 30 kg do të mbaheshin rreth 7 përsëritje, jo 12.
    expect(kg(at({ sets: sets(25, [15, 15, 15]), stepKg: 5, oneRmKg: 37.5 }))).toBe(25)
    expect(kg(at({ sets: sets(20, [5, 5, 5]), stepKg: 5, min: 3, max: 5, oneRmKg: 23.3 }))).toBe(20)
    expect(kg(at({ sets: sets(30, [17, 17, 17]), stepKg: 5 }))).toBe(35)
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
