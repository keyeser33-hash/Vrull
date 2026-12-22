import type { HistorySet } from '@/program/loads'
import type { Program, Target } from '@/program/types'
import { type CoachSlot, nextLift, nextOccurrence, sessionProgress } from './coach-note'

// Shënimi i trajnerit (V158), pa bazë: përparimi i seancës kundrejt herës së kaluar të çdo ushtrimi, dita
// e programit herën tjetër dhe ushtrimi i rreshtit "Herën tjetër".

let counter = 0

/** Setet e punës të një seance, me radhë, një minutë larg njëri-tjetrit. */
function session(id: string, day: string, sets: [exerciseId: string, weightKg: number | null, reps: number, options?: { warmup?: boolean; rir?: number }][]): HistorySet[] {
  return sets.map(([exerciseId, weightKg, reps, options], index) => ({
    id: `set-${++counter}`,
    exerciseId,
    sessionId: id,
    run: 1,
    blockPosition: 1,
    blockName: 'Faza 1',
    blockWeeks: 4,
    week: 1,
    setNumber: index + 1,
    weightKg,
    reps,
    rir: options?.rir ?? null,
    isWarmup: options?.warmup ?? false,
    loggedAt: `${day}T18:${String(index).padStart(2, '0')}:00.000Z`,
  }))
}

describe('përparimi i seancës kundrejt herës së kaluar', () => {
  it('seanca e parë e ushtrimeve: pa rresht', () => {
    const history = session('a', '2026-12-07', [
      ['squat', 60, 10],
      ['curl', 12, 10],
    ])
    expect(sessionProgress(history, 'a')).toBeNull()
  })

  it('pesha më e madhe: "+2,5 kg", me e1RM-në që u rrit', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 10], ['squat', 60, 10]]), ...session('b', '2026-12-14', [['squat', 62.5, 10], ['squat', 62.5, 9]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'weight', exerciseId: 'squat', deltaKg: 2.5 })
  })

  it('e njëjta peshë me më shumë përsëritje: "+2 përsëritje me 60 kg"', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 8]]), ...session('b', '2026-12-14', [['squat', 60, 10]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'reps', exerciseId: 'squat', deltaReps: 2, weightKg: 60 })
  })

  it('e1RM më e lartë me peshë më të vogël: rritja e e1RM-së', () => {
    // 60 × 5 = e1RM 70; 55 × 10 = 73,3.
    const history = [...session('a', '2026-12-07', [['squat', 60, 5]]), ...session('b', '2026-12-14', [['squat', 55, 10]])]
    const progress = sessionProgress(history, 'b')
    expect(progress).toMatchObject({ kind: 'e1rm', exerciseId: 'squat' })
    expect(progress?.kind === 'e1rm' && progress.deltaKg).toBeCloseTo(3.33, 2)
  })

  it('nga disa ushtrime: ai me rritjen më të madhe të e1RM-së, edhe kur nuk është i pari', () => {
    // Curl: 12 × 10 → 14 × 10 (e1RM +2,7); Squat: 60 × 10 → 62,5 × 10 (e1RM +3,3).
    const history = [
      ...session('a', '2026-12-07', [['curl', 12, 10], ['squat', 60, 10]]),
      ...session('b', '2026-12-14', [['curl', 14, 10], ['squat', 62.5, 10]]),
    ]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'weight', exerciseId: 'squat', deltaKg: 2.5 })
  })

  it('pa rritje të e1RM-së: pesha më e madhe vjen e dyta (Java 3–5 pas 9–11)', () => {
    // 60 × 12 = e1RM 84; 65 × 8 = 82,3: pesha u rrit, e1RM-ja jo.
    const history = [...session('a', '2026-12-07', [['squat', 60, 12]]), ...session('b', '2026-12-14', [['squat', 65, 8]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'weight', exerciseId: 'squat', deltaKg: 5 })
  })

  it('pa e1RM (mbi 15 përsëritje): pesha më e madhe numërohet', () => {
    const history = [...session('a', '2026-12-07', [['calf', 40, 30]]), ...session('b', '2026-12-14', [['calf', 45, 30]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'weight', exerciseId: 'calf', deltaKg: 5 })
  })

  it('të njëjtat pesha dhe përsëritje: "Mbajte peshat e herës së kaluar"', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 10], ['curl', 12, 10]]), ...session('b', '2026-12-14', [['squat', 60, 10], ['curl', 12, 10]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'held' })
  })

  it('më lehtë se herën e kaluar, pa asnjë rritje: "Sot më lehtë"', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 10], ['curl', 12, 10]]), ...session('b', '2026-12-14', [['squat', 55, 10], ['curl', 12, 10]])]
    expect(sessionProgress(history, 'b')).toEqual({ kind: 'lighter' })
  })

  it('ngrohjet nuk numërohen; herën e kaluar është seanca e fundit para kësaj, jo më e mira', () => {
    const history = [
      ...session('a', '2026-12-01', [['squat', 70, 10]]),
      ...session('b', '2026-12-07', [['squat', 60, 10]]),
      ...session('c', '2026-12-14', [['squat', 80, 3, { warmup: true }], ['squat', 62.5, 10]]),
      // Një seancë pas kësaj nuk e ndryshon shënimin e saj.
      ...session('d', '2026-12-21', [['squat', 50, 10]]),
    ]
    expect(sessionProgress(history, 'c')).toEqual({ kind: 'weight', exerciseId: 'squat', deltaKg: 2.5 })
  })

  it('setet pa peshë nuk krahasohen', () => {
    const history = [...session('a', '2026-12-07', [['pullup', null, 8]]), ...session('b', '2026-12-14', [['pullup', null, 10]])]
    expect(sessionProgress(history, 'b')).toBeNull()
  })

  it('RIR-i hyn te e1RM-ja si te historiku', () => {
    // 60 × 10 RIR 0 = 80; 60 × 9 RIR 2 = 82: përsëritjet ranë, por e1RM-ja u rrit.
    const history = [...session('a', '2026-12-07', [['squat', 60, 10]]), ...session('b', '2026-12-14', [['squat', 60, 9, { rir: 2 }]])]
    expect(sessionProgress(history, 'b')).toMatchObject({ kind: 'e1rm', exerciseId: 'squat' })
  })
})

describe('krahasimi vetëm me të njëjtin interval (V169c)', () => {
  // Intervali sipas seancës: "a" dhe "c" janë 12–15, "b" 9–11.
  const rangeOf = (set: HistorySet) => (set.sessionId === 'b' ? '9-11' : '12-15')

  it('12–15 → 9–11 pa rritje të e1RM-së: pa rresht, jo "Sot më lehtë"', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 13]]), ...session('b', '2026-12-14', [['squat', 55, 11]])]
    expect(sessionProgress(history, 'b', rangeOf)).toBeNull()
  })

  it('12–15 → 9–11 me e1RM më të lartë: vetëm e1RM-ja, jo pesha', () => {
    const history = [...session('a', '2026-12-07', [['squat', 60, 10]]), ...session('b', '2026-12-14', [['squat', 65, 10]])]
    expect(sessionProgress(history, 'b', rangeOf)).toMatchObject({ kind: 'e1rm', exerciseId: 'squat' })
  })

  it('pesha krahasohet me seancën me të njëjtin interval, me emrin e javës së saj', () => {
    const history = [...session('a', '2026-12-01', [['squat', 60, 13]]), ...session('b', '2026-12-07', [['squat', 70, 10]]), ...session('c', '2026-12-14', [['squat', 62.5, 13]])]
    expect(sessionProgress(history, 'c', rangeOf)).toEqual({ kind: 'weight', exerciseId: 'squat', deltaKg: 2.5, reference: { blockName: 'Faza 1', blockWeeks: 4, week: 1, run: 1 } })
  })
})

const PROGRAM: Program = {
  id: 'p',
  blocks: [
    { id: 'b1', position: 1, name: 'Faza 1', weeks: 2 },
    { id: 'b2', position: 2, name: 'Faza 2', weeks: 1 },
  ],
  days: [
    { id: 'd1', position: 1, name: 'A' },
    { id: 'd2', position: 2, name: 'B' },
  ],
  slots: [],
  overrides: [],
  exercises: {},
}

describe('dita e programit herën tjetër', () => {
  const at = (blockId: string, week: number, dayId: string) => ({ run: 1, blockId, week, dayId, completed: false })

  it('java pas kësaj, e njëjta ditë; pas javës së fundit të bllokut, blloku i radhës', () => {
    expect(nextOccurrence(PROGRAM, at('b1', 1, 'd1'))).toEqual(at('b1', 2, 'd1'))
    expect(nextOccurrence(PROGRAM, at('b1', 2, 'd2'))).toEqual(at('b2', 1, 'd2'))
  })

  it('pas javës së fundit të programit: null', () => {
    expect(nextOccurrence(PROGRAM, at('b2', 1, 'd1'))).toBeNull()
  })

  it('një ditë ose bllok që programi nuk e ka: null', () => {
    expect(nextOccurrence(PROGRAM, at('b1', 1, 'zz'))).toBeNull()
    expect(nextOccurrence(PROGRAM, at('zz', 1, 'd1'))).toBeNull()
  })
})

describe('ushtrimi i rreshtit "Herën tjetër"', () => {
  const reps = (min: number, max: number): Target => ({ kind: 'reps', min, max, beyond: false })
  const slots: CoachSlot[] = [
    { exerciseId: 'bench', weightKg: null, target: reps(10, 12) },
    { exerciseId: 'squat', weightKg: 65, target: reps(10, 12) },
    { exerciseId: 'curl', weightKg: 14, target: reps(10, 12) },
  ]

  it('ushtrimi i përparimit kur dita e ka me peshë', () => {
    expect(nextLift(slots, 'curl')).toEqual({ exerciseId: 'curl', weightKg: 14, target: reps(10, 12) })
  })

  it('përndryshe i pari me peshë', () => {
    expect(nextLift(slots, 'bench')).toEqual({ exerciseId: 'squat', weightKg: 65, target: reps(10, 12) })
    expect(nextLift(slots, null)).toEqual({ exerciseId: 'squat', weightKg: 65, target: reps(10, 12) })
  })

  it('pa asnjë peshë: null', () => {
    expect(nextLift([{ exerciseId: 'bench', weightKg: null, target: reps(10, 12) }], null)).toBeNull()
  })
})
