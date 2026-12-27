import { describe, expect, it } from 'vitest'
import { oldPickKeys, parseTodayPick, pickedWorkout, soonAfter, todayFirst, todayPickKey, type TodayPick } from './today-pick'
import type { Pointer } from './types'

const queue: Pointer = { run: 1, blockId: 'f1', week: 2, dayId: 'gjoksi', completed: false }
const days = [{ id: 'gjoksi' }, { id: 'shpina' }, { id: 'kembet' }]
const pick: TodayPick = { programId: 'p', run: 1, blockId: 'f1', week: 2, dayId: 'kembet' }
const open = () => false

describe('"Bëje sot këtë" (V242)', () => {
  it('ruhet me një çelës për çdo datë dhe lexohet vetëm atë ditë', () => {
    const reminders = { [todayPickKey('2026-12-27')]: { ...pick, wasRest: true, at: 'x' }, water: true }
    expect(parseTodayPick(reminders, '2026-12-27')).toEqual({ ...pick, wasRest: true })
    expect(parseTodayPick(reminders, '2026-12-28')).toBeNull()
    expect(oldPickKeys(reminders, '2026-12-28')).toEqual(['today_pick:2026-12-27'])
    expect(oldPickKeys(reminders, '2026-12-27')).toEqual([])
  })

  it('një vlerë e prishur nuk lexohet', () => {
    for (const value of [null, 'x', {}, { ...pick, week: '2' }, { ...pick, dayId: null }]) expect(parseTodayPick({ [todayPickKey('2026-12-27')]: value }, '2026-12-27')).toBeNull()
    expect(parseTodayPick(null, '2026-12-27')).toBeNull()
  })

  it('është stërvitja e sotme sa kohë është e hapur në javën e radhës', () => {
    expect(pickedWorkout(queue, pick, days, open)).toEqual({ ...queue, dayId: 'kembet' })
    // E bërë ose e kapërcyer: vlen sërish radha.
    expect(pickedWorkout(queue, pick, days, (at) => at.dayId === 'kembet')).toBeNull()
    // Një javë tjetër, një xhiro tjetër, një ditë e fshirë, radha vetë, programi i mbaruar.
    expect(pickedWorkout({ ...queue, week: 3 }, pick, days, open)).toBeNull()
    expect(pickedWorkout({ ...queue, blockId: 'f2' }, pick, days, open)).toBeNull()
    expect(pickedWorkout({ ...queue, run: 2 }, pick, days, open)).toBeNull()
    expect(pickedWorkout(queue, pick, days.slice(0, 2), open)).toBeNull()
    expect(pickedWorkout({ ...queue, dayId: 'kembet' }, pick, days, open)).toBeNull()
    expect(pickedWorkout({ ...queue, completed: true }, pick, days, open)).toBeNull()
    expect(pickedWorkout(queue, null, days, open)).toBeNull()
  })

  it('vendoset e para; të tjerat mbajnë radhën e programit', () => {
    const list = days.map((day) => ({ ...queue, dayId: day.id }))
    expect(todayFirst(list, { ...queue, dayId: 'kembet' }).map((at) => at.dayId)).toEqual(['kembet', 'gjoksi', 'shpina'])
    expect(todayFirst(list, queue).map((at) => at.dayId)).toEqual(['gjoksi', 'shpina', 'kembet'])
  })

  it('paralajmëron vetëm nën 48 orë', () => {
    expect(soonAfter(null)).toBeNull()
    expect(soonAfter(0.4)).toBe(1)
    expect(soonAfter(23.9)).toBe(23)
    expect(soonAfter(47.99)).toBe(47)
    expect(soonAfter(48)).toBeNull()
    expect(soonAfter(-2)).toBeNull()
  })
})
