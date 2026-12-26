import { foodGoal, intakeReach, intakeTarget, percentOf, trainingReach, weekDates, weekOutlook, weekWeight } from './weekly-goals'
import { dayWeight } from '@/nutrition/targets'
import { shownChangeKg } from '@/lib/weight-unit'

// V220 dhe V221: çfarë arrihet ende, java e parë, përqindja, pesha dhe ndryshimi i shfaqur. 21.12.2026 është e hënë.
const MONDAY = '2026-12-21'
const days = (counted: readonly number[] = []) => weekDates(MONDAY).map((date, index) => ({ date, amount: counted.includes(index) ? 2000 : 0, target: 2000 }))

describe('java e parë (V220c)', () => {
  it('qëllimi ndjek ditët nga nisja, 5 nga 7; pa nisje ose para saj mbetet 5', () => {
    const goal = (start: string | null) => foodGoal(days(), MONDAY, start)!
    expect(weekDates(MONDAY).map((start) => goal(start).goal)).toEqual([5, 4, 4, 3, 2, 1, 1])
    expect(goal('2026-12-24').window).toBe(4)
    expect(goal(null).goal).toBe(5)
    expect(goal('2026-12-10').goal).toBe(5)
    // Java para asaj të nisjes dhe pas saj: e plotë.
    expect(goal('2026-12-28').goal).toBe(5)
  })

  it('me qëllim të shkallëzuar java arrihet me aq ditë dhe shkruhet "nga" ditët që ka', () => {
    const goal = foodGoal(days([3, 4, 5]), '2026-12-27', '2026-12-24')!
    expect(goal).toMatchObject({ goal: 3, counted: 3, met: true })
    expect(intakeTarget(goal)).toBe(4)
    expect(intakeTarget(foodGoal(days([3]), '2026-12-27', '2026-12-24')!)).toBe(3)
  })
})

describe('çfarë arrihet ende (V220a)', () => {
  const food = (today: string, counted: number[] = []) => intakeReach(foodGoal(days(counted), today), today)

  it('ushqimi: ditët që mbeten me sotin kur ende s’është numëruar', () => {
    expect(food('2026-12-21')).toEqual({ kind: 'open', need: 5 })
    // E premte pa asnjë ditë: mbeten tri.
    expect(food('2026-12-25')).toEqual({ kind: 'lost' })
    expect(food('2026-12-25', [0, 1])).toEqual({ kind: 'open', need: 3 })
    // Sot e numëruar nuk vlen dy herë.
    expect(food('2026-12-25', [0, 4])).toEqual({ kind: 'lost' })
    // Pas mesnate të së dielës java e re: dita e ushqimit është ende e diela e kaluar.
    expect(intakeReach(foodGoal(days(), '2026-12-20'), '2026-12-20')).toEqual({ kind: 'open', need: 5 })
    expect(intakeReach(null, MONDAY)).toEqual({ kind: 'none' })
  })

  it('stërvitja: ditët që mbeten dhe dita rezervë si te libri i javëve', () => {
    const reach = (done: number, daysLeft: number, spareFree = true) => trainingReach({ done, target: 4, daysLeft, spareFree })
    expect(reach(0, 7)).toEqual({ kind: 'open', need: 4 })
    expect(reach(3, 1)).toEqual({ kind: 'open', need: 1 })
    expect(reach(4, 0)).toEqual({ kind: 'done' })
    // E diela e stërvitur, një mungon dhe dita rezervë e lirë: ajo e mbulon.
    expect(reach(3, 0)).toEqual({ kind: 'done' })
    expect(reach(3, 0, false)).toEqual({ kind: 'lost' })
    expect(reach(1, 2)).toEqual({ kind: 'open', need: 2 })
    expect(reach(0, 2)).toEqual({ kind: 'lost' })
    expect(trainingReach({ done: 0, target: 0, daysLeft: 2, spareFree: true })).toEqual({ kind: 'none' })
    // Dita rezervë nuk mbulon një javë pa asnjë stërvitje.
    expect(trainingReach({ done: 0, target: 1, daysLeft: 0, spareFree: true })).toEqual({ kind: 'lost' })
  })

  it('hapi i radhës vetëm kur "Java e plotë" arrihet ende', () => {
    const open = (need: number) => ({ kind: 'open', need }) as const
    const done = { kind: 'done' } as const
    const lost = { kind: 'lost' } as const
    expect(weekOutlook(done, done, done)).toEqual({ kind: 'complete' })
    expect(weekOutlook(open(1), open(3), done)).toEqual({ kind: 'next', training: 1, food: 3, water: 0 })
    expect(weekOutlook(lost, open(3), lost)).toEqual({ kind: 'still', training: 0, food: 3, water: 0 })
    expect(weekOutlook(open(2), { kind: 'none' }, { kind: 'none' })).toEqual({ kind: 'still', training: 2, food: 0, water: 0 })
    expect(weekOutlook(lost, done, lost)).toEqual({ kind: 'over' })
    expect(weekOutlook({ kind: 'none' }, done, done)).toEqual({ kind: 'over' })
  })
})

describe('një numër për një gjë (V221)', () => {
  it('përqindja rrumbullakoset poshtë', () => {
    expect([percentOf(1909, 3625), percentOf(1921.25, 3625), percentOf(60, 100)]).toEqual([52, 53, 60])
  })

  it('mesatarja vetëm me 3 matje në 7 ditë, përndryshe pesha e fundit', () => {
    const at = (date: string, weightKg: number) => ({ date, weightKg })
    const two = [at('2026-12-19', 90), at('2026-12-21', 89)]
    expect(dayWeight(two, '2026-12-22')).toEqual({ kg: 89, date: '2026-12-21', weighIns: 2, averaged: false })
    expect(dayWeight([...two, at('2026-12-22', 88)], '2026-12-22')).toEqual({ kg: 89, date: '2026-12-22', weighIns: 3, averaged: true })
    expect(dayWeight(two, '2027-01-10')).toEqual({ kg: 89, date: '2026-12-21', weighIns: 0, averaged: false })
    expect(dayWeight([], '2026-12-22')).toBeNull()
  })

  it('java: mesatarja me 3 matje, përndryshe e fundit e dritares; ndryshimi nga numrat e shfaqur', () => {
    const weights = [{ date: '2026-12-14', kg: 89 }, { date: '2026-12-21', kg: 88.2 }, { date: '2026-12-23', kg: 88 }]
    expect(weekWeight(weights, '2026-12-27')).toEqual({ averageKg: 88, averaged: false, changeKg: -1 })
    expect(weekWeight([...weights, { date: '2026-12-25', kg: 87.8 }], '2026-12-27')).toMatchObject({ averageKg: 88, averaged: true })
    expect(weekWeight([], '2026-12-27')).toEqual({ averageKg: null, averaged: false, changeKg: null })
  })

  it('ndryshimi = diferenca e dy numrave që shihen, edhe në funte', () => {
    // 88,84 → 89,35: shihen 88,8 dhe 89,4, pra +0,6 (jo +0,5).
    expect(shownChangeKg(88.84, 89.35, 'kg')).toBeCloseTo(0.6, 9)
    // 80,02 kg = 176,4 lb; 80,47 kg = 177,4 lb: +1 lb.
    expect(shownChangeKg(80.02, 80.47, 'lb') / 0.45359237).toBeCloseTo(1, 9)
  })
})
