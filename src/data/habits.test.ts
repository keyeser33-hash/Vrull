import { activeHabits, addHabit, archiveHabit, habitLogsBetween, MAX_HABITS, setHabitDone, updateHabit } from './habits'
import { createDatabase } from './db'
import { createLocalStore } from './store'

// Zakonet (V122) me bazën lokale: kufiri 6, heqja, shenja me id natyrore.
const USER = '11111111-1111-4111-8111-111111111111'
const newStore = () => createLocalStore(createDatabase(`habits-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-09T10:00:00') })

describe('zakonet', () => {
  it('shton me radhë, ndryshon dhe refuzon vlerat e këqija', async () => {
    const store = newStore()
    const a = await addHabit(store, { name: ' Pa sheqer ', days: [1, 2] })
    const b = await addHabit(store, { name: 'Shtrirje 10 min', days: [1, 2, 3, 4, 5, 6, 7] })
    expect(a).toBeTruthy()
    expect(await addHabit(store, { name: '', days: [1] })).toBeNull()
    expect((await activeHabits(store)).map((habit) => [habit.name, habit.position])).toEqual([['Pa sheqer', 0], ['Shtrirje 10 min', 1]])
    expect(await updateHabit(store, b!, { name: 'Shtrirje', days: [2] })).toBe(true)
    expect(await updateHabit(store, b!, { name: '', days: [2] })).toBe(false)
    expect(await updateHabit(store, 'mungon', { name: 'x', days: [2] })).toBe(false)
    expect((await activeHabits(store))[1]).toMatchObject({ name: 'Shtrirje', days: [2] })
  })

  it('jo më shumë se 6 aktivë; heqja liron vendin dhe historiku mbetet', async () => {
    const store = newStore()
    const ids: string[] = []
    for (let index = 0; index < MAX_HABITS; index++) ids.push((await addHabit(store, { name: `Zakoni ${index}`, days: [1] }))!)
    expect(await addHabit(store, { name: 'I shtati', days: [1] })).toBeNull()
    await setHabitDone(store, ids[0], '2026-12-07', true)
    await archiveHabit(store, ids[0])
    expect(await activeHabits(store)).toHaveLength(5)
    expect(await habitLogsBetween(store, '2026-12-01', '2026-12-31')).toHaveLength(1)
    expect(await addHabit(store, { name: 'I shtati', days: [1] })).toBeTruthy()
  })

  it('pozicioni nuk kalon kurrë 99 kur zakonet hiqen e shtohen shumë herë', async () => {
    const store = newStore()
    let last = (await addHabit(store, { name: 'Zakoni 0', days: [1] }))!
    for (let index = 1; index <= 150; index++) {
      // Gjithmonë dy aktivë: i riu del pas të vjetrit, pastaj i vjetri hiqet.
      const next = (await addHabit(store, { name: `Zakoni ${index}`, days: [1] }))!
      expect(next).toBeTruthy()
      await archiveHabit(store, last)
      last = next
    }
    const active = await activeHabits(store)
    expect(active.map((habit) => habit.name)).toEqual(['Zakoni 150'])
    expect(Math.max(...(await store.all('habits')).map((row) => Number(row.position)))).toBeLessThanOrEqual(99)
    // Radha e aktivëve ruhet kur rinumërohen.
    await addHabit(store, { name: 'B', days: [1] })
    await addHabit(store, { name: 'C', days: [1] })
    expect((await activeHabits(store)).map((habit) => habit.name)).toEqual(['Zakoni 150', 'B', 'C'])
  })

  it('shenja ka id natyrore; heqja është done false, jo fshirje', async () => {
    const store = newStore()
    const id = (await addHabit(store, { name: 'Pa sheqer', days: [1, 2, 3] }))!
    await setHabitDone(store, id, '2026-12-09', true)
    const first = (await store.all('habit_logs'))[0].id
    await setHabitDone(store, id, '2026-12-09', false)
    await setHabitDone(store, id, '2026-12-09', true)
    const rows = await store.all('habit_logs')
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(first)
    await setHabitDone(store, id, '2026-12-09', false)
    expect(await habitLogsBetween(store, '2026-12-09', '2026-12-09')).toEqual([{ habitId: id, date: '2026-12-09', done: false }])
  })

  it('shenjat brenda intervalit', async () => {
    const store = newStore()
    const id = (await addHabit(store, { name: 'x', days: [1] }))!
    for (const date of ['2026-12-01', '2026-12-05', '2026-12-09']) await setHabitDone(store, id, date, true)
    expect((await habitLogsBetween(store, '2026-12-02', '2026-12-09')).map((log) => log.date).sort()).toEqual(['2026-12-05', '2026-12-09'])
  })
})
