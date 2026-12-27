import type { HistorySet } from '@/program/loads'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import type { Program } from '@/program/types'
import { planSession } from '@/program/engine'
import { acceptAll, fromKg, pendingWeights, postpone, shownKg, weekAccepted, weekToReview, weekWeights, type WeekWeightRow, type WeekWeightsInput } from './week-weights'

// Shembujt e kanavacës "Vrull · Ekranet" (SPEC §0.3a): Faza 1, Bench Press dhe Triceps Pressdown.
const NOW = new Date('2026-11-08T18:00:00.000Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()

let counter = 0
function set(values: Partial<HistorySet>): HistorySet {
  counter += 1
  return {
    id: `set-${counter}`,
    exerciseId: 'Bench Press',
    sessionId: 'f1-j1-d1',
    run: 1,
    blockPosition: 1,
    blockName: 'Faza 1',
    blockWeeks: 4,
    week: 1,
    setNumber: 1,
    weightKg: 60,
    reps: 13,
    rir: null,
    isWarmup: false,
    loggedAt: daysAgo(7),
    ...values,
  }
}

const program = SHORTCUT_TO_SIZE.program
const FAZA_1 = 'faza-1'
const input = (values: Partial<WeekWeightsInput>): WeekWeightsInput => ({
  program,
  week: { blockId: FAZA_1, week: 2 },
  history: [],
  now: NOW,
  overrides: {},
  steps: {},
  decisions: [],
  run: 1,
  ...values,
})
const rowOf = (rows: ReturnType<typeof weekWeights>, exerciseId: string) => rows.find((row) => row.exerciseId === exerciseId)

describe('peshat e javës (V23, §7)', () => {
  it('Bench Press 60 × 13 te Java 1 → Java 2: 62,5 kg për 9–11, me llogarinë', () => {
    const rows = weekWeights(input({ history: [set({})] }))
    const bench = rowOf(rows, 'Bench Press')
    expect(bench).toMatchObject({
      dayNumber: 1,
      sets: 4,
      target: { kind: 'reps', min: 9, max: 11 },
      previousKg: 60,
      weightKg: 62.5,
      proposal: { weightKg: 62.5, basis: { kind: 'one_rm', reps: 11, stepKg: 2.5 } },
    })
  })

  it('Java 3 (6–8) pas 62,5 × 12 te Java 2: Bench Press 67,5 kg; Triceps Pressdown 35 kg te kabëlli me hap 5 (V196)', () => {
    const history = [
      set({}),
      set({ sessionId: 'f1-j2-d1', week: 2, weightKg: 62.5, reps: 12, loggedAt: daysAgo(0) }), // e1RM 87,5
      set({ exerciseId: 'Triceps Pressdown', sessionId: 'f1-j2-d1', week: 2, weightKg: 30, reps: 11, rir: 2, loggedAt: daysAgo(0) }), // 43,0
    ]
    const rows = weekWeights(input({ week: { blockId: FAZA_1, week: 3 }, history }))
    expect(rowOf(rows, 'Bench Press')).toMatchObject({ target: { min: 6, max: 8 }, weightKg: 67.5 })
    const triceps = rowOf(rows, 'Triceps Pressdown')
    // 30 kg do të jepte 13 përsëritje te 6–8; 35 kg jep rreth 7.
    expect(triceps).toMatchObject({ previousKg: 30, weightKg: 35, proposal: { basis: { kind: 'one_rm', reps: 8, stepKg: 5 } } })
    if (triceps?.proposal.basis?.kind !== 'one_rm') throw new Error('pa arsye')
    expect(triceps.proposal.basis.oneRmKg).toBeCloseTo(43, 5)
    expect(triceps.proposal.basis.exactKg).toBeCloseTo(33.9, 1)
  })

  it('pulpat me setet mbi 15 përsëritje te Java 1: pesha e fundit', () => {
    const calves = [set({ exerciseId: 'Standing Calf Raise', weightKg: 80, reps: 27 })]
    expect(rowOf(weekWeights(input({ history: calves })), 'Standing Calf Raise')).toMatchObject({
      target: { min: 15, max: 20 },
      previousKg: 80,
      weightKg: 80,
      proposal: { basis: { kind: 'last_weight', weightKg: 80 } },
    })
  })

  it('1RM e vendosur me dorë vlen derisa një seancë të japë më shumë', () => {
    const overrides = { 'Bench Press': { oneRmKg: 100, setAt: daysAgo(3) } }
    // 100 / (1 + 11/30) = 73,2 → 72,5
    expect(rowOf(weekWeights(input({ history: [set({})], overrides })), 'Bench Press')?.weightKg).toBe(72.5)
  })

  it('hapi i peshës sipas cilësimeve të përdoruesit', () => {
    const history = [set({ exerciseId: 'Triceps Pressdown', weightKg: 30, reps: 11, rir: 2 })] // 43,0
    const rows = weekWeights(input({ week: { blockId: FAZA_1, week: 3 }, history, steps: { cable: 2.5 } }))
    expect(rowOf(rows, 'Triceps Pressdown')?.weightKg).toBe(32.5)
  })

  describe('vendimi i përdoruesit', () => {
    const bench = program.slots.find((slot) => slot.exerciseId === 'Bench Press')!.id

    it('pesha e ndryshuar vlen në vend të propozimit; propozimi mbetet për krahasim', () => {
      const decision = { slotId: bench, exerciseId: 'Bench Press', weightKg: 60, status: 'changed' as const }
      const row = rowOf(weekWeights(input({ history: [set({})], decisions: [decision] })), 'Bench Press')
      expect(row).toMatchObject({ weightKg: 60, decision, proposal: { weightKg: 62.5 } })
    })

    it('"Prano të gjitha": çdo propozim me peshë bëhet vendim', () => {
      const rows = weekWeights(input({ history: [set({})] }))
      expect(acceptAll(rows)).toEqual([{ slotId: bench, exerciseId: 'Bench Press', weightKg: 62.5, status: 'accepted' }])
    })

    it('"Prano të gjitha" nuk prek peshën që përdoruesi ndryshoi', () => {
      const changed = { slotId: bench, exerciseId: 'Bench Press', weightKg: 60, status: 'changed' as const }
      expect(acceptAll(weekWeights(input({ history: [set({})], decisions: [changed] })))).toEqual([])
    })

    it('"Më vonë" me interval tjetër nga java e kaluar mban propozimin (V168g); pa histori, asgjë', () => {
      expect(postpone(weekWeights(input({ history: [set({})] })))).toEqual([{ slotId: bench, exerciseId: 'Bench Press', weightKg: 62.5, status: 'postponed' }])
    })

    it('"Më vonë" nuk prek peshën që përdoruesi ndryshoi', () => {
      const changed = { slotId: bench, exerciseId: 'Bench Press', weightKg: 65, status: 'changed' as const }
      expect(postpone(weekWeights(input({ history: [set({})], decisions: [changed] })))).toEqual([])
    })

    it('vendimi për një ushtrim tjetër të slotit nuk vlen', () => {
      const decision = { slotId: bench, exerciseId: 'Incline Bench Press', weightKg: 40, status: 'accepted' as const }
      const row = rowOf(weekWeights(input({ history: [set({})], decisions: [decision] })), 'Bench Press')
      expect(row).toMatchObject({ weightKg: 62.5, decision: null })
    })
  })

  describe('programi i përdoruesit me rregull progresi', () => {
    // Sipër/poshtë: dy blloqe, një ditë, Dumbbell Shoulder Press 8–12 çdo javë (V105: kur intervali ndryshon, rregulli nuk vlen).
    // Shtesa +2,5 kg ndjek hapin e dumbbell-it (2 kg): +2 (V2-E1-10).
    const custom: Program = {
      id: 'custom',
      blocks: [
        { id: 'b1', position: 0, name: 'Blloku 1', weeks: 2 },
        { id: 'b2', position: 1, name: 'Blloku 2', weeks: 2 },
      ],
      days: [{ id: 'd1', position: 0, name: 'Sipër' }],
      slots: [{ id: 's1', dayId: 'd1', position: 0, exerciseId: 'press', sets: 3, restSeconds: 90 }],
      overrides: [
        { slotId: 's1', blockId: null, week: null, prescription: { type: 'rep_ladder', ladder: [{ min: 8, max: 12 }] } },
        { slotId: 's1', blockId: null, week: null, progression: { minRir: 2, incrementKg: 2.5 } },
      ],
      exercises: { press: { tracking: 'weight_reps', equipment: 'dumbbell' } },
    }
    const press = (reps: number, rir: number) => set({ exerciseId: 'press', sessionId: 'last', weightKg: 20, reps, rir })

    it('java 2: krahasohet me kufirin e sipërm të javës 1 (12)', () => {
      const rows = weekWeights(input({ program: custom, week: { blockId: 'b1', week: 2 }, history: [press(12, 2), press(12, 2)] }))
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { kind: 'progression', topReps: 12, earned: true } } })
    })

    it('java 1 e bllokut 2: krahasohet me javën e fundit të bllokut 1 (12)', () => {
      const rows = weekWeights(input({ program: custom, week: { blockId: 'b2', week: 1 }, history: [press(12, 2), press(12, 3)] }))
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { kind: 'progression', topReps: 12, earned: true } } })
    })

    it('intervali ndryshon nga java e kaluar (8–12 → 6–10): rregulli nuk vlen, pesha vjen nga e1RM (V105)', () => {
      const changed: Program = {
        ...custom,
        overrides: [{ ...custom.overrides[0], prescription: { type: 'rep_ladder', ladder: [{ min: 8, max: 12 }, { min: 6, max: 10 }] } }, custom.overrides[1]],
      }
      const rows = weekWeights(input({ program: changed, week: { blockId: 'b1', week: 2 }, history: [press(12, 2), press(12, 2)] }))
      // e1RM 20 × (1 + 14/30) = 29,3 → 29,3 / (1 + 10/30) = 22,0 → 22 (hapi 2)
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { kind: 'one_rm', reps: 10 } } })
    })

    it('java e kaluar ishte e lehtë (V234): krahasohet me javën e plotë para saj', () => {
      const ladder: Program = {
        ...custom,
        blocks: [{ id: 'b1', position: 0, name: 'Blloku 1', weeks: 3 }],
        overrides: [{ ...custom.overrides[0], prescription: { type: 'rep_ladder', ladder: [{ min: 8, max: 12 }, { min: 6, max: 10 }, { min: 8, max: 12 }] } }, custom.overrides[1]],
      }
      const third = (light?: Program['light']) => weekWeights(input({ program: { ...ladder, light }, week: { blockId: 'b1', week: 3 }, history: [press(12, 2), press(12, 2)] }))[0]
      expect(third().proposal.basis?.kind).toBe('one_rm')
      expect(third([{ programId: 'custom', run: 1, blockId: 'b1', week: 2, on: '2026-11-01', days: ['d1'] }])).toMatchObject({ weightKg: 22, sets: 3, proposal: { basis: { kind: 'progression', topReps: 12, earned: true } } })
    })

    it('java e kaluar pa kufi të sipërm ("10+"): krahasohet me kufirin e poshtëm', () => {
      const open: Program = {
        ...custom,
        overrides: [...custom.overrides, { slotId: 's1', blockId: 'b1', week: 1, prescription: { type: 'rep_ladder', ladder: [{ min: 10, max: null }] } },
          { slotId: 's1', blockId: 'b1', week: 2, prescription: { type: 'rep_ladder', ladder: [{ min: 10, max: null }] } },
        ],
      }
      const rows = weekWeights(input({ program: open, week: { blockId: 'b1', week: 2 }, history: [press(10, 2)] }))
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { topReps: 10 } } })
    })

    it('rregulli i gjithë programit (Program.progression) vlen për slotin pa rregull të vetin', () => {
      const whole: Program = { ...custom, overrides: custom.overrides.filter((override) => !override.progression), progression: { minRir: 2, incrementKg: 2.5 } }
      const rows = weekWeights(input({ program: whole, week: { blockId: 'b1', week: 2 }, history: [press(12, 2), press(12, 2)] }))
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { kind: 'progression', topReps: 12, incrementKg: 2, earned: true } } })
    })

    it('lexon vetëm seancat para javës që shqyrtohet: seanca e saj nuk i shton shtesën vetes (V2-E1-18)', () => {
      const weekTwo = (reps: number) => set({ exerciseId: 'press', sessionId: 'java-2', weightKg: 22, reps, rir: 2, loggedAt: daysAgo(1) })
      const history = [press(12, 2), press(12, 2), weekTwo(12), weekTwo(12)]
      const rows = weekWeights(input({ program: custom, week: { blockId: 'b1', week: 2 }, history, weekStartedAt: daysAgo(2) }))
      expect(rows[0]).toMatchObject({ weightKg: 22, proposal: { basis: { kind: 'progression', lastKg: 20, earned: true } } })
      // Pa seancë në javën që shqyrtohet, gjithë historia vlen.
      expect(weekWeights(input({ program: custom, week: { blockId: 'b1', week: 2 }, history: [press(12, 2)], weekStartedAt: null }))[0].weightKg).toBe(22)
    })

    it('pas një back-off-i rreshti niset nga pesha e rregullit: asnjë "rritet" me "qëndron" (V267a)', () => {
      const lifted = (setNumber: number, weightKg: number, reps: number) => set({ exerciseId: 'press', sessionId: 'last', setNumber, weightKg, reps, rir: 2, loggedAt: daysAgo(7 - setNumber / 1000) })
      const [row] = weekWeights(input({ program: custom, week: { blockId: 'b1', week: 2 }, history: [lifted(1, 24, 9), lifted(2, 20, 12)] }))
      expect([row.previousKg, fromKg(row), shownKg(row)]).toEqual([20, 24, 24])
      expect(postpone([row])[0].weightKg).toBe(24)
    })

    it('java e parë e programit: pa javë të kaluar, si §7', () => {
      const rows = weekWeights(input({ program: custom, week: { blockId: 'b1', week: 1 }, history: [press(12, 2)] }))
      expect(rows[0].proposal.basis?.kind).toBe('one_rm')
    })
  })

  describe('java që shqyrtohet', () => {
    const pointer = (blockId: string, week: number, dayId: string) => ({ run: 1, blockId, week, dayId, completed: false })

    it('treguesi te dita e parë: java e tij (java e kaluar u mbyll)', () => {
      expect(weekToReview(program, pointer(FAZA_1, 2, 'dita-1'))).toEqual({ blockId: FAZA_1, week: 2 })
    })

    it('java e treguesit ka nisur: java pas saj, edhe në bllokun tjetër', () => {
      expect(weekToReview(program, pointer(FAZA_1, 2, 'dita-2'))).toEqual({ blockId: FAZA_1, week: 3 })
      expect(weekToReview(program, pointer(FAZA_1, 4, 'dita-4'))).toEqual({ blockId: 'faza-2', week: 1 })
      expect(weekToReview(program, pointer('java-0', 1, 'dita-3'))).toEqual({ blockId: FAZA_1, week: 1 })
    })

    it('pas javës së fundit, ose me programin të përfunduar: asnjë javë', () => {
      expect(weekToReview(program, pointer('faza-3', 4, 'dita-2'))).toBeNull()
      expect(weekToReview(program, { ...pointer('faza-3', 4, 'dita-1'), completed: true })).toBeNull()
    })
  })

  it('vetëm ushtrimet me peshë: pa ato me kohë dhe me peshën e trupit', () => {
    const exercises = weekWeights(input({})).map((row) => row.exerciseId)
    expect(exercises).toContain('Weighted Crunch')
    expect(exercises).not.toContain('Hanging Leg Raise')
    expect(exercises).not.toContain('Side Plank')
  })
})

describe('pendingWeights', () => {
  const row = (weightKg: number | null, decision: WeekWeightRow['decision'] = null) => ({ proposal: { weightKg, basis: null }, decision }) as WeekWeightRow

  const decided = { slotId: 's', exerciseId: 'e', weightKg: 60, status: 'accepted' as const }

  it('rreshtat pa vendim me propozim; pa propozim, pranuar, ndryshuar ose për më vonë nuk numërohen', () => {
    expect(pendingWeights([row(62.5), row(60), row(null), row(60, decided), row(62.5, { ...decided, status: 'changed' }), row(62.5, { ...decided, status: 'postponed' })])).toBe(2)
    expect(pendingWeights([])).toBe(0)
  })

  it('një propozim që ndryshoi pas pranimit pret përsëri: rreshti shkon nga pesha e pranuar te ajo që ruan "Prano peshat" (V196e)', () => {
    const again = { ...row(62.5, decided), previousKg: 57.5, weightKg: 60 } as WeekWeightRow
    expect(pendingWeights([again])).toBe(1)
    expect(weekAccepted([again])).toBe(false)
    expect([fromKg(again), shownKg(again)]).toEqual([60, 62.5])
    expect(acceptAll([again])).toEqual([expect.objectContaining({ weightKg: 62.5 })])
    // "Më vonë" lë mënjanë vetëm propozimin e ri: pesha e pranuar mbetet, dhe java nuk pyetet përsëri për të.
    const later = postpone([{ ...again, sameRange: true }])
    expect(later).toEqual([expect.objectContaining({ weightKg: 60, status: 'postponed' })])
    expect(pendingWeights([{ ...again, decision: later[0] }])).toBe(0)
    expect(postpone([{ ...again, sameRange: true, decision: later[0] }])).toEqual([])
    // Pa propozim të ri vlen vendimi, edhe kur e ndryshoi vetë.
    const same = { ...row(60, decided), previousKg: 57.5, weightKg: 60 } as WeekWeightRow
    expect([weekAccepted([same]), fromKg(same), shownKg(same)]).toEqual([true, 57.5, 60])
    expect(postpone([{ ...same, sameRange: true }])).toEqual([])
    const own = { ...row(62.5, { ...decided, status: 'changed' }), previousKg: 57.5, weightKg: 60 } as WeekWeightRow
    expect([weekAccepted([own]), fromKg(own), shownKg(own)]).toEqual([true, 57.5, 60])
  })

  it('"Më vonë" e heq rreshtin edhe për një slot pa peshë të kaluar: mbetet propozimi', () => {
    const fresh = { slotId: 's', exerciseId: 'e', previousKg: null, proposal: { weightKg: 40, basis: null }, decision: null } as WeekWeightRow
    const decisions = postpone([fresh])
    expect(decisions).toEqual([{ slotId: 's', exerciseId: 'e', weightKg: 40, status: 'postponed' }])
    expect(pendingWeights([{ ...fresh, decision: decisions[0] }])).toBe(0)
    expect(postpone([{ ...fresh, proposal: { weightKg: null, basis: null } }])).toEqual([])
  })
})

describe('pesha nga faza në fazë (V168)', () => {
  const FAZA_2 = 'faza-2'
  const bench = (values: Partial<HistorySet> = {}) =>
    [12, 12, 13].map((reps, index) => set({ reps, setNumber: index + 1, loggedAt: daysAgo(28), ...values }))
  const phase2 = (history: HistorySet[], values: Partial<WeekWeightsInput> = {}) =>
    rowOf(weekWeights(input({ week: { blockId: FAZA_2, week: 1 }, history, ...values })), 'Bench Press')!

  it('Faza 2 · Java 1 niset nga Faza 1 · Java 1, jo nga 3–5 e javës së kaluar', () => {
    const heavy = set({ sessionId: 'f1-j4', week: 4, weightKg: 80, reps: 4, loggedAt: daysAgo(7) })
    const row = phase2([...bench(), heavy])
    expect(row.proposal).toMatchObject({ basis: { kind: 'phase', blockName: 'Faza 1', week: 1, lastKg: 60 } })
    expect(row.weightKg).toBeGreaterThanOrEqual(62.5)
    expect(fromKg(row)).toBe(60)
    expect(row.previousKg).toBe(80)
    // "Më vonë": intervali ndryshoi (3–5 → 12–15), ndaj mbetet propozimi.
    expect(row.sameRange).toBe(false)
    expect(postpone([row])[0].weightKg).toBe(row.weightKg)
  })

  it('bllok 85 ditë i vjetër, xhiro e mëvonshme ose ushtrim tjetër: s’ka bazë faze', () => {
    expect(phase2(bench({ loggedAt: daysAgo(85) })).proposal.basis?.kind).not.toBe('phase')
    expect(phase2(bench({ loggedAt: daysAgo(83) })).proposal.basis?.kind).toBe('phase')
    expect(phase2(bench({ run: 2 })).proposal.basis?.kind).not.toBe('phase')
    // Java 0 ka RIR dhe jo shkallë; java tjetër e të njëjtit bllok nuk vlen.
    expect(phase2(bench({ blockPosition: 0, blockName: 'Java 0', blockWeeks: 1 })).proposal.basis?.kind).not.toBe('phase')
    expect(phase2(bench({ week: 2 })).proposal.basis?.kind).not.toBe('phase')
  })

  it('një program tjetër me bllok në të njëjtin pozicion nuk është "faza e kaluar"', () => {
    const mine = bench({ blockId: FAZA_1 })
    const other = [5, 5, 5].map((reps, index) => set({ blockId: 'forca', blockName: 'Forca', sessionId: 'tjeter', setNumber: index + 1, weightKg: 85, reps, loggedAt: daysAgo(10) }))
    expect(phase2([...mine, ...other]).proposal.basis).toMatchObject({ kind: 'phase', blockName: 'Faza 1', lastKg: 60 })
    expect(phase2(other).proposal.basis?.kind).not.toBe('phase')
  })

  it('blloku më i afërti me sete fiton, me seancën e tij të fundit; vendimi i përdoruesit fiton mbi të', () => {
    const older = bench({ weightKg: 50 })
    const later = bench({ blockPosition: 2, blockName: 'Faza 2', weightKg: 70, sessionId: 'f2-j1', loggedAt: daysAgo(14) })
    const row = rowOf(weekWeights(input({ week: { blockId: 'faza-3', week: 1 }, history: [...older, ...later] })), 'Bench Press')!
    expect(row.proposal.basis).toMatchObject({ kind: 'phase', blockName: 'Faza 2', lastKg: 70 })
    const skipped = rowOf(weekWeights(input({ week: { blockId: 'faza-3', week: 1 }, history: older })), 'Bench Press')!
    expect(skipped.proposal.basis).toMatchObject({ kind: 'phase', blockName: 'Faza 1', lastKg: 50 })
    const decided = phase2(bench(), { decisions: [{ slotId: 'dita-1-slot-1', exerciseId: 'Bench Press', weightKg: 55, status: 'changed' }] })
    expect(decided.weightKg).toBe(55)
  })

  it('"Më vonë" me të njëjtin interval mban peshën e javës së kaluar', () => {
    const row = rowOf(weekWeights(input({ week: { blockId: FAZA_1, week: 1 }, history: bench({ blockPosition: 0, blockName: 'Java 0', blockWeeks: 1, weightKg: 40 }) })), 'Bench Press')!
    expect(row.sameRange).toBe(true)
    expect(postpone([row])[0].weightKg).toBe(40)
  })

  it('Shortcut to Size i plotë: çdo javë e Fazës 2 propozon jo më pak se ajo e Fazës 1', () => {
    const history: HistorySet[] = []
    const used = new Map<string, number>()
    let day = 56
    for (let week = 1; week <= 4; week++) {
      for (const dayPlan of program.days) {
        day -= 1
        const plan = planSession(program, { run: 1, blockId: FAZA_1, week, dayId: dayPlan.id, completed: false })
        for (const slot of plan.slots) {
          if (slot.target.kind !== 'reps' || program.exercises[slot.exerciseId].tracking !== 'weight_reps') continue
          const weightKg = 40 + (week - 1) * 5
          used.set(`${slot.slotId}|${slot.exerciseId}|${week}`, weightKg)
          for (let index = 0; index < slot.sets; index++) {
            history.push(set({ exerciseId: slot.exerciseId, sessionId: `${dayPlan.id}-${week}`, week, weightKg, reps: slot.target.max ?? slot.target.min, setNumber: index + 1, loggedAt: daysAgo(day) }))
          }
        }
      }
    }
    let checked = 0
    for (let week = 1; week <= 4; week++) {
      for (const row of weekWeights(input({ week: { blockId: FAZA_2, week }, history }))) {
        const before = used.get(`${row.slotId}|${row.exerciseId}|${week}`)
        if (before === undefined) continue
        checked += 1
        expect(row.proposal.basis?.kind, `${row.exerciseId} java ${week}`).toBe('phase')
        expect(row.weightKg!, `${row.exerciseId} java ${week}`).toBeGreaterThanOrEqual(before)
      }
    }
    expect(checked).toBeGreaterThan(60)
  })
})

describe('xhiroja e dytë dhe "Më vonë" (V196)', () => {
  const at = (block: number, week: number, weightKg: number, reps: number[], days: number, run = 1) =>
    reps.map((value, index) =>
      set({
        run,
        blockId: ['java-0', 'faza-1', 'faza-2', 'faza-3'][block],
        blockPosition: block,
        blockName: block === 0 ? 'Java 0' : `Faza ${block}`,
        blockWeeks: block === 0 ? 1 : 4,
        week,
        sessionId: `x${run}-b${block}-j${week}`,
        setNumber: index + 1,
        weightKg,
        reps: value,
        loggedAt: daysAgo(days),
      }),
    )
  const firstRun = [
    ...at(0, 1, 45, [15, 15], 91),
    ...at(1, 1, 47.5, [14, 14, 13], 82),
    ...at(2, 1, 50, [14, 14, 13], 54),
    ...at(3, 1, 52.5, [14, 16, 15, 13], 27),
    ...at(3, 4, 72.5, [4, 4, 3], 5),
  ]
  const second = (history: HistorySet[], values: Partial<WeekWeightsInput> = {}) =>
    rowOf(weekWeights(input({ run: 2, week: { blockId: FAZA_1, week: 1 }, history, ...values })), 'Bench Press')!

  it('Faza 1 e xhiros së dytë niset nga e njëjta javë e fazës së fundit, me shtesën (V185)', () => {
    const row = second(firstRun)
    expect(row.proposal.basis).toMatchObject({ kind: 'phase', blockName: 'Faza 3', week: 1, lastKg: 52.5, held: false })
    expect(row.weightKg).toBeGreaterThanOrEqual(55)
    expect(fromKg(row)).toBe(52.5)
  })

  it('Faza 2 e xhiros së dytë merr Fazën 1 të po asaj xhiroje', () => {
    const history = [...firstRun, ...at(1, 1, 55, [13, 13, 12], 1, 2)]
    expect(second(history, { week: { blockId: 'faza-2', week: 1 } }).proposal.basis).toMatchObject({ kind: 'phase', blockName: 'Faza 1', lastKg: 55 })
  })

  it('xhiroja e kaluar më e vjetër se 84 ditë nuk vlen', () => {
    const old = firstRun.map((entry) => ({ ...entry, loggedAt: daysAgo(100) }))
    expect(second(old).proposal.basis?.kind).not.toBe('phase')
  })

  it('pas një programi tjetër xhiroja e kaluar nuk e ul peshën që sapo u mbajt', () => {
    const other = [13, 13, 12].map((value, index) =>
      set({ blockId: 'forca', blockName: 'Forca', blockPosition: 0, sessionId: 'tjeter', setNumber: index + 1, weightKg: 70, reps: value, loggedAt: daysAgo(3) }),
    )
    const row = second([...firstRun, ...other])
    expect(row.proposal.basis).toEqual({ kind: 'held', weightKg: 70, min: 12 })
    expect(row.weightKg).toBe(70)
  })

  it('një peshë më e rëndë e mbajtur te Java 0 e xhiros së dytë fiton mbi fazën e xhiros së kaluar', () => {
    const calibration = (weightKg: number) => at(0, 1, weightKg, [13, 13, 13], 2, 2).map((entry) => ({ ...entry, rir: 2 }))
    expect(second([...firstRun, ...calibration(62.5)])).toMatchObject({ weightKg: 62.5, proposal: { basis: { kind: 'held' } } })
    expect(second([...firstRun, ...calibration(50)]).proposal.basis).toMatchObject({ kind: 'phase', lastKg: 52.5 })
  })

  it('"Mbetet 60 kg" niset nga 60, edhe kur seti i fundit ishte më i lehtë', () => {
    const sets = [60, 60, 50].map((weightKg, index) =>
      set({ blockId: 'java-0', blockPosition: 0, blockName: 'Java 0', blockWeeks: 1, setNumber: index + 1, weightKg, reps: 12, rir: 2, loggedAt: new Date(NOW.getTime() - 86_400_000 + index * 60_000).toISOString() }),
    )
    const row = second(sets, { run: 1 })
    expect(row).toMatchObject({ previousKg: 50, weightKg: 60, proposal: { basis: { kind: 'held', weightKg: 60 } } })
    expect(fromKg(row)).toBe(60)
  })

  it('"Më vonë" nuk i jep ditës së lehtë peshën e ditës së rëndë të së njëjtës javë', () => {
    // Bench Press dy herë në javë: dita 1 me 10–12, dita 2 me 3–5.
    const ladder = (min: number, max: number) => ({ type: 'rep_ladder' as const, ladder: [{ min, max }] })
    const bench = program.slots.find((slot) => slot.exerciseId === 'Bench Press')!
    const [light, heavy] = [...program.days].sort((a, b) => a.position - b.position)
    const twice: Program = {
      ...program,
      slots: [
        { ...bench, id: 'lehte', dayId: light.id, position: 1 },
        { ...bench, id: 'rende', dayId: heavy.id, position: 1 },
      ],
      overrides: [
        { slotId: 'lehte', blockId: null, week: null, exerciseId: null, sets: null, restSeconds: null, prescription: ladder(10, 12), technique: null },
        { slotId: 'rende', blockId: null, week: null, exerciseId: null, sets: null, restSeconds: null, prescription: ladder(3, 5), technique: null },
      ],
    }
    const history = [...at(1, 1, 72.5, [12, 11, 10], 6).map((entry) => ({ ...entry, sessionId: 'lehte' })), ...at(1, 1, 95, [5, 4, 4], 3)]
    const rows = weekWeights(input({ program: twice, week: { blockId: FAZA_1, week: 2 }, history }))
    const row = (slotId: string) => rows.find((entry) => entry.slotId === slotId)!
    expect(row('lehte')).toMatchObject({ previousKg: 95, sameRange: false })
    expect(row('rende')).toMatchObject({ previousKg: 95, sameRange: true })
    expect(postpone([row('lehte')])[0].weightKg).toBe(row('lehte').proposal.weightKg)
    expect(row('lehte').proposal.weightKg!).toBeLessThan(85)
  })

  it('"Më vonë" pas rinisjes nuk u jep 12–15 peshën e 3–5', () => {
    const row = second(firstRun)
    expect(row.previousKg).toBe(72.5)
    expect(row.sameRange).toBe(false)
    expect(postpone([row])[0].weightKg).toBe(row.proposal.weightKg)
  })

  it('"Më vonë" te java e parë e një programi të ri: vlejnë përsëritjet e bëra, kur plani i tyre nuk njihet', () => {
    const other = (reps: number[], weightKg: number) =>
      reps.map((value, index) => set({ blockId: 'forca', blockName: 'Forca', blockPosition: 0, sessionId: 'tjeter', setNumber: index + 1, weightKg, reps: value, loggedAt: daysAgo(4) }))
    const heavy = second(other([5, 5, 4], 70), { run: 1 })
    expect(heavy.sameRange).toBe(false)
    expect(postpone([heavy])[0].weightKg).toBe(heavy.proposal.weightKg)
    const same = second(other([13, 12, 12], 50), { run: 1 })
    expect(same.sameRange).toBe(true)
    expect(postpone([same])[0].weightKg).toBe(50)
  })

  it('Java 1 pas Javës 0 me RIR 2: asnjë peshë nuk ulet', () => {
    const history: HistorySet[] = []
    for (const day of program.days) {
      const plan = planSession(program, { run: 1, blockId: 'java-0', week: 1, dayId: day.id, completed: false })
      for (const slot of plan.slots) {
        if (slot.target.kind !== 'reps' || program.exercises[slot.exerciseId].tracking !== 'weight_reps') continue
        for (let index = 0; index < slot.sets; index++) {
          history.push(set({ exerciseId: slot.exerciseId, blockId: 'java-0', blockPosition: 0, blockName: 'Java 0', blockWeeks: 1, sessionId: day.id, setNumber: index + 1, weightKg: 20, reps: slot.target.min, rir: slot.target.rir?.min ?? 2, loggedAt: daysAgo(3) }))
        }
      }
    }
    const rows = weekWeights(input({ week: { blockId: FAZA_1, week: 1 }, history })).filter((row) => row.previousKg !== null)
    expect(rows.length).toBeGreaterThan(15)
    for (const row of rows) expect(row.weightKg!, row.exerciseId).toBeGreaterThanOrEqual(20)
  })
})
