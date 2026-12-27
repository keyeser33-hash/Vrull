import { shiftDate } from '@/lib/calendar'
import type { MissedInput } from '@/program/missed-day'
import {
  completeWeek,
  foodGoal,
  type GoalSession,
  holdsStreak,
  lighterWeight,
  mondayOf,
  nextWeekBoundary,
  streakAt,
  type TrainingInput,
  trainingDays,
  trainingLedger,
  waterGoal,
  weekCardMonday,
  weekDates,
  weekRecords,
  weekWeight,
  welcomeBackDays,
} from './weekly-goals'

// Qëllimet e javës (V43, SPEC §0.3c): ditët e stërvitjes e hënë, e martë, e enjte, e premte, si te
// përdoruesi. E hëna 2 nëntor 2026 nis javën e parë; blloqet janë çelësa ("P1", "P2").

let counter = 0
const session = (date: string, block: string | null = 'P1', status: GoalSession['status'] = 'completed'): GoalSession => ({
  id: `s${++counter}`,
  date,
  at: `${date}T20:00:00.000Z`,
  status,
  block,
})

/** Seancat e mbyllura të një jave në ditët e dhëna (0 = e hëna). */
const week = (monday: string, offsets: number[], block = 'P1') => offsets.map((offset) => session(shiftDate(monday, offset), block))

function input(sessions: GoalSession[], days: Partial<MissedInput> = {}, pointerBlock: string | null = 'P1'): TrainingInput {
  return {
    days: { trainingDays: [1, 2, 4, 5], startedOn: '2026-11-02', sessionDates: sessions.map((entry) => entry.date), dayTypes: {}, ...days },
    sessions,
    pointerBlock,
  }
}

const W1 = '2026-11-02'
const W2 = '2026-11-09'
const W3 = '2026-11-16'
const W4 = '2026-11-23'

describe('java kalendarike', () => {
  it('e hëna e javës dhe shtatë datat e saj', () => {
    expect(mondayOf('2026-11-08')).toBe(W1)
    expect(mondayOf(W2)).toBe(W2)
    expect(mondayOf('2026-11-01')).toBe('2026-10-26')
    expect(weekDates(W1)).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])
  })
})

describe('stërvitja e lirë te java (V231c)', () => {
  const free = (date: string): GoalSession => ({ ...session(date, null), free: true })
  const open = { from: W1, until: null }

  it('me program aktiv nuk numërohet te "4 nga 4", por mban vargun', () => {
    const ledger = trainingLedger({ ...input([...week(W1, [0, 1, 3, 4]), ...week(W2, [0, 1]), free('2026-11-12'), free('2026-11-13')]), programme: open }, W3)
    expect(ledger.weeks[1]).toMatchObject({ target: 4, done: 2, free: 2, met: false, spare: null, block: 'P1' })
    expect(holdsStreak(ledger.weeks[1])).toBe(true)
    expect(streakAt(ledger.weeks, W3)).toBe(2)
  })

  it('dita rezervë mbetet si pa të: 3 nga 4 e përdor, edhe me një të lirë', () => {
    const ledger = trainingLedger({ ...input([...week(W1, [0, 1, 3]), free('2026-11-07')]), programme: open }, W2)
    expect(ledger.weeks[0]).toMatchObject({ done: 3, free: 1, met: true, spare: { block: 'P1' } })
  })

  it('pa program aktiv numërohet: katër të lira janë 4 nga 4, pa bllok dhe pa ditë rezervë', () => {
    const days = ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06']
    const { weeks } = trainingLedger(input(days.map(free), {}, null), W2)
    expect(weeks[0]).toMatchObject({ target: 4, done: 4, met: true, spare: null, block: null })
    expect(weeks[0].free).toBeUndefined()
    const [three] = trainingLedger(input(days.slice(0, 3).map(free), {}, null), W2).weeks
    expect(three).toMatchObject({ done: 3, met: false, spare: null })
  })

  it('java para nisjes dhe ajo pas mbarimit të programit nuk janë të tij; ajo pa seancë brenda tij po', () => {
    const programme = { from: '2026-11-10', until: '2026-11-20' }
    const sessions = [free('2026-11-03'), ...week(W2, [1, 3]), free('2026-11-24')]
    const { weeks } = trainingLedger({ ...input(sessions), programme }, '2026-11-30')
    expect(weeks.map((entry) => entry.done)).toEqual([1, 2, 0, 1, 0])
    expect(weeks.map((entry) => !entry.loose)).toEqual([false, true, true, false, false])
    const during = trainingLedger({ ...input([...week(W2, [1, 3]), free('2026-11-17')]), programme: { from: W2, until: null } }, W4)
    expect(during.weeks[2]).toMatchObject({ done: 0, free: 1, met: false })
  })

  it('java me të lira nuk e merr ditën rezervë të bllokut që vjen', () => {
    const { weeks, spareUsed } = trainingLedger(input([free('2026-11-02'), free('2026-11-03'), free('2026-11-05'), ...week(W2, [0, 1, 3])]), W3)
    expect(weeks[0]).toMatchObject({ block: null, spare: null, met: false })
    expect([...spareUsed]).toEqual([['P1', W2]])
  })

  it('e shtuara pas mbarimit (importi) e bën ditën, por jo javën dhe as vargun', () => {
    const imported = [0, 1, 3, 4].map((offset): GoalSession => ({ ...free(shiftDate(W1, offset)), addedAfter: true }))
    const old: GoalSession = { ...free('2024-03-04'), addedAfter: true }
    const goals = input([old, ...imported], {}, null)
    const { weeks } = trainingLedger(goals, W2)
    expect(weeks.map((entry) => [entry.monday, entry.done, entry.met])).toEqual([[W1, 0, false], [W2, 0, false]])
    expect(trainingDays(goals, weeks[0], { foodToday: W2, programmeOpen: false })[0]).toMatchObject({ state: 'done', sessionId: imported[0].id })
  })

  it('dita me një të lirë është e bërë edhe kur java është e programit', () => {
    const goals = { ...input([session('2026-11-02'), free('2026-11-03')]), programme: open }
    const { weeks } = trainingLedger(goals, '2026-11-04')
    expect(trainingDays(goals, weeks[0], { foodToday: '2026-11-04', programmeOpen: true }).slice(0, 2).map((day) => day.state)).toEqual(['done', 'done'])
  })
})

describe('qëllimi i stërvitjes dhe dita rezervë', () => {
  it('java e plotë: 4 nga 4, pa ditën rezervë', () => {
    const { weeks } = trainingLedger(input(week(W1, [0, 1, 3, 4])), W2)
    expect(weeks[0]).toMatchObject({ monday: W1, target: 4, done: 4, closed: true, met: true, spare: null, block: 'P1' })
    expect(weeks[0].trainingDates).toEqual(['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06'])
  })

  it('3 nga 4 me ditën rezervë të lirë: qëllimi arrihet, dita rezervë mbulon të premten', () => {
    const ledger = trainingLedger(input(week(W1, [0, 1, 3])), W2)
    expect(ledger.weeks[0]).toMatchObject({ target: 4, done: 3, met: true, spare: { block: 'P1', date: '2026-11-06' } })
    expect([...ledger.spareUsed]).toEqual([['P1', W1]])
  })

  it('3 nga 4 kur blloku e ka përdorur ditën rezervë: qëllimi nuk arrihet', () => {
    const { weeks } = trainingLedger(input([...week(W1, [0, 1, 3]), ...week(W2, [0, 3, 4])]), W3)
    expect(weeks[0]).toMatchObject({ met: true, spare: { block: 'P1' } })
    expect(weeks[1]).toMatchObject({ done: 3, met: false, spare: null })
  })

  it('2 nga 4: dita rezervë nuk mbulon dy stërvitje dhe mbetet e lirë për më vonë', () => {
    const ledger = trainingLedger(input([...week(W1, [0, 1]), ...week(W2, [0, 1, 3])]), W3)
    expect(ledger.weeks[0]).toMatchObject({ done: 2, met: false, spare: null })
    expect(ledger.weeks[1]).toMatchObject({ done: 3, met: true, spare: { block: 'P1', date: '2026-11-13' } })
  })

  it('një për bllok: blloku i ri ka të vetën, por jo dy herë', () => {
    const sessions = [...week(W1, [0, 1, 3], 'P1'), ...week(W2, [0, 1, 3], 'P2'), ...week(W3, [0, 1, 3], 'P2')]
    const { weeks } = trainingLedger(input(sessions, {}, 'P2'), W4)
    expect(weeks.map((entry) => [entry.block, entry.met, entry.spare?.block ?? null])).toEqual([
      ['P1', true, 'P1'],
      ['P2', true, 'P2'],
      ['P2', false, null],
      // Java e tanishme, ende pa seancë: blloku i treguesit.
      ['P2', false, null],
    ])
  })

  it('blloku i javës është ai i seancës së fundit të saj', () => {
    // Faza 1 mbaron të martën, Faza 2 nis të enjten: java i përket Fazës 2, që ka ende ditën e vet.
    const sessions = [...week(W1, [0, 1, 3], 'P1'), session('2026-11-09', 'P1'), session('2026-11-10', 'P1'), session('2026-11-12', 'P2')]
    const { weeks } = trainingLedger(input(sessions), W3)
    expect(weeks[1]).toMatchObject({ block: 'P2', done: 3, met: true, spare: { block: 'P2' } })
  })

  it('java pa seancë merr bllokun e seancës pas saj; pa të, atë të treguesit', () => {
    // Java 2 ka vetëm të martën ditë stërvitjeje (të tjerat pushim me dorë) dhe asnjë seancë.
    const rest = { '2026-11-09': 'rest', '2026-11-12': 'rest', '2026-11-13': 'rest' } as const
    const later = trainingLedger(input([...week(W1, [0, 1, 3, 4]), ...week(W3, [0, 1, 3, 4], 'P2')], { dayTypes: rest }), W4)
    expect(later.weeks[1]).toMatchObject({ target: 1, done: 0, block: 'P2' })
    const none = trainingLedger(input(week(W1, [0, 1, 3, 4]), { dayTypes: rest }, 'P3'), W3)
    expect(none.weeks[1]).toMatchObject({ block: 'P3' })
  })

  it('dita rezervë nuk mbulon një javë pa asnjë seancë: objektivi 1 me 0 të bëra nuk arrihet dhe ndërpret vargun', () => {
    // Rishikimi i 0.23: fillimi të premten 6 nëntor, java e parë ka vetëm të premten dhe asnjë seancë.
    const ledger = trainingLedger(input([], { startedOn: '2026-11-06' }, '1:block-0'), '2026-11-10')
    expect(ledger.weeks[0]).toMatchObject({ target: 1, done: 0, closed: true, met: false, spare: null })
    expect(ledger.spareUsed.size).toBe(0)
    expect(streakAt(ledger.weeks, W2)).toBe(0)
    // Me dy javë rresht pa seancë (pushimi me dorë lë një ditë), dita rezervë mbetet e lirë për bllokun.
    const rest = { '2026-11-09': 'rest', '2026-11-12': 'rest', '2026-11-13': 'rest' } as const
    const later = trainingLedger(input([...week(W1, [0, 1, 3, 4]), ...week(W3, [0, 1, 3], 'P1')], { dayTypes: rest }), W4)
    expect(later.weeks[1]).toMatchObject({ target: 1, done: 0, met: false, spare: null })
    expect(later.weeks[2]).toMatchObject({ done: 3, met: true, spare: { block: 'P1', date: '2026-11-20' } })
  })

  it('java e tanishme mbetet e hapur: pa ditë rezervë para se të mbyllet', () => {
    const sessions = [...week(W1, [0, 1, 3, 4]), ...week(W2, [0, 1, 3])]
    const open = trainingLedger(input(sessions), '2026-11-14')
    expect(open.weeks.at(-1)).toMatchObject({ monday: W2, closed: false, done: 3, met: false, spare: null })
    expect(open.spareUsed.size).toBe(0)
    // E hëna pas saj java mbyllet dhe dita rezervë e mbulon.
    expect(trainingLedger(input(sessions), W3).weeks[1]).toMatchObject({ closed: true, met: true, spare: { date: '2026-11-13' } })
  })

  it('ditët me dorë: dita e humbur e bërë stërvitje të nesërmen nuk e rrit objektivin; pushimi me dorë e ul', () => {
    // E marta e humbur, e mërkura "Po, sot": pesë ditë stërvitjeje, por objektivi mbetet 4 nga 4.
    const moved = [session('2026-11-02'), session('2026-11-04'), session('2026-11-05'), session('2026-11-06')]
    const ledger = trainingLedger(input(moved, { dayTypes: { '2026-11-04': 'training' } }), W2)
    expect(ledger.weeks[0]).toMatchObject({ target: 4, done: 4, met: true, spare: null })
    expect(ledger.weeks[0].trainingDates).toContain('2026-11-04')
    const resting = trainingLedger(input(week(W1, [0, 1, 3]), { dayTypes: { '2026-11-06': 'rest' } }), W2)
    expect(resting.weeks[0]).toMatchObject({ target: 3, done: 3, met: true, spare: null })
  })

  it('java e parë numëron ditët nga fillimi; seancat e kapërcyera nuk numërohen', () => {
    const sessions = [session('2026-11-05'), session('2026-11-06', 'P1', 'skipped')]
    const { weeks } = trainingLedger(input(sessions, { startedOn: '2026-11-05' }), W2)
    expect(weeks[0]).toMatchObject({ target: 2, done: 1, met: true, spare: { date: '2026-11-06' } })
  })

  it('vargu: javët e mbyllura rresht, plus e tanishmja kur arrin qëllimin para të dielës', () => {
    const history = [...week(W1, [0, 1, 3, 4]), ...week(W2, [0, 1, 3]), ...week(W3, [0, 1, 3, 4]), ...week(W4, [0, 1])]
    const wednesday = trainingLedger(input(history), '2026-11-25')
    expect(streakAt(wednesday.weeks, W4)).toBe(3)
    const friday = trainingLedger(input([...history, ...week(W4, [3, 4])]), '2026-11-27')
    expect(streakAt(friday.weeks, W4)).toBe(4)
    // Vargu i një jave të kaluar: deri te ajo javë.
    expect(streakAt(friday.weeks, W2)).toBe(2)
  })

  it('vargu ndërpritet nga një javë pa qëllimin; një javë pa ditë stërvitjeje nuk e ndërpret', () => {
    const broken = trainingLedger(input([...week(W1, [0, 1, 3, 4]), ...week(W2, [0, 1]), ...week(W3, [0, 1, 3, 4])]), '2026-11-24')
    expect(streakAt(broken.weeks, W4)).toBe(1)
    const holiday = { '2026-11-09': 'rest', '2026-11-10': 'rest', '2026-11-12': 'rest', '2026-11-13': 'rest' } as const
    const kept = trainingLedger(input([...week(W1, [0, 1, 3, 4]), ...week(W3, [0, 1, 3, 4])], { dayTypes: holiday }), '2026-11-24')
    expect(kept.weeks[1]).toMatchObject({ target: 0, met: null })
    expect(streakAt(kept.weeks, W4)).toBe(2)
  })

  it('pa seanca dhe pa fillim: vetëm java e tanishme', () => {
    const { weeks } = trainingLedger(input([], { startedOn: null }, null), '2026-11-11')
    expect(weeks).toHaveLength(1)
    expect(weeks[0]).toMatchObject({ monday: W2, target: 4, done: 0, block: null, met: false })
    expect(streakAt(weeks, W2)).toBe(0)
  })
})

describe('dita e hapave të parë (V143)', () => {
  // Hapat e para të hënën 9 nëntor: startedOn = e marta 10 nëntor. Java ka 4 ditë stërvitjeje (e hënë, e martë, e enjte, e premte).
  const started = { startedOn: '2026-11-10' }

  it('kur atë ditë mbyllet një stërvitje, hyn te java: objektivi dhe të bërat e numërojnë të dyja', () => {
    const sessions = [session('2026-11-09'), session('2026-11-10'), session('2026-11-12'), session('2026-11-13')]
    const week = trainingLedger(input(sessions, started), '2026-11-14').weeks.at(-1)!
    expect(week).toMatchObject({ target: 4, done: 4 })
    expect(week.trainingDates).toContain('2026-11-09')
  })

  it('pa stërvitje atë ditë mbetet jashtë si më parë', () => {
    const sessions = [session('2026-11-10'), session('2026-11-12')]
    const week = trainingLedger(input(sessions, started), '2026-11-14').weeks.at(-1)!
    expect(week).toMatchObject({ target: 3, done: 2 })
    expect(week.trainingDates).not.toContain('2026-11-09')
  })

  it('një seancë e kapërcyer atë ditë nuk e fut te java', () => {
    const week = trainingLedger(input([session('2026-11-09', 'P1', 'skipped')], started), '2026-11-14').weeks.at(-1)!
    expect(week).toMatchObject({ target: 3, done: 0 })
  })
})

describe('ditët e stërvitjes së javës', () => {
  it('java e mbyllur me ditën rezervë: e bërë, pushim, rezervë', () => {
    const data = input(week(W1, [0, 1, 3]))
    const [first] = trainingLedger(data, W2).weeks
    expect(trainingDays(data, first, { foodToday: W2, programmeOpen: true }).map((day) => [day.date, day.training, day.state])).toEqual([
      ['2026-11-02', true, 'done'],
      ['2026-11-03', true, 'done'],
      ['2026-11-04', false, 'rest'],
      ['2026-11-05', true, 'done'],
      ['2026-11-06', true, 'spare'],
      ['2026-11-07', false, 'rest'],
      ['2026-11-08', false, 'rest'],
    ])
  })

  it('java e tanishme: e humbur sipas ditës së ushqimit, e kapërcyer, e planifikuar', () => {
    const sessions = [session('2026-11-09', 'P1', 'skipped'), session('2026-11-12')]
    const data = input(sessions)
    const current = trainingLedger(data, '2026-11-14').weeks.at(-1)!
    const states = (foodToday: string, programmeOpen = true) => trainingDays(data, current, { foodToday, programmeOpen }).map((day) => day.state)
    expect(states('2026-11-14')).toEqual(['skipped', 'missed', 'rest', 'done', 'missed', 'rest', 'rest'])
    // E shtuna 01:00: dita e ushqimit është ende e premtja, që nuk ka mbaruar.
    expect(states('2026-11-13')).toEqual(['skipped', 'missed', 'rest', 'done', 'planned', 'rest', 'rest'])
    // Pa program me stërvitje nuk ka ditë të humbura.
    expect(states('2026-11-14', false)).toEqual(['skipped', 'rest', 'rest', 'done', 'rest', 'rest', 'rest'])
    expect(trainingDays(data, current, { foodToday: '2026-11-14', programmeOpen: true })[3].sessionId).toBe(sessions[1].id)
  })
})

describe('ushqimi dhe uji: 5 ditë nga 7', () => {
  const days = (amounts: number[], target: number | null = 3000) => weekDates(W2).map((date, index) => ({ date, amount: amounts[index] ?? 0, target }))

  it('ushqimi: dita numërohet nga 60% e objektivit të saj; sot pjesërisht, nesër pret', () => {
    const goal = foodGoal(days([1800, 1799, 3200, 0, 1620, 0, 0]), '2026-11-13')!
    expect(goal).toMatchObject({ goal: 5, counted: 2, met: false })
    expect(goal.days.map((day) => [day.state, day.percent])).toEqual([
      ['counted', 60],
      ['missed', 59],
      ['counted', 106],
      ['missed', 0],
      ['partial', 54],
      ['upcoming', 0],
      ['upcoming', 0],
    ])
    expect(foodGoal(days([2000, 2000, 2000, 2000, 2000, 0, 0]), '2026-11-15')).toMatchObject({ counted: 5, met: true })
  })

  it('përqindja e ditës rrumbullakoset poshtë: 60% del vetëm kur dita numërohet (V143)', () => {
    const goal = foodGoal(days([1799.7, 1800, 1799.99, 2999.9, 0, 0, 0]), '2026-11-16')!
    expect(goal.days.map((day) => [day.state, day.percent]).slice(0, 4)).toEqual([
      ['missed', 59],
      ['counted', 60],
      ['missed', 59],
      ['counted', 99],
    ])
  })

  it('objektivi i çdo dite vlen për të: dita pa objektiv nuk numërohet', () => {
    const mixed = weekDates(W2).map((date, index) => ({ date, amount: 2000, target: index < 2 ? null : index % 2 ? 2720 : 3020 }))
    const goal = foodGoal(mixed, '2026-11-16')!
    expect(goal.counted).toBe(5)
    expect(goal.days.slice(0, 2).map((day) => day.state)).toEqual(['none', 'none'])
  })

  it('uji: dita numërohet kur arrin objektivin', () => {
    const goal = waterGoal(days([3500, 3250, 3750, 0, 0, 0, 0], 3500), '2026-11-11')!
    expect(goal).toMatchObject({ counted: 2, met: false })
    expect(goal.days.slice(0, 4).map((day) => day.state)).toEqual(['counted', 'missed', 'counted', 'upcoming'])
  })

  it('java pa objektiva nuk ka qëllimet e ushqimit dhe ujit', () => {
    expect(foodGoal(days([2000, 2000], null), '2026-11-11')).toBeNull()
    expect(waterGoal(days([2000, 2000], null), '2026-11-11')).toBeNull()
  })

  it('java e plotë: të tre qëllimet', () => {
    const food = foodGoal(days([2000, 2000, 2000, 2000, 2000]), '2026-11-16')
    const water = waterGoal(days([3500, 3500, 3500, 3500, 3500], 3500), '2026-11-16')
    expect(completeWeek(true, food, water)).toBe(true)
    expect(completeWeek(false, food, water)).toBe(false)
    expect(completeWeek(null, food, water)).toBe(false)
    expect(completeWeek(true, null, water)).toBe(false)
    expect(completeWeek(true, food, waterGoal(days([3500, 3500], 3500), '2026-11-16'))).toBe(false)
  })
})

describe('mirë se u ktheve', () => {
  it('7 ditë ose më shumë nga seanca e fundit e mbyllur; 6 jo; pa seancë jo', () => {
    expect(welcomeBackDays('2026-11-27', '2026-12-07')).toBe(10)
    expect(welcomeBackDays('2026-11-30', '2026-12-07')).toBe(7)
    expect(welcomeBackDays('2026-12-01', '2026-12-07')).toBeNull()
    expect(welcomeBackDays(null, '2026-12-07')).toBeNull()
  })

  it('seanca e parë më e lehtë: 90% e peshës së javës, poshtë sipas hapit të pajisjes', () => {
    expect(lighterWeight(62.5, 2.5)).toBe(55)
    expect(lighterWeight(22.5, 2)).toBe(20)
    expect(lighterWeight(40, 5)).toBe(35)
    expect(lighterWeight(100, 2.5)).toBe(90)
    // Kur 90% bie nën një hap, pesha mbetet.
    expect(lighterWeight(2, 2.5)).toBe(2)
  })
})

describe('përmbledhja e javës', () => {
  it('karta "Java jote" te Sot: nga e diela 20:00 deri në fund të së hënës', () => {
    expect(weekCardMonday(new Date(2026, 10, 22, 19, 59))).toBeNull()
    expect(weekCardMonday(new Date(2026, 10, 22, 20, 0))).toBe(W3)
    expect(weekCardMonday(new Date(2026, 10, 23, 0, 30))).toBe(W3)
    expect(weekCardMonday(new Date(2026, 10, 23, 23, 59))).toBe(W3)
    expect(weekCardMonday(new Date(2026, 10, 24, 0, 0))).toBeNull()
  })

  it('rekordet: numri i të gjithave dhe tri më të mëdhatë, një për ushtrim kundrejt më të mirit para javës', () => {
    const records = [
      { exerciseId: 'squat', e1rmKg: 100, previousBestKg: 98.7 },
      { exerciseId: 'bench', e1rmKg: 88.7, previousBestKg: 87.5 },
      { exerciseId: 'squat', e1rmKg: 101.3, previousBestKg: 100 },
      { exerciseId: 'press', e1rmKg: 29.3, previousBestKg: 27.3 },
      { exerciseId: 'curl', e1rmKg: 30, previousBestKg: 29.5 },
    ]
    const summary = weekRecords(records)
    expect(summary.count).toBe(5)
    expect(summary.top.map((record) => [record.exerciseId, record.e1rmKg, Math.round(record.gainKg * 10) / 10])).toEqual([
      ['squat', 101.3, 2.6],
      ['press', 29.3, 2],
      ['bench', 88.7, 1.2],
    ])
    expect(weekRecords([])).toEqual({ count: 0, top: [] })
    // Ushtrimi i ri (pa më të mirë para javës) s'ka shtesë dhe vjen i fundit.
    const fresh = weekRecords([
      { exerciseId: 'new', e1rmKg: 40, previousBestKg: 0 },
      { exerciseId: 'bench', e1rmKg: 88, previousBestKg: 86 },
    ] as Parameters<typeof weekRecords>[0])
    expect(fresh.top.map((record) => [record.exerciseId, record.gainKg])).toEqual([
      ['bench', 2],
      ['new', 0],
    ])
  })

  it('pesha: mesatarja 7-ditore e së dielës dhe ndryshimi kundrejt së dielës para', () => {
    const weights = [
      { date: '2026-11-03', kg: 88 },
      { date: '2026-11-07', kg: 88.2 },
      { date: '2026-11-10', kg: 88.4 },
      { date: '2026-11-14', kg: 88.8 },
    ]
    // Nën 3 matje në 7 ditë jepet e fundit (V221c).
    expect(weekWeight(weights, '2026-11-15')).toEqual({ averageKg: 88.8, averaged: false, changeKg: 0.6 })
    expect(weekWeight([...weights, { date: '2026-11-12', kg: 88.6 }], '2026-11-15')).toEqual({ averageKg: 88.6, averaged: true, changeKg: 0.4 })
    expect(weekWeight(weights.slice(2), '2026-11-15')).toEqual({ averageKg: 88.8, averaged: false, changeKg: null })
    expect(weekWeight([], '2026-11-15')).toEqual({ averageKg: null, averaged: false, changeKg: null })
  })
})

describe('java e nisjes dhe kufiri tjetër (Vala 25)', () => {
  const input = (startedOn: string | null, firstDay?: string) => ({
    days: { trainingDays: [1, 3, 5], startedOn, sessionDates: [], dayTypes: {} },
    sessions: [],
    pointerBlock: null,
    firstDay,
  })

  it('java e hapave të parë hyn te ledger-i edhe kur nisja është e diel, me 0 stërvitje', () => {
    // Hapat e parë të dielën 27.12: `startedOn` është e hëna 28.12.
    const { weeks } = trainingLedger(input('2026-12-28', '2026-12-27'), '2026-12-28')
    expect(weeks.map((week) => [week.monday, week.target, week.met])).toEqual([
      ['2026-12-21', 0, null],
      ['2026-12-28', 3, false],
    ])
  })

  it('kufiri tjetër: e diela 20:00, përndryshe mesnata', () => {
    const next = (date: string) => nextWeekBoundary(new Date(date))
    expect(next('2026-12-27T10:00:00')).toEqual(new Date('2026-12-27T20:00:00'))
    expect(next('2026-12-27T20:00:00')).toEqual(new Date('2026-12-28T00:00:00'))
    expect(next('2026-12-28T09:00:00')).toEqual(new Date('2026-12-29T00:00:00'))
  })
})

describe('pauza (V233c)', () => {
  const pause = (from: string, to: string | null) => ({ from, to, reason: 'travel' as const, at: null, endedBy: null })

  it('qëllimi është sa ditët e stërvitjes që mbeten jashtë pauzës', () => {
    // E hënë, e martë, e enjte, e premte; pauza e premte–e diel.
    const { weeks } = trainingLedger(input(week(W1, [0, 1, 3]), { pauses: [pause('2026-11-06', '2026-11-08')] }), W2)
    expect(weeks[0]).toMatchObject({ target: 3, done: 3, met: true, spare: null, pausedDays: 3 })
  })

  it('tri ditë pauzë nuk e këputin vargun dhe nuk harxhojnë ditën rezervë; dy ditë po', () => {
    const sessions = [...week(W1, [0, 1, 3, 4]), session(W2), ...week(W3, [0, 1, 3, 4])]
    const paused = trainingLedger(input(sessions, { pauses: [pause('2026-11-13', '2026-11-15')] }), W4)
    expect(paused.weeks[1]).toMatchObject({ target: 3, done: 1, met: null, spare: null })
    expect(paused.spareUsed.size).toBe(0)
    expect(streakAt(paused.weeks, W3)).toBe(2)
    const short = trainingLedger(input(sessions, { pauses: [pause('2026-11-14', '2026-11-15')] }), W4)
    expect(short.weeks[1]).toMatchObject({ target: 4, done: 1, met: false })
    expect(streakAt(short.weeks, W3)).toBe(1)
  })

  it('një muaj pauzë mes dy viteve: vargu vazhdon', () => {
    const before = '2026-12-14'
    const after = '2027-01-18'
    const sessions = [...week(before, [0, 1, 3, 4]), ...week(after, [0, 1, 3, 4])]
    const { weeks } = trainingLedger(input(sessions, { startedOn: before, pauses: [pause('2026-12-21', '2027-01-17')] }), '2027-01-25')
    expect(weeks.filter((entry) => entry.pausedDays === 7).map((entry) => entry.met)).toEqual([null, null, null, null])
    expect(streakAt(weeks, after)).toBe(2)
  })

  it('java e hapur me pauzë: pushim te ditët e saj, asnjë e humbur', () => {
    const plan = input(week(W1, [0]), { pauses: [pause('2026-11-03', null)] })
    const { weeks } = trainingLedger(plan, '2026-11-05')
    expect(weeks[0]).toMatchObject({ target: 1, done: 1, met: true, pausedDays: 6 })
    expect(trainingDays(plan, weeks[0], { foodToday: '2026-11-05', programmeOpen: true }).map((day) => day.state)).toEqual(['done', 'rest', 'rest', 'rest', 'rest', 'rest', 'rest'])
  })
})

describe('javët e mbyllura mbajnë ditët e tyre dhe mes programeve janë pushim (V253c, d)', () => {
  const full = [...week(W1, [0, 1, 3, 4]), ...week(W2, [0, 1, 3, 4])]

  it('ndërrimi i ditëve nuk rishkruan javët e mbyllura', () => {
    const changed = input(full, { trainingDays: [1, 2, 3, 4, 5, 6], pastDays: [{ until: W3, trainingDays: [1, 2, 4, 5] }] })
    const { weeks } = trainingLedger(changed, W3)
    expect(weeks.slice(0, 2).map((entry) => [entry.done, entry.target, entry.met])).toEqual([[4, 4, true], [4, 4, true]])
    expect(weeks[2].target).toBe(6)
    expect(streakAt(weeks, W3)).toBe(2)
    expect(trainingDays(changed, weeks[0], { foodToday: W3, programmeOpen: true }).map((day) => day.state)).toEqual(['done', 'done', 'rest', 'done', 'done', 'rest', 'rest'])
  })

  // Programi mbaroi të premten e javës 2; javët 3 dhe 4 s'kanë program.
  const gaps = [{ from: shiftDate(W2, 5), until: null }]

  it('javët pa program nuk kanë objektiv dhe nuk e këpusin vargun', () => {
    const { weeks } = trainingLedger(input(full, { gaps }), shiftDate(W4, 1))
    expect(weeks.map((entry) => [entry.target, entry.met])).toEqual([[4, true], [4, true], [0, null], [0, null]])
    expect(streakAt(weeks, W4)).toBe(2)
  })

  it('stërvitjet e lira numërohen mes programeve, por kurrë nuk e këpusin vargun', () => {
    const free = (date: string): GoalSession => ({ ...session(date, null), free: true })
    const one = trainingLedger(input([...full, free(W3)], { gaps }), W4).weeks
    expect([one[2].done, one[2].target, one[2].met]).toEqual([1, 4, null])
    expect(streakAt(one, W4)).toBe(2)
    const four = trainingLedger(input([...full, ...[0, 1, 2, 3].map((offset) => free(shiftDate(W3, offset)))], { gaps }), W4).weeks
    expect(four[2].met).toBe(true)
    expect(streakAt(four, W4)).toBe(3)
  })

  it('programi i ri në mes të javës: vetëm ditët prej tij numërohen', () => {
    const { weeks } = trainingLedger(input(full, { gaps: [{ from: shiftDate(W2, 5), until: shiftDate(W3, 2) }] }), W4)
    expect([weeks[2].target, weeks[2].met]).toEqual([2, false])
  })
})
