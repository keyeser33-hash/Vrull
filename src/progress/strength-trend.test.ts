import type { HistorySet } from '@/program/loads'
import { countedSessions, exposures, goalOutlook, pairedChange, type SetRange, stall, strengthRate } from './strength-trend'

// Ritmi i forcës me të njëjtin interval (V187) dhe ngecja (V188).

const day = (start: string, days: number) => new Date(Date.parse(`${start}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const START = '2026-09-07'
const LADDER: SetRange[] = [
  { key: '12-15', min: 12 },
  { key: '9-11', min: 9 },
  { key: '6-8', min: 6 },
  { key: '3-5', min: 3 },
]

interface Session {
  date: string
  kg: number
  reps: number
  range: SetRange | null
  more?: Partial<HistorySet>
}

function build(sessions: Session[], options: { skip?: string[]; light?: string[] } = {}) {
  const sets = sessions.map(
    (session, index): HistorySet => ({
      id: `set-${index}`,
      exerciseId: 'bench',
      sessionId: `s-${index}`,
      run: 1,
      blockPosition: 0,
      blockName: 'Faza 1',
      blockWeeks: 4,
      week: 1,
      setNumber: 1,
      weightKg: session.kg,
      reps: session.reps,
      rir: null,
      isWarmup: false,
      loggedAt: `${session.date}T18:00:00.000Z`,
      ...session.more,
    }),
  )
  const ranges = new Map(sessions.map((session, index) => [`set-${index}`, session.range]))
  return exposures({
    sets,
    exerciseId: 'bench',
    rangeOf: (set) => ranges.get(set.id) ?? null,
    sessions: new Map(sessions.flatMap((session, index) => (options.skip?.includes(`s-${index}`) ? [] : [[`s-${index}`, session.date] as const]))),
    light: (set) => options.light?.includes(set.sessionId) ?? false,
  })
}

/** Shkalla e Shortcut to Size: një herë në javë, me peshat e dhëna për çdo interval dhe fazë. */
const ladder = (phases: [number, number][][]) =>
  phases.flatMap((weeks, phase) => weeks.map(([kg, reps], week): Session => ({ date: day(START, (phase * 4 + week) * 7), kg, reps, range: LADDER[week] })))

const SAME: [number, number][] = [
  [60, 14],
  [70, 10],
  [77.5, 7],
  [85, 4],
]
const BETTER: [number, number][] = [
  [62.5, 14],
  [72.5, 10],
  [80, 7],
  [87.5, 4],
]

describe('strengthRate', () => {
  it('një fazë e vetme nuk ka me çfarë të krahasohet, sado që intervalet ndryshojnë', () => {
    expect(strengthRate(build(ladder([SAME])), day(START, 21))).toBeNull()
  })

  it('e njëjta forcë në dy faza jep ritëm zero, jo një rënie nga 12–15 te 3–5', () => {
    const rate = strengthRate(build(ladder([SAME, SAME])), day(START, 49))!
    expect(rate.kgPerWeek).toBeCloseTo(0, 6)
    expect(rate.levelKg).toBeCloseTo(96.33, 1)
  })

  it('një shkallë më e rëndë në fazën e dytë jep rritjen mes të njëjtave intervale', () => {
    const rate = strengthRate(build(ladder([SAME, BETTER])), day(START, 49))!
    // Rreth 3–4% në 4 javë mbi 99 kg.
    expect(rate.kgPerWeek).toBeGreaterThan(0.7)
    expect(rate.kgPerWeek).toBeLessThan(1.05)
  })

  it('një javë e dobët nuk e kthen ritmin: mediana, jo mesatarja', () => {
    const weak: [number, number][] = [BETTER[0], BETTER[1], [60, 6], BETTER[3]]
    expect(strengthRate(build(ladder([SAME, weak])), day(START, 49))!.kgPerWeek).toBeGreaterThan(0.5)
  })

  it('pa asnjë herë në 28 ditët e fundit nuk ka nivel nga ku të nisë', () => {
    expect(strengthRate(build(ladder([SAME, BETTER])), day(START, 49 + 40))).toBeNull()
  })

  it('seancat që nuk numërohen dhe setet e lehta nuk hyjnë', () => {
    const list = build(ladder([SAME, BETTER]), { skip: ['s-0'], light: ['s-5'] })
    expect(list.map((entry) => entry.sessionId)).toEqual(['s-1', 's-2', 's-3', 's-4', 's-6', 's-7'])
  })
})

describe('stall', () => {
  it('të njëjtat pesha dhe përsëritje në fazën e dytë: ngec te java e tretë', () => {
    const sessions = ladder([SAME, SAME])
    expect(stall(build(sessions.slice(0, 6)), day(START, 35))).toBeNull()
    expect(stall(build(sessions.slice(0, 7)), day(START, 42))).toEqual({ since: day(START, 28), sessions: 3 })
  })

  it('kalimi nga 12–15 te 3–5 brenda fazës së parë nuk është ngecje', () => {
    expect(stall(build(ladder([SAME])), day(START, 21))).toBeNull()
  })

  it('më shumë peshë brenda intervalit është përparim, edhe kur 1RM-ja e vlerësuar bie', () => {
    // 60 × 15 = 90, 62,5 × 12 = 87,5.
    const first: Session[] = [0, 7, 14].map((offset) => ({ date: day(START, offset), kg: 60, reps: 15, range: LADDER[0] }))
    const second: Session[] = [28, 35, 42].map((offset) => ({ date: day(START, offset), kg: 62.5, reps: 12, range: LADDER[0] }))
    expect(stall(build([...first, ...second]), day(START, 42))).toBeNull()
  })

  it('një program me interval të pandryshuar: tri javë pa asnjë herë më të mirë', () => {
    const range: SetRange = { key: '8-10', min: 8 }
    const flat: Session[] = [0, 3, 7, 10, 14, 17, 21, 24, 28].map((offset) => ({ date: day(START, offset), kg: 70, reps: 9, range }))
    expect(stall(build(flat), day(START, 28))).toMatchObject({ sessions: 6 })
    // Një përsëritje më shumë diku në ato javë mjafton.
    const moved = flat.map((entry, index) => (index === 6 ? { ...entry, reps: 10 } : entry))
    expect(stall(build(moved), day(START, 28))).toBeNull()
    // Dy javë nuk janë ende ngecje.
    expect(stall(build(flat.slice(0, 5)), day(START, 14))).toBeNull()
  })

  it('një ushtrim i lënë prej më shumë se dy javësh nuk quhet i ngecur', () => {
    expect(stall(build(ladder([SAME, SAME]).slice(0, 7)), day(START, 42 + 15))).toBeNull()
  })

  it('kush po kthehet pas një pushimi rritet brenda dritares: as ngecje, as "forca nuk është rritur"', () => {
    const range: SetRange = { key: '8-10', min: 8 }
    // Tetë herë me 90 kg, tre javë pushim, pastaj 72 → 85 kg: ende nën më të mirën, por çdo javë më shumë.
    const before: Session[] = [0, 7, 14, 21, 28].map((offset) => ({ date: day(START, offset), kg: 90, reps: 9, range }))
    const back: Session[] = [[56, 72], [63, 76], [70, 80], [76, 85]].map(([offset, kg]) => ({ date: day(START, offset), kg, reps: 9, range }))
    const list = build([...before, ...back])
    const today = day(START, 76)
    expect(stall(list, today)).toBeNull()
    const rate = strengthRate(list, today)!
    expect(rate.kgPerWeek).toBeLessThan(0)
    expect(goalOutlook({ goalE1rmKg: 130, by: day(START, 200), rate, today })).toEqual({ kind: 'unknown' })
    // Pa u rritur pas kthimit mbetet ngecje.
    expect(stall(build([...before, ...back.map((entry) => ({ ...entry, kg: 80 }))]), today)).not.toBeNull()
    // Hapat e vegjël mjaftojnë: një përsëritje më shumë, ose 2,5 kg.
    const small: Session[] = [[56, 85, 8], [63, 90, 8], [70, 90, 9], [76, 90, 9]].map(([offset, kg, reps]) => ({ date: day(START, offset), kg, reps, range }))
    expect(stall(build([...before.map((entry) => ({ ...entry, kg: 100, reps: 10 })), ...small]), today)).toBeNull()
  })

  it('kthimi te shkalla e Shortcut to Size, ku i njëjti interval vjen një herë në katër javë', () => {
    const phase: [number, number][] = [[70, 13], [75, 10], [80, 7], [87.5, 4]]
    const back: [number, number][] = [[60, 13], [65, 10], [75, 7], [82.5, 4]]
    const sessions = [...ladder([phase, phase]), ...back.map(([kg, reps], week): Session => ({ date: day(START, (12 + week) * 7), kg, reps, range: LADDER[week] }))]
    for (const weeks of [3, 4]) {
      const today = day(START, (11 + weeks) * 7)
      const list = build(sessions.slice(0, 8 + weeks))
      expect(stall(list, today)).toBeNull()
      expect(goalOutlook({ goalE1rmKg: 130, by: day(START, 200), rate: strengthRate(list, today), today })).toEqual({ kind: 'unknown' })
    }
  })

  it('luhatja e zakonshme nuk është kthim: 8, 9, 10 përsëritje me të njëjtën peshë', () => {
    const range: SetRange = { key: '8-10', min: 8 }
    const reps = [10, 9, 10, 8, 10, 9, 10, 9, 10, 8, 9, 10]
    const list = build(reps.map((count, week): Session => ({ date: day(START, week * 7), kg: 100, reps: count, range })))
    expect(stall(list, day(START, 77))).not.toBeNull()
  })

  it('setet pa interval të njohur nuk krahasohen', () => {
    const unknown: Session[] = [0, 7, 14, 21, 28, 35].map((offset) => ({ date: day(START, offset), kg: 70, reps: 9, range: null }))
    expect(stall(build(unknown), day(START, 35))).toBeNull()
  })
})

describe('goalOutlook', () => {
  const today = '2026-12-22'
  const rate = (kgPerWeek: number, levelKg = 90) => ({ kgPerWeek, levelKg, comingBack: false })

  it('data nga ritmi, dhe a është brenda asaj që zgjodhi përdoruesi', () => {
    expect(goalOutlook({ goalE1rmKg: 95, by: '2027-03-01', rate: rate(1), today })).toEqual({ kind: 'date', date: '2027-01-26', late: false })
    expect(goalOutlook({ goalE1rmKg: 95, by: '2027-01-10', rate: rate(1), today })).toEqual({ kind: 'date', date: '2027-01-26', late: true })
  })

  it('forca mjafton tashmë, nuk po rritet, është larg, ose nuk dihet ende', () => {
    expect(goalOutlook({ goalE1rmKg: 88, by: '2027-03-01', rate: rate(0.5), today })).toEqual({ kind: 'ready' })
    expect(goalOutlook({ goalE1rmKg: 95, by: '2027-03-01', rate: rate(0), today })).toEqual({ kind: 'flat' })
    expect(goalOutlook({ goalE1rmKg: 95, by: '2027-03-01', rate: rate(-0.4), today })).toEqual({ kind: 'flat' })
    expect(goalOutlook({ goalE1rmKg: 140, by: '2027-03-01', rate: rate(0.5), today })).toEqual({ kind: 'far' })
    expect(goalOutlook({ goalE1rmKg: 95, by: '2027-03-01', rate: null, today })).toEqual({ kind: 'unknown' })
  })
})

describe('countedSessions', () => {
  const dates = (list: string[]) => list.map((date, index) => ({ id: `s-${index}`, date }))

  it('seanca e parë pas 7 ditësh pushim dhe ato më të lehta nuk numërohen', () => {
    const counted = countedSessions(dates(['2026-11-02', '2026-11-05', '2026-11-09', '2026-11-20', '2026-11-23']), new Set(['s-2']))
    expect([...counted.keys()]).toEqual(['s-0', 's-1', 's-4'])
    expect(counted.get('s-4')).toBe('2026-11-23')
  })

  it('kush stërvitet një herë në javë nuk ka pushime: numërohen të gjitha', () => {
    expect(countedSessions(dates(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']), new Set()).size).toBe(4)
  })

  it('ritmi i fundit vendos, jo e gjithë historia: tri herë në javë dikur, një herë tani', () => {
    const often = Array.from({ length: 30 }, (_, week) => [0, 2, 4].map((offset) => day('2026-01-05', week * 7 + offset))).flat()
    const weekly = Array.from({ length: 16 }, (_, week) => day('2026-01-05', 30 * 7 + 4 + week * 7))
    const counted = countedSessions(dates([...often, ...weekly]), new Set())
    // Dy javët e para të ritmit të ri lexohen ende si pushim.
    expect(weekly.filter((date) => [...counted.values()].includes(date)).length).toBeGreaterThanOrEqual(13)
    // Dhe anasjelltas: një pushim tre javësh te kush stërvitet një herë në javë është pushim.
    const paused = [...weekly, day(weekly.at(-1)!, 21)]
    expect([...countedSessions(dates(paused), new Set()).values()]).not.toContain(paused.at(-1))
    // Pushimi i parë i historisë, dhe dy stërvitje në të njëjtën ditë çdo javë.
    expect([...countedSessions(dates(['2026-11-02', '2026-11-23', '2026-11-25', '2026-11-27']), new Set()).keys()]).toEqual(['s-0', 's-2', 's-3'])
    expect(countedSessions(dates(['2026-11-02', '2026-11-02', '2026-11-09', '2026-11-09', '2026-11-16', '2026-11-16']), new Set()).size).toBe(6)
  })
})

// Numri i madh i Forcës (V218b): vetëm herë me të njëjtin interval dhe RIR, 21–42 ditë larg.
describe('pairedChange (V218b)', () => {
  const percent = (list: ReturnType<typeof build>, today: string) => {
    const pair = pairedChange(list, today)
    return pair ? Math.round((pair.to.value / pair.from.value - 1) * 100) || 0 : null
  }
  /** Dymbëdhjetë javë të shkallës, me ditën që lëviz brenda javës. */
  const twelve = (shift: (week: number) => number, grow = 0) =>
    Array.from({ length: 12 }, (_, week): Session => {
      const [kg, reps] = SAME[week % 4]
      return { date: day(START, week * 7 + shift(week)), kg: kg * (1 + grow) ** week, reps, range: LADDER[week % 4] }
    })

  it.each([
    ['pa lëvizje', () => 0],
    ['±3 ditë', (week: number) => [0, 3, -3, 1, -2, 2][week % 6]],
    ['një javë e humbur', (week: number) => (week >= 6 ? 7 : 0)],
  ])('e njëjta forcë me shkallën e Shortcut to Size jep 0% çdo ditë, %s', (_, shift) => {
    const list = build(twelve(shift))
    for (let offset = 0; offset < 95; offset++) {
      const today = day(START, offset)
      const found = percent(list.filter((entry) => entry.date <= today), today)
      if (found !== null) expect([today, found]).toEqual([today, 0])
    }
    expect(percent(list, day(START, 80))).toBe(0)
  })

  it('rritja 1% në javë jep rreth 4%', () => {
    expect(percent(build(twelve(() => 0, 0.01)), day(START, 77))).toBe(4)
  })

  it('një program me të njëjtin interval çdo javë: krahasohet hera katër javë më parë', () => {
    const list = build(Array.from({ length: 8 }, (_, week): Session => ({ date: day(START, week * 7), kg: 60 + week, reps: 10, range: LADDER[1] })))
    expect(pairedChange(list, day(START, 49))).toEqual({ from: { date: day(START, 21), value: 84 }, to: { date: day(START, 49), value: 89.3 } })
  })

  it('Java 0 (me RIR) nuk krahasohet me javën 1', () => {
    const list = build([
      { date: START, kg: 40, reps: 12, range: { key: '12-15@3-4', min: 12 } },
      { date: day(START, 28), kg: 60, reps: 12, range: LADDER[0] },
    ])
    expect(pairedChange(list, day(START, 28))).toBeNull()
  })

  it('pa interval, më afër se 21 ose më larg se 42 ditë: asgjë', () => {
    const at = (gap: number, range: SetRange | null = LADDER[1]) => pairedChange(build([{ date: START, kg: 60, reps: 10, range }, { date: day(START, gap), kg: 70, reps: 10, range }]), day(START, gap))
    expect(at(28, null)).toBeNull()
    expect(at(20)).toBeNull()
    expect(at(21)).not.toBeNull()
    expect(at(42)).not.toBeNull()
    expect(at(43)).toBeNull()
    // Hera e fundit para 28 ditësh ose më shumë nuk është "forca në 28 ditë".
    expect(pairedChange(build(twelve(() => 0)), day(START, 77 + 28))).toBeNull()
  })

  it('pas 18 ditësh pushim krahasohet hera e fundit me atë para saj, jo me një periudhë tjetër', () => {
    const list = build(twelve(() => 0))
    expect(percent(list, day(START, 77 + 18))).toBe(0)
  })

  it('program i ndërruar: intervalet e reja nuk krahasohen me të vjetrat, derisa kanë dy herë', () => {
    const old = [0, 7, 14, 21].map((offset): Session => ({ date: day(START, offset), kg: 100, reps: 5, range: LADDER[3] }))
    const next = [28, 35, 42].map((offset): Session => ({ date: day(START, offset), kg: 60, reps: 10, range: { key: '8-12@2-2', min: 8 } }))
    expect(pairedChange(build([...old, ...next]), day(START, 42))).toEqual({ from: { date: day(START, 0), value: 116.7 }, to: { date: day(START, 21), value: 116.7 } })
    expect(pairedChange(build([...old, ...next]), day(START, 56))).toBeNull()
  })

  it('dy herë në javë, ditë e rëndë dhe e lehtë: secila krahasohet me të vetën', () => {
    const list = build(
      Array.from({ length: 8 }, (_, week): Session[] => [
        { date: day(START, week * 7), kg: 90, reps: 5, range: LADDER[3] },
        { date: day(START, week * 7 + 3), kg: 60, reps: 12, range: LADDER[0] },
      ]).flat(),
    )
    for (let offset = 28; offset < 56; offset++) expect(percent(list.filter((entry) => entry.date <= day(START, offset)), day(START, offset))).toBe(0)
  })
})
