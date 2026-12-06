import { type Habit, type HabitLog, habitStreak, habitsForDay, habitWeek, isoWeekday, validateHabit } from './habits'

// Zakonet (V122): ditët e planit, vargu, java dhe vlerat. 2026-12-09 është e mërkurë.
const habit = (patch: Partial<Habit> = {}): Habit => ({ id: 'h1', name: 'Shtrirje 10 min', days: [1, 2, 3, 4, 5, 6, 7], position: 0, archivedAt: null, ...patch })
const log = (date: string, done = true, habitId = 'h1'): HabitLog => ({ habitId, date, done })

describe('isoWeekday', () => {
  it('e hëna 1, e diela 7', () => {
    expect(isoWeekday('2026-12-07')).toBe(1)
    expect(isoWeekday('2026-12-13')).toBe(7)
  })
})

describe('validateHabit', () => {
  it('pastron emrin dhe i rendit ditët pa të dyfishta', () => {
    expect(validateHabit({ name: '  Pa sheqer ', days: [3, 1, 3] })).toEqual({ name: 'Pa sheqer', days: [1, 3] })
  })
  it('refuzon emrin bosh ose mbi 40 shenja, dhe ditët bosh ose jashtë 1–7', () => {
    expect(validateHabit({ name: '   ', days: [1] })).toBeNull()
    expect(validateHabit({ name: 'a'.repeat(41), days: [1] })).toBeNull()
    expect(validateHabit({ name: 'a'.repeat(40), days: [1] })).not.toBeNull()
    expect(validateHabit({ name: 'x', days: [] })).toBeNull()
    expect(validateHabit({ name: 'x', days: [0] })).toBeNull()
    expect(validateHabit({ name: 'x', days: [8] })).toBeNull()
    expect(validateHabit({ name: 'x', days: [1.5] })).toBeNull()
  })
})

describe('habitsForDay', () => {
  it('vetëm aktivët e planifikuar atë ditë, sipas radhës', () => {
    const list = [habit({ id: 'b', position: 1 }), habit({ id: 'a', position: 0, days: [3] }), habit({ id: 'c', days: [1] }), habit({ id: 'd', archivedAt: '2026-12-01T10:00:00Z' })]
    expect(habitsForDay(list, '2026-12-09').map((item) => item.id)).toEqual(['a', 'b'])
  })
})

describe('habitStreak', () => {
  it('numëron ditët rresht deri dje, pa sot kur nuk është kryer', () => {
    const logs = [log('2026-12-08'), log('2026-12-07'), log('2026-12-06')]
    expect(habitStreak(habit(), logs, '2026-12-09')).toBe(3)
  })
  it('sot e kryer shtohet', () => {
    expect(habitStreak(habit(), [log('2026-12-09'), log('2026-12-08')], '2026-12-09')).toBe(2)
  })
  it('një ditë e humbur e ndërpret', () => {
    expect(habitStreak(habit(), [log('2026-12-08'), log('2026-12-06')], '2026-12-09')).toBe(1)
  })
  it('shenja e hequr (done false) nuk numëron', () => {
    expect(habitStreak(habit(), [log('2026-12-08', false), log('2026-12-07')], '2026-12-09')).toBe(0)
  })
  it('ditët jashtë planit nuk e prishin', () => {
    // Hënë, e enjte, e premte; sot e hënë 14.12; e premtja 11 dhe e enjtja 10 të kryera, e hëna 7 e kryer, ditët mes jashtë planit.
    const weekdays = habit({ days: [1, 4, 5] })
    const logs = [log('2026-12-11'), log('2026-12-10'), log('2026-12-07')]
    expect(habitStreak(weekdays, logs, '2026-12-14')).toBe(3)
  })
  it('shenja në ditë jashtë planit nuk numëron', () => {
    expect(habitStreak(habit({ days: [1] }), [log('2026-12-09')], '2026-12-09')).toBe(0)
  })
  it('shenjat e zakoneve të tjera nuk numërohen', () => {
    expect(habitStreak(habit(), [log('2026-12-08', true, 'other')], '2026-12-09')).toBe(0)
  })
})

describe('habitWeek', () => {
  it('7 ditë: e kryer, e humbur, jashtë planit, sot pa u kryer dhe në vijim', () => {
    const week = habitWeek(habit({ days: [1, 2, 3, 4, 6] }), [log('2026-12-07'), log('2026-12-09')], '2026-12-07', '2026-12-09')
    expect(week.map((day) => day.state)).toEqual(['done', 'missed', 'done', 'upcoming', 'off', 'upcoming', 'off'])
    expect(week.map((day) => day.today)).toEqual([false, false, true, false, false, false, false])
  })
  it('sot pa u kryer është "pending"', () => {
    const week = habitWeek(habit(), [], '2026-12-07', '2026-12-09')
    expect(week[2]).toEqual({ date: '2026-12-09', state: 'pending', today: true })
    expect(week[1].state).toBe('missed')
  })
})
