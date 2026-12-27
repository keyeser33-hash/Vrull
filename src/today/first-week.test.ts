import { firstWeek, type FirstWeekInput, inFirstWeek } from './first-week'

// Karta "Mirë se erdhe" (V104): tri hapat e javës së parë, kur del dhe kur ikën.
const at = (day: number, hours = 20, minutes = 0) => new Date(2026, 11, day, hours, minutes)
const base: FirstWeekInput = {
  onboardedAt: at(6, 19).toISOString(),
  now: at(6),
  hasClosedWorkout: false,
  hasFood: false,
  programmeName: 'Full body',
  workout: { date: '2026-12-07', time: '18:00', dayName: 'Dita A', exercises: 6, minutes: 50 },
  nextMeal: null,
}

describe('firstWeek', () => {
  it('dita e parë: tri hapat, i pari i kryer, stërvitja nesër dhe mëngjesi nesër', () => {
    const card = firstWeek(base)!
    expect(card.steps).toEqual({ programme: true, workout: false, food: false })
    expect(card.programmeName).toBe('Full body')
    expect(card.workout).toEqual({ when: { kind: 'tomorrow' }, time: '18:00', dayName: 'Dita A', exercises: 6, minutes: 50 })
    expect(card.meal).toBeNull()
    expect(card.link).toBe('tomorrow')
  })

  it('stërvitja e sotme dhe vakti i radhës i sotëm', () => {
    const card = firstWeek({ ...base, now: at(6, 6), nextMeal: 'breakfast_1', workout: { ...base.workout!, date: '2026-12-06' } })!
    expect(card.workout?.when).toEqual({ kind: 'today' })
    expect(card.meal).toBe('breakfast_1')
    expect(card.link).toBe('today')
  })

  it('stërvitja e sotme me orën e kaluar thotë "kur të mundesh", pa orë (V143)', () => {
    const today = { ...base.workout!, date: '2026-12-06', time: '18:00' }
    const late = firstWeek({ ...base, now: at(6, 19, 30), workout: today })!
    expect(late.workout?.when).toEqual({ kind: 'today', late: true })
    expect(late.link).toBe('today')
    // Në orën e saktë ose para saj mbetet ora.
    expect(firstWeek({ ...base, now: at(6, 17, 59), workout: today })!.workout?.when).toEqual({ kind: 'today' })
    expect(firstWeek({ ...base, now: at(6, 18, 0), workout: today })!.workout?.when).toEqual({ kind: 'today', late: true })
    // Nesër nuk është kurrë "e vonuar", edhe pse ora e nesërme është e vogël.
    expect(firstWeek({ ...base, now: at(6, 20) })!.workout?.when).toEqual({ kind: 'tomorrow' })
  })

  it('një ditë më larg se nesër jep ditën e javës (ISO, 4 = e enjte)', () => {
    const card = firstWeek({ ...base, workout: { ...base.workout!, date: '2026-12-10' } })!
    expect(card.workout?.when).toEqual({ kind: 'weekday', weekday: 4 })
    expect(card.link).toBe('next')
  })

  it('hapat e kryer vijnë nga seanca e mbyllur dhe ushqimi i shënuar; kur kryhen të tre, karta ikën', () => {
    expect(firstWeek({ ...base, hasClosedWorkout: true })!.steps).toEqual({ programme: true, workout: true, food: false })
    expect(firstWeek({ ...base, hasFood: true })!.steps).toEqual({ programme: true, workout: false, food: true })
    expect(firstWeek({ ...base, hasClosedWorkout: true })!.link).toBe('programme')
    expect(firstWeek({ ...base, hasClosedWorkout: true, hasFood: true })).toBeNull()
  })

  it('kur mbetet vetëm ushqimi, lidhja shënon vaktin e radhës; pas vaktit të fundit mbetet programi (V224e)', () => {
    expect(firstWeek({ ...base, hasClosedWorkout: true, nextMeal: 'lunch' })).toMatchObject({ link: 'food', meal: 'lunch' })
    expect(firstWeek({ ...base, hasClosedWorkout: true })).toMatchObject({ link: 'programme', meal: null })
    // Me stërvitjen ende për t'u bërë, butoni mbetet i saj.
    expect(firstWeek({ ...base, nextMeal: 'lunch' })!.link).toBe('tomorrow')
  })

  it('del 7 ditë (6–12 dhjetor kur hapat e parë u bënë më 6) dhe ikën më 13', () => {
    expect(firstWeek({ ...base, now: at(12, 23) })).not.toBeNull()
    expect(firstWeek({ ...base, now: at(13, 9) })).toBeNull()
    expect(inFirstWeek(base.onboardedAt, at(5, 9))).toBe(false)
    expect(inFirstWeek('jo datë', at(6))).toBe(false)
  })

  it('pa datë të hapave të parë ose pa program nuk del', () => {
    expect(firstWeek({ ...base, onboardedAt: null })).toBeNull()
    expect(firstWeek({ ...base, programmeName: null })).toBeNull()
  })

  it('pa stërvitje të radhës mbetet hapi pa ditë dhe lidhja te programi', () => {
    const card = firstWeek({ ...base, workout: null })!
    expect(card.workout).toBeNull()
    expect(card.link).toBe('programme')
  })
})

describe('ndërrimi i orës (V249e): ditët mes dy datave janë ditë kalendarike', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each(['Europe/London', 'Europe/Tirane'])('%s: nesër mbetet nesër dhe karta del 7 ditë', (zone) => {
    vi.stubEnv('TZ', zone)
    const noon = (month: number, day: number) => new Date(2027, month - 1, day, 12)
    const when = (today: Date, date: string) => firstWeek({ ...base, onboardedAt: today.toISOString(), now: today, workout: { ...base.workout!, date } })!.workout!.when.kind
    expect(when(noon(3, 27), '2027-03-28')).toBe('tomorrow')
    expect(when(noon(3, 27), '2027-03-29')).toBe('weekday')
    expect(when(noon(10, 30), '2027-10-31')).toBe('tomorrow')
    expect(inFirstWeek(noon(3, 24).toISOString(), noon(3, 30))).toBe(true)
    expect(inFirstWeek(noon(3, 24).toISOString(), noon(3, 31))).toBe(false)
  })
})
