import {
  currentOneRm,
  dropWeight,
  e1rm,
  lastRunCounts,
  e1rmRecord,
  type HistorySet,
  linearWeight,
  percentWeight,
  personalRecords,
  progressionIncrement,
  recordThreshold,
  reference,
  roundDown,
  suggestedWeight,
  weightFor,
  type WeightInput,
  weightStep,
} from './loads'
import type { Target } from './types'

const NOW = new Date('2026-12-30T18:00:00.000Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()

let counter = 0
function set(values: Partial<HistorySet>): HistorySet {
  counter += 1
  return {
    id: `set-${counter}`,
    exerciseId: 'bench',
    sessionId: 's1',
    run: 1,
    blockPosition: 1,
    blockName: 'Faza 1',
    blockWeeks: 4,
    week: 1,
    setNumber: 1,
    weightKg: 50,
    reps: 10,
    rir: null,
    isWarmup: false,
    loggedAt: daysAgo(1),
    ...values,
  }
}

describe('e1RM me Epley (§7)', () => {
  it('pesha × (1 + (përsëritjet + RIR) / 30)', () => {
    expect(e1rm(60, 10)).toBeCloseTo(80)
    expect(e1rm(47.5, 12, 3)).toBeCloseTo(71.25)
  })

  it('vetëm sete me peshë dhe 1–15 përsëritje', () => {
    expect(e1rm(100, 1)).toBeCloseTo(103.33, 2)
    expect(e1rm(60, 15)).toBeCloseTo(90)
    expect(e1rm(60, 16)).toBeNull()
    expect(e1rm(60, 0)).toBeNull()
    expect(e1rm(0, 10)).toBeNull()
    expect(e1rm(null, 10)).toBeNull()
  })
})

describe('1RM aktuale', () => {
  it('më e larta nga 28 ditët e fundit, pa setet e ngrohjes dhe pa ushtrimet e tjera', () => {
    const history = [
      set({ weightKg: 60, reps: 10, loggedAt: daysAgo(3) }), // 80
      set({ weightKg: 70, reps: 6, loggedAt: daysAgo(10) }), // 84
      set({ weightKg: 90, reps: 10, loggedAt: daysAgo(29) }), // 120, por jashtë 28 ditëve
      set({ weightKg: 80, reps: 10, isWarmup: true, loggedAt: daysAgo(2) }),
      set({ exerciseId: 'squat', weightKg: 100, reps: 10, loggedAt: daysAgo(2) }),
    ]
    expect(currentOneRm(history, 'bench', NOW)).toBeCloseTo(84)
  })

  it('pa asgjë në 28 ditë: e fundit e njohur', () => {
    const history = [set({ weightKg: 60, reps: 10, loggedAt: daysAgo(60) }), set({ weightKg: 55, reps: 10, loggedAt: daysAgo(40) })]
    expect(currentOneRm(history, 'bench', NOW)).toBeCloseTo(55 * (4 / 3))
    expect(currentOneRm([], 'bench', NOW)).toBeNull()
  })

  it('vlera me dorë vlen derisa një seancë e re të japë më shumë', () => {
    const before = set({ weightKg: 90, reps: 10, loggedAt: daysAgo(5) }) // 120, para vlerës me dorë
    const override = { oneRmKg: 100, setAt: daysAgo(4) }
    expect(currentOneRm([before], 'bench', NOW, override)).toBe(100)
    const lower = set({ weightKg: 60, reps: 10, loggedAt: daysAgo(2) }) // 80
    expect(currentOneRm([before, lower], 'bench', NOW, override)).toBe(100)
    const higher = set({ weightKg: 80, reps: 10, loggedAt: daysAgo(1) }) // 106,67
    expect(currentOneRm([before, lower, higher], 'bench', NOW, override)).toBeCloseTo(106.67, 2)
  })
})

describe('pesha e sugjeruar', () => {
  it('1RM / (1 + kufiri i sipërm / 30), e rrumbullakosur poshtë sipas hapit', () => {
    // 80 / 1,5 = 53,33 → 52,5 me hap 2,5; 52 me hap 2; 50 me hap 5
    expect(suggestedWeight(80, 15, 2.5)).toBe(52.5)
    expect(suggestedWeight(80, 15, 2)).toBe(52)
    expect(suggestedWeight(80, 15, 5)).toBe(50)
    expect(suggestedWeight(100, 10, 0.5)).toBe(75)
  })

  it('rrumbullakimi nuk humbet hapin nga gabimet e numrave dhjetorë', () => {
    expect(roundDown(7.5, 2.5)).toBe(7.5)
    expect(roundDown(0.3, 0.1)).toBe(0.3)
    expect(roundDown(47.49, 2.5)).toBe(45)
  })

  it('hapi sipas pajisjes, me 2,5 kg kur pajisja s\'ka hap', () => {
    const steps = { barbell: 2.5, dumbbell: 2, cable: 5, machine: 5 }
    expect(weightStep('dumbbell', steps)).toBe(2)
    expect(weightStep('cable', steps)).toBe(5)
    expect(weightStep('band', steps)).toBe(2.5)
  })

  it('pa cilësim: hapat e §7 (shufër 2,5, dumbbell 2, kabëll dhe makineri 5)', () => {
    expect([weightStep('barbell', {}), weightStep('dumbbell', {}), weightStep('cable', {}), weightStep('machine', {})]).toEqual([2.5, 2, 5, 5])
  })
})

describe('referenca e fazës së kaluar', () => {
  const java0 = { blockPosition: 0, blockName: 'Java 0', blockWeeks: 1, week: 1, sessionId: 'j0' }
  const history = [
    set({ ...java0, setNumber: 1, weightKg: 45, reps: 13, loggedAt: daysAgo(20) }),
    set({ ...java0, setNumber: 2, weightKg: 47.5, reps: 12, loggedAt: daysAgo(20) }),
    set({ blockPosition: 1, week: 1, sessionId: 'f1', setNumber: 1, weightKg: 50, reps: 14, loggedAt: daysAgo(10) }),
    set({ blockPosition: 1, week: 2, sessionId: 'f2', setNumber: 1, weightKg: 55, reps: 10, loggedAt: daysAgo(3) }),
  ]

  it('e njëjta javë dhe i njëjti set te blloku i mëparshëm', () => {
    expect(reference(history, { exerciseId: 'bench', blockPosition: 1, week: 1, setNumber: 2 })).toEqual({
      kind: 'previous_block',
      blockName: 'Java 0',
      blockWeeks: 1,
      week: 1,
      setNumber: 2,
      weightKg: 47.5,
      reps: 12,
    })
  })

  it('seti i parë kundrejt setit të parë', () => {
    expect(reference(history, { exerciseId: 'bench', blockPosition: 1, week: 1, setNumber: 1 })).toMatchObject({ setNumber: 1, weightKg: 45, reps: 13 })
  })

  it('kur blloku i mëparshëm ka më pak sete, seti i fundit i tij', () => {
    expect(reference(history, { exerciseId: 'bench', blockPosition: 1, week: 1, setNumber: 4 })).toMatchObject({ setNumber: 2, weightKg: 47.5 })
  })

  it('pa të njëjtën javë te blloku i mëparshëm: herën e fundit, jo seanca e tanishme', () => {
    expect(reference(history, { exerciseId: 'bench', blockPosition: 1, week: 3, setNumber: 1, sessionId: 'f3' })).toMatchObject({
      kind: 'last_time',
      week: 2,
      weightKg: 55,
      reps: 10,
    })
    expect(reference(history, { exerciseId: 'bench', blockPosition: 1, week: 2, setNumber: 1, sessionId: 'f2' })).toMatchObject({
      kind: 'last_time',
      week: 1,
      weightKg: 50,
    })
    expect(reference(history, { exerciseId: 'squat', blockPosition: 1, week: 1, setNumber: 1 })).toBeNull()
  })
})

describe('"herën e kaluar" pas "Fshi setin" (V222a)', () => {
  it('seti krahasohet sipas radhës, si te Historiku, jo sipas numrit të ruajtur', () => {
    // Seti 1 u fshi: në bazë mbeten numrat 2, 3, 4.
    const history = [
      set({ setNumber: 2, weightKg: 60, reps: 12 }),
      set({ setNumber: 3, weightKg: 55, reps: 10 }),
      set({ setNumber: 4, weightKg: 50, reps: 8 }),
    ]
    const at = (setNumber: number) => reference(history, { exerciseId: 'bench', blockPosition: 0, week: 0, setNumber, sessionId: 'tani' })?.weightKg
    expect([1, 2, 3, 4].map(at)).toEqual([60, 55, 50, 50])
  })
})

describe('pesha e drop set-it', () => {
  const at = { exerciseId: 'bench', run: 1, blockPosition: 1 }

  it('pesha e javës 1 të bllokut për këtë ushtrim', () => {
    const history = [
      set({ week: 1, setNumber: 1, weightKg: 45, run: 2 }),
      set({ week: 1, setNumber: 1, weightKg: 20, isWarmup: true }),
      set({ week: 1, setNumber: 1, weightKg: 50 }),
      set({ week: 1, setNumber: 2, weightKg: 50 }),
      set({ week: 2, setNumber: 1, weightKg: 55 }),
      set({ week: 1, setNumber: 1, weightKg: 40, blockPosition: 0 }),
    ]
    expect(dropWeight(history, at, 60, {}, 2.5)).toBe(50)
  })

  it('me përqindje: pjesë e peshës së setit, poshtë sipas hapit', () => {
    expect(dropWeight([], at, 60, { percent: 72 }, 2.5)).toBe(42.5)
  })

  it('një drop set nuk është kurrë sa seti ose më i rëndë: atëherë rreth 20% më pak (V251d)', () => {
    const history = [set({ week: 1, setNumber: 1, weightKg: 30 })]
    expect(dropWeight(history, at, 24, {}, 2.5)).toBe(17.5)
    expect(dropWeight(history, at, 30, {}, 2.5)).toBe(22.5)
    expect(dropWeight(history, at, 32, {}, 2.5)).toBe(30)
  })

  it('te një ditë më e lehtë pesha e javës 1 ulet me të njëjtën pjesë dhe drop set-i është të paktën 10% më poshtë (V270d)', () => {
    const history = [set({ week: 1, setNumber: 1, weightKg: 67.5 })]
    expect(dropWeight(history, at, 80, {}, 2.5)).toBe(67.5)
    expect(dropWeight(history, at, 70, {}, 2.5, true)).toBe(60)
    // Një ditë e zakonshme mbetet te rregulli i §4, edhe kur ajo e javës 1 është afër.
    expect(dropWeight(history, at, 70, {}, 2.5)).toBe(67.5)
    // 60,75 → 60 kg është mbi 90% të 65: rreth 20% më pak.
    expect(dropWeight(history, at, 65, {}, 2.5, true)).toBe(50)
  })

  it('pa javën 1 në histori: rreth 20% më pak, poshtë sipas hapit', () => {
    expect(dropWeight([set({ week: 2 })], at, 60, {}, 2.5)).toBe(47.5)
    expect(dropWeight([], at, 22, {}, 2)).toBe(16)
  })

  it('kur 20% më pak s\'jep peshë (pa peshë shtesë, ose një hap më i madh se seti), pa sugjerim', () => {
    expect(dropWeight([], at, 0, {}, 2.5)).toBeNull()
    expect(dropWeight([], at, 2.5, {}, 2.5)).toBeNull()
  })
})

describe('rekordet personale', () => {
  const history = [set({ sessionId: 's0', weightKg: 50, reps: 12 }), set({ sessionId: 's0', weightKg: 55, reps: 8 })]

  it('pesha më e madhe për këtë numër përsëritjesh ose më shumë', () => {
    expect(personalRecords(set({ weightKg: 52.5, reps: 12 }), history).weightForReps).toBe(true)
    expect(personalRecords(set({ weightKg: 52.5, reps: 10 }), history).weightForReps).toBe(true)
    expect(personalRecords(set({ weightKg: 50, reps: 10 }), history).weightForReps).toBe(false)
    expect(personalRecords(set({ weightKg: 55, reps: 8 }), history).weightForReps).toBe(false)
  })

  it('e1RM më e lartë se çdo set i mëparshëm', () => {
    // 50 × 12 → 70; 55 × 8 → 69,67; 60 × 6 → 72
    expect(personalRecords(set({ weightKg: 60, reps: 6 }), history).e1rm).toBe(true)
    expect(personalRecords(set({ weightKg: 52.5, reps: 9 }), history).e1rm).toBe(false)
    expect(personalRecords(set({ weightKg: 51, reps: 11 }), history).e1rm).toBe(false) // 69,7
  })

  it('rekordi i e1RM-së me shtesën: Bench Press 62,5 × 12 pas 60 × 13 → 87,5, +1,5', () => {
    const java1 = [set({ sessionId: 's0', weightKg: 60, reps: 13, week: 1, loggedAt: daysAgo(7) })]
    const record = e1rmRecord(set({ weightKg: 62.5, reps: 12, week: 2, loggedAt: daysAgo(0) }), java1)
    expect(record?.e1rmKg).toBeCloseTo(87.5, 5)
    expect(record?.previousBestKg).toBeCloseTo(86, 5)
    expect(record?.gainKg).toBeCloseTo(1.5, 5)
  })

  it('seti i ruajtur, që është tashmë te historia, krahasohet me të tjerët, jo me veten', () => {
    const java1 = [set({ sessionId: 's0', weightKg: 60, reps: 13, loggedAt: daysAgo(7) })]
    const saved = set({ weightKg: 62.5, reps: 12, loggedAt: daysAgo(0) })
    expect(e1rmRecord(saved, [...java1, saved])?.gainKg).toBeCloseTo(1.5, 5)
  })

  it('seti i parë i ushtrimit nuk është rekord i e1RM-së', () => {
    expect(e1rmRecord(set({ weightKg: 62.5, reps: 12 }), [])).toBeNull()
  })

  it('pa e1RM të mëparshme (pulpat me 25–30 përsëritje), e1RM-ja e parë nuk është rekord', () => {
    const java1 = [set({ exerciseId: 'calf', weightKg: 70, reps: 30, loggedAt: daysAgo(7) }), set({ exerciseId: 'calf', weightKg: 70, reps: 25, loggedAt: daysAgo(7) })]
    expect(e1rmRecord(set({ exerciseId: 'calf', weightKg: 70, reps: 15, loggedAt: daysAgo(0) }), java1)).toBeNull()
  })

  it('pa histori për ushtrimin, as setet e ngrohjes: asnjë rekord', () => {
    expect(personalRecords(set({ exerciseId: 'squat', weightKg: 100, reps: 5 }), history)).toEqual({ weightForReps: false, e1rm: false })
    expect(personalRecords(set({ weightKg: 80, reps: 12, isWarmup: true }), history)).toEqual({ weightForReps: false, e1rm: false })
  })
})

describe('rregulli i progresit i programeve të tua (V9)', () => {
  const dumbbell = { equipment: 'dumbbell' as const, tracking: 'weight_reps' as const }
  const target = { kind: 'reps' as const, min: 8, max: 12, beyond: false }
  const progression = { rule: { minRir: 2, incrementKg: 2.5 }, topReps: 12 }
  const session = (sets: [kg: number, reps: number, rir: number | null][], sessionId = 'last', loggedAt = daysAgo(3)) =>
    sets.map(([weightKg, reps, rir], index) => set({ exerciseId: 'press', sessionId, setNumber: index + 1, weightKg, reps, rir, loggedAt }))
  const weight = (history: HistorySet[]) => weightFor({ exerciseId: 'press', target, exercise: dumbbell, history, now: NOW, progression })

  it('çdo set në kufirin e sipërm me RIR ≥ 2: pesha e fundit + shtesa; me dumbbell (hapi 2 kg) +2 kg', () => {
    expect(weight(session([[20, 12, 2], [20, 12, 3], [20, 12, 2]]))).toEqual({
      weightKg: 22,
      basis: { kind: 'progression', lastKg: 20, incrementKg: 2, minRir: 2, topReps: 12, earned: true },
    })
  })

  it('shtesa ndjek hapin e pajisjes: shufra +2,5, kabllo dhe makineria të paktën një hap (+5)', () => {
    const history = session([[60, 12, 2], [60, 12, 2]])
    const at = (equipment: 'barbell' | 'cable' | 'machine', incrementKg = 2.5) =>
      weightFor({ exerciseId: 'press', target, exercise: { equipment, tracking: 'weight_reps' }, history, now: NOW, progression: { ...progression, rule: { minRir: 2, incrementKg } } }).weightKg
    expect(at('barbell')).toBe(62.5)
    expect(at('cable')).toBe(65)
    // +10 kg mbi 60 është mbi 10%: pesha mbetet (V105)
    expect(at('machine', 10)).toBe(60)
    expect(progressionIncrement(2.5, 2)).toBe(2)
    // Në mes të dy hapave fiton më i vogli: shtesa nuk e kalon atë që kërkoi përdoruesi.
    expect(progressionIncrement(5, 2)).toBe(4)
    expect(progressionIncrement(1, 2.5)).toBe(2.5)
  })

  it('një set nën kufirin e sipërm: pesha mbetet', () => {
    expect(weight(session([[20, 12, 2], [20, 11, 2], [20, 12, 2]]))).toMatchObject({ weightKg: 20, basis: { earned: false } })
  })

  it('RIR nën prag, ose i paregjistruar (0), mban peshën', () => {
    expect(weight(session([[20, 12, 2], [20, 12, 1], [20, 12, 2]]))).toMatchObject({ weightKg: 20, basis: { earned: false } })
    expect(weight(session([[20, 12, 2], [20, 12, null], [20, 12, 2]]))).toMatchObject({ weightKg: 20, basis: { earned: false } })
  })

  it('pesha e fundit është më e rënda e seancës', () => {
    expect(weight(session([[22, 12, 2], [20, 12, 3]]))).toMatchObject({ weightKg: 24, basis: { lastKg: 22 } })
  })

  it('vlen vetëm seanca e fundit e ushtrimit', () => {
    const older = session([[17.5, 10, 0]], 'older', daysAgo(10))
    expect(weight([...older, ...session([[20, 12, 2], [20, 12, 2]])]).weightKg).toBe(22)
  })

  it('pa javë të kaluar ose pa histori: si §7', () => {
    // 1RM 29,3 / 1,4 = 21,0 → 20 (hapi 2) do të jepte 14 përsëritje me 8–12, ndaj 22 kg, që jep 10 (V196).
    const history = session([[20, 12, 2]])
    const firstWeek = weightFor({ exerciseId: 'press', target, exercise: dumbbell, history, now: NOW, progression: { ...progression, topReps: null } })
    expect(firstWeek).toMatchObject({ weightKg: 22, basis: { kind: 'one_rm' } })
    expect(weight([])).toEqual({ weightKg: null, basis: { kind: 'choose', min: 8, max: 12 } })
  })
})

describe('pragu i rekordit (§0.3a)', () => {
  const java1 = [set({ weightKg: 60, reps: 13, loggedAt: daysAgo(7) })] // e1RM 86,0

  it('Bench Press 62,5 kg në Javën 2 (9–11): 12 përsëritje japin rekord, 11 japin vetëm 85,4', () => {
    const threshold = recordThreshold(java1, { exerciseId: 'bench', weightKg: 62.5, min: 9, max: 11 })
    expect(threshold?.reps).toBe(12)
    expect(threshold?.e1rmKg).toBeCloseTo(87.5, 5)
    expect(e1rm(62.5, 11)).toBeCloseTo(85.4, 1)
  })

  it('shfaqet deri në 2 përsëritje mbi kufirin e sipërm, jo më larg', () => {
    // 60 kg: 13 përsëritje japin sa rekordi (86,0), 14 e kalojnë: 3 mbi 11.
    expect(recordThreshold(java1, { exerciseId: 'bench', weightKg: 60, min: 9, max: 11 })).toBeNull()
    expect(recordThreshold(java1, { exerciseId: 'bench', weightKg: 60, min: 9, max: 12 })?.reps).toBe(14)
  })

  it('nën intervalin nuk shfaqet: 70 kg e kalojnë 86,0 me 7, para 9–11', () => {
    expect(recordThreshold(java1, { exerciseId: 'bench', weightKg: 70, min: 9, max: 11 })).toBeNull()
    expect(recordThreshold(java1, { exerciseId: 'bench', weightKg: 70, min: 7, max: 11 })?.reps).toBe(7)
  })

  it('rekordet e ushtrimeve të tjera nuk vlejnë', () => {
    const squat = set({ exerciseId: 'squat', weightKg: 100, reps: 10 })
    expect(recordThreshold([...java1, squat], { exerciseId: 'bench', weightKg: 62.5, min: 9, max: 11 })?.reps).toBe(12)
  })

  it('pa histori (ose vetëm me sete ngrohjeje) s\'ka rekord për të kaluar', () => {
    const warmup = [set({ weightKg: 40, reps: 10, isWarmup: true })]
    expect(recordThreshold([], { exerciseId: 'bench', weightKg: 62.5, min: 1, max: 5 })).toBeNull()
    expect(recordThreshold(warmup, { exerciseId: 'bench', weightKg: 62.5, min: 1, max: 5 })).toBeNull()
  })
})

describe('progresioni çdo seancë dhe %1RM', () => {
  const linear = { startKg: 40, incrementKg: 2.5, failuresBeforeDeload: 3, deloadPercent: 10 }

  it('nis nga pesha fillestare; rritet kur mbyllen të gjitha përsëritjet; mbetet kur jo', () => {
    expect(linearWeight(linear, [], 2.5)).toBe(40)
    expect(linearWeight(linear, [{ weightKg: 50, allRepsDone: true }], 2.5)).toBe(52.5)
    expect(linearWeight(linear, [{ weightKg: 50, allRepsDone: false }, { weightKg: 47.5, allRepsDone: true }], 2.5)).toBe(50)
  })

  it('pa peshë nisjeje (programi nga skedari) dhe pa histori nuk propozon 0 kg, por e pyet', () => {
    const target: Target = { kind: 'linear', reps: 5, ...linear, startKg: 0 }
    const proposal = weightFor({ exerciseId: 'squat', target, exercise: { equipment: 'barbell', tracking: 'weight_reps' }, history: [], now: NOW })
    expect(proposal).toEqual({ weightKg: null, basis: { kind: 'choose', min: 5, max: 5 } })
  })

  it('ulet pas N dështimesh radhazi', () => {
    const failed = (count: number) => Array.from({ length: count }, () => ({ weightKg: 60, allRepsDone: false }))
    expect(linearWeight(linear, failed(2), 2.5)).toBe(60)
    expect(linearWeight(linear, failed(3), 2.5)).toBe(52.5)
  })

  it('%1RM poshtë sipas hapit', () => {
    expect(percentWeight(100, 85, 2.5)).toBe(85)
    expect(percentWeight(93, 65, 2.5)).toBe(60)
  })
})

describe('V105: ndërrimi i bllokut, RIR te e1RM, hapi deri 10%', () => {
  const barbell = { equipment: 'barbell' as const, tracking: 'weight_reps' as const }
  const cable = { equipment: 'cable' as const, tracking: 'weight_reps' as const }
  const rule = { minRir: 2, incrementKg: 2.5 }
  const session = (kg: number, reps: number, rir: number, exerciseId = 'press') =>
    [1, 2].map((setNumber) => set({ exerciseId, sessionId: 'last', setNumber, weightKg: kg, reps, rir, loggedAt: daysAgo(3) }))
  const target = (min: number, max: number, rir?: { min: number; max: number }) => ({ kind: 'reps' as const, min, max, beyond: false, rir })

  it('Bench 1RM 100 me 3–5 · RIR 1: 100 / (1 + 6/30) = 83,3 → 82,5, me RIR te arsyeja', () => {
    const history = [set({ exerciseId: 'bench', weightKg: 100, reps: 1, rir: 0, loggedAt: daysAgo(3) })] // 1RM 103,3
    const proposal = weightFor({ exerciseId: 'bench', target: target(3, 5, { min: 1, max: 2 }), exercise: barbell, history: [{ ...history[0], weightKg: 100 / (1 + 1 / 30) }], now: NOW })
    expect(proposal.weightKg).toBe(82.5)
    expect(proposal.basis).toMatchObject({ kind: 'one_rm', reps: 5, rir: 1 })
    if (proposal.basis?.kind !== 'one_rm') throw new Error('pa arsye')
    expect(proposal.basis.oneRmKg).toBeCloseTo(100, 5)
    expect(proposal.basis.exactKg).toBeCloseTo(83.33, 2)
  })

  it('pa RIR te targeti: rir 0, si më parë', () => {
    const history = [set({ weightKg: 60, reps: 10, loggedAt: daysAgo(3) })] // 1RM 80
    const proposal = weightFor({ exerciseId: 'bench', target: target(12, 15), exercise: barbell, history, now: NOW })
    expect(proposal).toMatchObject({ weightKg: 52.5, basis: { kind: 'one_rm', rir: 0 } })
  })

  it('java e uljes 8–10 · RIR 4 pas Kulmit 3–5: nga e1RM, jo pesha e Kulmit', () => {
    const history = session(90, 5, 1) // e1RM 90 × (1 + 6/30) = 108
    const proposal = weightFor({
      exerciseId: 'press', target: target(8, 10, { min: 4, max: 4 }), exercise: barbell, history, now: NOW,
      progression: { rule, topReps: 5 },
    })
    // 108 / (1 + 14/30) = 73,6 → 72,5
    expect(proposal.weightKg).toBe(72.5)
    expect(proposal.basis).toMatchObject({ kind: 'one_rm', reps: 10, rir: 4 })
  })

  it('8–10 → 5–7: intervali ndryshon, rregulli nuk vlen; me të njëjtin interval vlen', () => {
    const history = session(80, 10, 2)
    const changed = weightFor({ exerciseId: 'press', target: target(5, 7, { min: 2, max: 2 }), exercise: barbell, history, now: NOW, progression: { rule, topReps: 10 } })
    expect(changed.basis?.kind).toBe('one_rm')
    const same = weightFor({ exerciseId: 'press', target: target(8, 10, { min: 2, max: 2 }), exercise: barbell, history, now: NOW, progression: { rule, topReps: 10 } })
    expect(same).toMatchObject({ weightKg: 82.5, basis: { kind: 'progression', earned: true } })
  })

  it('intervali ndryshon dhe s\'ka e1RM: pesha e fundit', () => {
    const history = session(20, 20, 3) // mbi 15 përsëritje
    const proposal = weightFor({ exerciseId: 'press', target: target(5, 7), exercise: barbell, history, now: NOW, progression: { rule, topReps: 20 } })
    expect(proposal).toEqual({ weightKg: 20, basis: { kind: 'last_weight', weightKg: 20 } })
  })

  it('kabllo 20 kg, +5 kg (25%): pesha mbetet 20 dhe duhen shtuar përsëritjet deri te 14', () => {
    const proposal = weightFor({ exerciseId: 'press', target: target(8, 12), exercise: cable, history: session(20, 12, 2), now: NOW, progression: { rule, topReps: 12 } })
    expect(proposal).toEqual({
      weightKg: 20,
      basis: { kind: 'progression', lastKg: 20, incrementKg: 5, minRir: 2, topReps: 12, earned: false, repsTarget: 14, repsFirst: true },
    })
  })

  it('progresion i dyfishtë: me 14 përsëritje në çdo set kablloja kalon 20 → 25, që të mos ngecë përgjithmonë', () => {
    const proposal = weightFor({ exerciseId: 'press', target: target(8, 12), exercise: cable, history: session(20, 14, 2), now: NOW, progression: { rule, topReps: 12 } })
    expect(proposal).toEqual({
      weightKg: 25,
      basis: { kind: 'progression', lastKg: 20, incrementKg: 5, minRir: 2, topReps: 12, earned: true, repsTarget: 14 },
    })
  })

  it('shtesë e madhe pa arritur as kufirin: mbetet pesha, pa "shto përsëritje"', () => {
    const proposal = weightFor({ exerciseId: 'press', target: target(8, 12), exercise: cable, history: session(20, 10, 2), now: NOW, progression: { rule, topReps: 12 } })
    expect(proposal).toMatchObject({ weightKg: 20, basis: { earned: false, repsTarget: 14 } })
    expect(proposal.basis).not.toHaveProperty('repsFirst')
  })

  it('shufër 100 kg, +2,5: 102,5; 25 kg +2,5 është saktë 10%, jo mbi të', () => {
    const at = (kg: number) => weightFor({ exerciseId: 'press', target: target(8, 12), exercise: barbell, history: session(kg, 12, 2), now: NOW, progression: { rule, topReps: 12 } })
    expect(at(100)).toMatchObject({ weightKg: 102.5, basis: { earned: true } })
    expect(at(100).basis).not.toHaveProperty('repsFirst')
    expect(at(25).weightKg).toBe(27.5)
    expect(at(20)).toMatchObject({ weightKg: 20, basis: { repsFirst: true } })
  })
})

describe('pesha e propozuar për slotin (§7)', () => {
  const steps = { barbell: 2.5, dumbbell: 2 }
  const barbell = { equipment: 'barbell' as const, tracking: 'weight_reps' as const }
  const history = [set({ weightKg: 60, reps: 10, loggedAt: daysAgo(3) })] // 1RM 80
  const reps = (min: number, max: number | null) => ({ kind: 'reps' as const, min, max, beyond: false })
  const weight = (exerciseId: string, target: Target, exercise: WeightInput['exercise'] = barbell, sets = history) => weightFor({ exerciseId, target, exercise, history: sets, now: NOW, steps }).weightKg

  it('nga 1RM aktuale dhe kufiri i sipërm, me hapin e pajisjes', () => {
    expect(weight('bench', reps(12, 15))).toBe(52.5)
    expect(weight('bench', reps(6, 8), { ...barbell, equipment: 'dumbbell' })).toBe(62)
  })

  it('kurrë 0 kg: hapi i pajisjes, ose pesha e fundit kur ishte më e vogël', () => {
    const cable = { equipment: 'cable' as const, tracking: 'weight_reps' as const }
    const sets = (weightKg: number) => [set({ exerciseId: 'fly', weightKg, reps: 6, loggedAt: daysAgo(3) })]
    const at = (kg: number) => weightFor({ exerciseId: 'fly', target: reps(9, 11), exercise: cable, history: sets(kg), now: NOW }).weightKg
    expect(at(5)).toBe(5)
    expect(at(2.5)).toBe(2.5)
    expect(at(10)).toBe(5)
  })

  it('pa kufi të sipërm: nga kufiri i poshtëm', () => {
    expect(weight('bench', reps(10, null))).toBe(60)
  })

  it('progresion çdo seancë: rritet pas seancës së plotë, mbetet pas dështimit', () => {
    const target = { kind: 'linear' as const, reps: 5, startKg: 40, incrementKg: 2.5, failuresBeforeDeload: 3, deloadPercent: 10 }
    const done = [
      set({ sessionId: 'a', weightKg: 60, reps: 5, loggedAt: daysAgo(4) }),
      set({ sessionId: 'a', setNumber: 2, weightKg: 60, reps: 5, loggedAt: daysAgo(4) }),
    ]
    expect(weight('bench', target, barbell, done)).toBe(62.5)
    const missed = [...done, set({ sessionId: 'b', weightKg: 62.5, reps: 5, loggedAt: daysAgo(2) }), set({ sessionId: 'b', setNumber: 2, weightKg: 62.5, reps: 3, loggedAt: daysAgo(2) })]
    expect(weight('bench', target, barbell, missed)).toBe(62.5)
    expect(weight('squat', target, barbell, missed)).toBe(40)
  })

  it('pesha me arsyen e §7: Bench Press 60 × 13 te Java 1 jep 62,5 kg për 9–11', () => {
    const java1 = [set({ weightKg: 60, reps: 13, loggedAt: daysAgo(7) })] // e1RM 86,0
    const proposal = weightFor({ exerciseId: 'bench', target: reps(9, 11), exercise: barbell, history: java1, now: NOW, steps })
    expect(proposal.weightKg).toBe(62.5)
    expect(proposal.basis).toMatchObject({ kind: 'one_rm', reps: 11, stepKg: 2.5 })
    if (proposal.basis?.kind !== 'one_rm') throw new Error('pa arsye')
    expect(proposal.basis.oneRmKg).toBeCloseTo(86, 5)
    expect(proposal.basis.exactKg).toBeCloseTo(62.93, 2)
  })

  it('me histori por pa e1RM (pulpat mbi 15 përsëritje): pesha e fundit e përdorur', () => {
    const machine = { equipment: 'machine' as const, tracking: 'weight_reps' as const }
    const calves = [
      set({ exerciseId: 'calf', weightKg: 70, reps: 28, loggedAt: daysAgo(14) }),
      set({ exerciseId: 'calf', weightKg: 80, reps: 26, loggedAt: daysAgo(7) }),
      set({ exerciseId: 'calf', weightKg: 100, reps: 20, isWarmup: true, loggedAt: daysAgo(6) }),
    ]
    expect(weightFor({ exerciseId: 'calf', target: reps(15, 20), exercise: machine, history: calves, now: NOW, steps })).toEqual({
      weightKg: 80,
      basis: { kind: 'last_weight', weightKg: 80 },
    })
    const withoutWeight = [...calves, set({ exerciseId: 'calf', weightKg: null, reps: 30, loggedAt: daysAgo(5) })]
    expect(weightFor({ exerciseId: 'calf', target: reps(15, 20), exercise: machine, history: withoutWeight, now: NOW, steps }).weightKg).toBe(80)
  })

  it('pa histori: pa peshë, me intervalin ku zgjidhet pesha', () => {
    expect(weightFor({ exerciseId: 'squat', target: reps(12, 15), exercise: barbell, history, now: NOW, steps })).toEqual({
      weightKg: null,
      basis: { kind: 'choose', min: 12, max: 15 },
    })
  })

  it('%1RM me arsyen; pa 1RM, kërkon 1RM-në', () => {
    const target = { kind: 'percent_1rm' as const, percent: 75, reps: 5, amrap: false }
    expect(weightFor({ exerciseId: 'bench', target, exercise: barbell, history, now: NOW, steps })).toEqual({
      weightKg: 60,
      basis: { kind: 'percent_1rm', oneRmKg: 80, percent: 75, exactKg: 60, stepKg: 2.5 },
    })
    expect(weightFor({ exerciseId: 'squat', target, exercise: barbell, history, now: NOW, steps })).toEqual({
      weightKg: null,
      basis: { kind: 'needs_one_rm' },
    })
  })

  it('progresion çdo seancë përmes së njëjtës rrugë', () => {
    const target = { kind: 'linear' as const, reps: 5, startKg: 40, incrementKg: 2.5, failuresBeforeDeload: 3, deloadPercent: 10 }
    const done = [set({ sessionId: 'a', weightKg: 60, reps: 5, loggedAt: daysAgo(4) })]
    expect(weightFor({ exerciseId: 'bench', target, exercise: barbell, history: done, now: NOW, steps })).toEqual({
      weightKg: 62.5,
      basis: { kind: 'linear' },
    })
  })

  it('pa peshë për ushtrimin me kohë', () => {
    expect(weightFor({ exerciseId: 'bench', target: { kind: 'timed', seconds: 60 }, exercise: barbell, history, now: NOW, steps })).toEqual({ weightKg: null, basis: null })
  })
})

describe('V196: pesha e rrumbullakosur mbetet brenda intervalit', () => {
  const reps = (min: number, max: number | null, rir?: { min: number; max: number }) => ({ kind: 'reps' as const, min, max, beyond: false, ...(rir ? { rir } : {}) })
  const at = (equipment: 'barbell' | 'dumbbell' | 'cable' | 'machine', target: Target, sets: HistorySet[], values: Partial<WeightInput> = {}) =>
    weightFor({ exerciseId: 'bench', target, exercise: { equipment, tracking: 'weight_reps' }, history: sets, now: NOW, ...values })
  const session = (weightKg: number, repsDone: number[], values: Partial<HistorySet> = {}) =>
    repsDone.map((value, index) => set({ weightKg, reps: value, setNumber: index + 1, loggedAt: daysAgo(7), ...values }))

  it('hapi 5 kg: 40 × 16, 15, 16 jep 45 kg për 9–11, jo 40 (rreth 15 përsëritje)', () => {
    expect(at('machine', reps(9, 11), session(40, [15, 15])).weightKg).toBe(45)
  })

  it('hapi 2 kg dhe 5 kg te 6–8: pesha nuk mbetet ajo e 9–11', () => {
    // 1RM 19,6: 14 kg do të jepte 12 përsëritje; 16 kg jep rreth 7.
    expect(at('dumbbell', reps(6, 8), session(14, [12, 11])).weightKg).toBe(16)
    // 1RM 68,3: 50 kg do të jepte 11; 55 kg jep rreth 7.
    expect(at('cable', reps(6, 8), session(50, [11, 10])).weightKg).toBe(55)
  })

  it('hapi lart nuk merret kur do të binte nën mesin e intervalit, ose kur poshtë është tashmë brenda tij', () => {
    // 1RM 80 te 12–15: 52,5 kg jep rreth 15,7, ndaj mbetet.
    expect(at('barbell', reps(12, 15), session(60, [10])).weightKg).toBe(52.5)
    // Kabllo 10 × 6 te 9–11: 5 kg është e lehtë, por 10 kg jep vetëm 6.
    expect(at('cable', reps(9, 11), session(10, [6])).weightKg).toBe(5)
    // RIR i synuar hyn te llogaria: 1RM 100, 3–5 me RIR 1.
    expect(at('barbell', reps(3, 5, { min: 1, max: 1 }), [], { override: { oneRmKg: 100, setAt: daysAgo(1) } }).weightKg).toBe(82.5)
  })

  it('pas Javës 0 (12 me RIR 2 te 12–15) pesha mbetet me çdo hap; kur 1RM-ja do ta ulte, e thotë pse', () => {
    for (const [equipment, weightKg] of [['barbell', 40], ['dumbbell', 8], ['dumbbell', 14], ['cable', 10], ['cable', 20], ['machine', 45]] as const) {
      expect(at(equipment, reps(12, 15), session(weightKg, [12, 12, 12], { rir: 2 })).weightKg, `${equipment} ${weightKg}`).toBe(weightKg)
    }
    expect(at('barbell', reps(12, 15), session(40, [12, 12, 12], { rir: 2 }))).toEqual({ weightKg: 40, basis: { kind: 'held', weightKg: 40, min: 12 } })
  })

  it('më shumë se intervali e ngre peshën, jo vetëm e mban', () => {
    expect(at('barbell', reps(12, 15), session(40, [15, 15, 15], { rir: 2 })).weightKg).toBe(42.5)
  })

  it('nën kufirin e poshtëm pesha ulet si më parë', () => {
    expect(at('barbell', reps(12, 15), session(40, [10, 9, 8])).weightKg).toBe(35)
  })

  it('një interval tjetër nuk mban peshën e vjetër: 3–5 te 12–15', () => {
    expect(at('barbell', reps(12, 15), session(72.5, [4, 4, 3])).weightKg).toBeLessThan(60)
  })

  it('java e uljes me RIR 4 nuk mbahet nga sete me RIR 2', () => {
    const proposal = at('barbell', reps(8, 10, { min: 4, max: 4 }), session(60, [10, 10, 10], { rir: 2 }))
    expect(proposal.basis?.kind).toBe('one_rm')
    expect(proposal.weightKg).toBeLessThan(60)
  })

  it('1RM me dorë pas seancës fiton mbi peshën e saj; para saj jo', () => {
    const done = session(40, [12, 12, 12], { rir: 2 })
    expect(at('barbell', reps(12, 15), done, { override: { oneRmKg: 45, setAt: daysAgo(1) } }).weightKg).toBe(30)
    expect(at('barbell', reps(12, 15), done, { override: { oneRmKg: 45, setAt: daysAgo(20) } }).weightKg).toBe(40)
  })

  it('pesha e punës është seti në mes: një set i vetëm më i rëndë nuk e vendos', () => {
    const sets = [...session(45, [12]), ...session(40, [13, 13, 12]).map((entry, index) => ({ ...entry, setNumber: index + 2 }))]
    expect(at('barbell', reps(12, 15), sets).weightKg).toBe(42.5)
    expect(at('barbell', reps(12, 15), [...session(50, [6]), ...session(40, [12, 12, 12])]).weightKg).toBe(40)
  })
})

describe('referenca te një xhiro e dytë (V196)', () => {
  const first = [
    set({ run: 1, blockPosition: 0, blockName: 'Java 0', blockWeeks: 1, sessionId: 'j0', weightKg: 45, reps: 15, loggedAt: daysAgo(90) }),
    set({ run: 1, blockPosition: 1, sessionId: 'f1', weightKg: 50, reps: 14, loggedAt: daysAgo(84) }),
    set({ run: 1, blockPosition: 3, blockName: 'Faza 3', sessionId: 'f3', weightKg: 60, reps: 13, loggedAt: daysAgo(28) }),
    set({ run: 1, blockPosition: 3, blockName: 'Faza 3', sessionId: 'f3-4', week: 4, weightKg: 80, reps: 4, loggedAt: daysAgo(7) }),
  ]
  const blocks = [0, 1, 2, 3].map((position) => ({ id: `b${position}`, position }))
  const lastRun = { blocks: [blocks[3], blocks[2], blocks[1]], program: blocks }
  const at = { exerciseId: 'bench', blockPosition: 1, week: 1, setNumber: 1, run: 2, lastRun }

  it('faza e parë krahasohet me të njëjtën javë të fazës së fundit, jo me Javën 0 e as me 3–5', () => {
    expect(reference(first, at)).toMatchObject({ kind: 'previous_block', blockName: 'Faza 3', week: 1, weightKg: 60 })
  })

  it('faza e dytë merr fazën e parë të xhiros së vet', () => {
    const second = [...first, set({ run: 2, blockPosition: 1, sessionId: 'r2', weightKg: 62.5, reps: 14, loggedAt: daysAgo(3) })]
    expect(reference(second, { ...at, blockPosition: 2 })).toMatchObject({ kind: 'previous_block', blockName: 'Faza 1', weightKg: 62.5 })
  })

  it('pa sete të së njëjtës javë: herën e fundit', () => {
    expect(reference(first, { ...at, week: 2 })).toMatchObject({ kind: 'last_time', weightKg: 80 })
  })

  it('vetëm blloqet me të njëjtin interval dhe nga xhiroja e fundit', () => {
    expect(reference(first, { ...at, lastRun: { ...lastRun, blocks: [blocks[1]] } })).toMatchObject({ kind: 'previous_block', blockName: 'Faza 1', weightKg: 50 })
    expect(reference(first, { ...at, lastRun: { ...lastRun, blocks: [] } })).toMatchObject({ kind: 'last_time', weightKg: 80 })
    expect(reference(first, { ...at, run: 3 })).toMatchObject({ kind: 'last_time' })
  })

  it('pas një programi tjetër: herën e fundit, jo blloku i tij dhe as xhiroja e vjetër', () => {
    // "Forca" është te pozicioni 0 dhe te java 1, si një bllok i këtij programi.
    const other = set({ run: 1, blockId: 'forca', blockPosition: 0, blockName: 'Forca', sessionId: 'forca', weightKg: 90, reps: 5, loggedAt: daysAgo(2) })
    expect(reference([...first, other], at)).toMatchObject({ kind: 'last_time', blockName: 'Forca', weightKg: 90 })
    expect(reference([...first, other], { ...at, run: 1 })).toMatchObject({ kind: 'previous_block', blockName: 'Java 0', weightKg: 45 })
    // Një program tjetër para xhiros së kaluar nuk e prek.
    expect(reference([...first, { ...other, loggedAt: daysAgo(200) }], at)).toMatchObject({ kind: 'previous_block', blockName: 'Faza 3' })
  })
})

describe('"Herën e kaluar": i njëjti ushtrim në dy vende të ditës', () => {
  const at = { exerciseId: 'bench', blockPosition: 1, week: 2, sessionId: 'now' }
  const place = (slotId: string, weightKg: number, reps: number, from: number, sessionId = 'last') =>
    [1, 2, 3].map((setNumber) => set({ sessionId, slotId, setNumber, weightKg, reps, loggedAt: daysAgo(7 - (from + setNumber) / 1000) }))
  const history = [...place('heavy', 100, 5, 0), ...place('light', 70, 10, 10)]
  const loads = (slotId: string | undefined, numbers = [1, 2, 3]) => numbers.map((setNumber) => reference(history, { ...at, setNumber, slotId })?.weightKg)

  it('secili vend merr setet e veta, edhe seti i shtuar', () => {
    expect(loads('heavy')).toEqual([100, 100, 100])
    expect(loads('light', [1, 2, 3, 4])).toEqual([70, 70, 70, 70])
  })

  it('vendi pa histori (program tjetër, "Vetëm sot") merr setet e një vendi të vetëm, të parit', () => {
    expect(loads('other')).toEqual([100, 100, 100])
    expect(loads(undefined)).toEqual([100, 100, 100])
  })
})

describe('kufiri 84-ditor i xhiros së kaluar matet nga fundi i saj (V253a)', () => {
  const blocks = [0, 1].map((position) => ({ id: `b${position}`, position }))
  // Faza 1 u bë 84 ditë para fundit të xhiros 1; xhiroja mbaroi `daysAgo(end)`.
  const run1 = (end: number) => [
    set({ run: 1, blockPosition: 0, sessionId: 'f1', loggedAt: daysAgo(end + 84) }),
    set({ run: 1, blockPosition: 1, sessionId: 'f2', exerciseId: 'squat', loggedAt: daysAgo(end) }),
  ]
  const late = new Date(NOW.getTime() - 9.5 * 3_600_000)

  it.each([0, 7, 21, 84])('rinisje %i ditë pas fundit: xhiroja e kaluar numërohet, në çdo orë', (gap) => {
    expect(lastRunCounts(run1(gap), blocks, 2, NOW)).toBe(true)
    expect(lastRunCounts(run1(gap), blocks, 2, late)).toBe(true)
  })

  it('pas 85 ditësh nga fundi nuk numërohet më', () => {
    expect(lastRunCounts(run1(85), blocks, 2, NOW)).toBe(false)
  })

  it('pasi xhiroja e re nis, matet deri te nisja e saj', () => {
    const second = [...run1(100), set({ run: 2, blockPosition: 0, sessionId: 'r2', loggedAt: daysAgo(30) })]
    expect(lastRunCounts(second, blocks, 2, NOW)).toBe(true)
  })

  it('pa sete të xhiros së kaluar: jo', () => {
    expect(lastRunCounts([], blocks, 2, NOW)).toBe(false)
  })
})

describe('V267a: seti i parë i dështuar që app-i e uli nuk e ngre javën tjetër (KG1)', () => {
  const barbell = { equipment: 'barbell' as const, tracking: 'weight_reps' as const }
  const target = { kind: 'reps' as const, min: 5, max: 7, beyond: false }
  const rule = { minRir: 0, incrementKg: 2.5 }
  const session = (sets: [kg: number, reps: number][], sessionId = 'first', loggedAt = 3) =>
    sets.map(([weightKg, reps], index) => set({ exerciseId: 'press', slotId: 'a', sessionId, setNumber: index + 1, weightKg, reps, rir: 0, loggedAt: daysAgo(loggedAt - index / 1000) }))
  const propose = (history: HistorySet[], progression = true) =>
    weightFor({ exerciseId: 'press', target, exercise: barbell, history, now: NOW, ...(progression ? { progression: { rule, topReps: 7 } } : {}) })

  it('130×3, pastaj 110×5 katër herë: java tjetër niset nga 110', () => {
    const history = session([[60, 3], [50, 5], [50, 5], [50, 5], [50, 5]])
    expect(propose(history)).toMatchObject({ weightKg: 50, basis: { kind: 'progression', lastKg: 50, earned: false } })
  })

  it('setet e ulura në kufirin e sipërm: shtesa nga pesha e tyre', () => {
    expect(propose(session([[60, 3], [50, 7], [50, 7], [50, 7]]))).toMatchObject({ weightKg: 52.5, basis: { kind: 'progression', lastKg: 50, earned: true } })
  })

  it('pa rregull progresi: seti i dështuar nuk e ngre peshën as përmes 1RM-së', () => {
    const history = session([[60, 3], [50, 5], [50, 5], [50, 5], [50, 5]])
    expect(propose(history, false)).toMatchObject({ weightKg: 50, basis: { kind: 'held' } })
  })

  it('pa rregull progresi: as pas seancës së dytë seti i dështuar nuk kthehet te 1RM-ja', () => {
    const history = [...session([[60, 3], [50, 5], [50, 5], [50, 5]], 'first', 10), ...session([[50, 5], [50, 5], [50, 5]], 'second', 3)]
    expect(propose(history, false)).toMatchObject({ weightKg: 50 })
  })

  it('pa rregull progresi: seti i dështuar nuk e rrëzon peshën e dëshmuar nga setet e tjera', () => {
    expect(propose(session([[60, 4], [57.5, 5], [57.5, 5]]), false)).toMatchObject({ weightKg: 57.5, basis: { kind: 'held' } })
  })

  // Uljet me qëllim mbeten si sot.
  it('piramidë me setin e fundit më të rëndë: pesha më e rëndë', () => {
    expect(propose(session([[40, 7], [50, 7], [60, 7]]))).toMatchObject({ weightKg: 62.5, basis: { lastKg: 60 } })
  })

  it('set i rëndë i bërë dhe back-off: pesha e rëndë mbetet', () => {
    expect(propose(session([[60, 5], [50, 10], [50, 10]]))).toMatchObject({ weightKg: 60, basis: { lastKg: 60, earned: false } })
  })

  it('ushtrim me histori: një set i dështuar dhe ulja me dorë lënë peshën si sot', () => {
    const history = [...session([[60, 7]], 'old', 10), ...session([[60, 3], [50, 7]], 'last', 3)]
    expect(propose(history)).toMatchObject({ weightKg: 60, basis: { lastKg: 60, earned: false } })
  })

  it('i njëjti ushtrim në dy vende: vendi i lehtë nuk e hedh setin e rëndë', () => {
    const history = [...session([[60, 4]]), ...session([[40, 12]]).map((entry) => ({ ...entry, slotId: 'b', loggedAt: daysAgo(2) }))]
    expect(propose(history)).toMatchObject({ weightKg: 60, basis: { lastKg: 60 } })
  })
})

describe('V267b: shtesa javë pas jave mbetet e plotë në lb', () => {
  it('20 javë +5 lb nga 135 lb', () => {
    const step = 5 * 0.45359237
    const toKg = (lb: number) => Math.round(lb * 0.45359237 * 100) / 100
    let kg = toKg(135)
    for (let week = 1; week <= 20; week++) {
      const history = [set({ exerciseId: 'press', sessionId: `w${week}`, weightKg: kg, reps: 7, rir: 2 })]
      kg = weightFor({
        exerciseId: 'press',
        target: { kind: 'reps', min: 5, max: 7, beyond: false },
        exercise: { equipment: 'barbell', tracking: 'weight_reps' },
        history,
        now: NOW,
        steps: { barbell: step },
        progression: { rule: { minRir: 0, incrementKg: toKg(5) }, topReps: 7 },
      }).weightKg!
      expect((kg / 0.45359237).toFixed(1)).toBe((135 + week * 5).toFixed(1))
    }
  })
})

describe('V267b: receta lineare mbetet e plotë në lb', () => {
  it('20 seanca +5 lb nga 135 lb', () => {
    const toKg = (lb: number) => Math.round(lb * 0.45359237 * 100) / 100
    const recipe = { startKg: toKg(135), incrementKg: toKg(5), failuresBeforeDeload: 3, deloadPercent: 10 }
    let kg = linearWeight(recipe, [], 5 * 0.45359237)
    for (let session = 1; session <= 20; session++) {
      kg = linearWeight(recipe, [{ weightKg: kg, allRepsDone: true }], 5 * 0.45359237)
      expect((kg / 0.45359237).toFixed(1)).toBe((135 + session * 5).toFixed(1))
    }
  })
})
