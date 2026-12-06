import { createDatabase } from '@/data/db'
import { refreshHealthDays } from './days'
import { createFakeHealth } from './fake-plugin'

// Leximi nga Health Connect (V126): ditët e ushqimit, lejet, rileximi dhe gabimet. Zgjimi 07:00 → dita nis 04:00.
const WAKE = '07:00'
const at = (text: string) => new Date(text)
const NOW = at('2026-12-10T10:00:00')
const local = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString()
const newDb = () => createDatabase(`health-${crypto.randomUUID()}`)
const granted = { steps: true, sleep: true, restingHeartRate: true, writeExercise: false }
const options = { now: NOW, wakeTime: WAKE, days: 3 }

describe('refreshHealthDays', () => {
  it('hapat (shuma), gjumi (seancat që mbarojnë brenda ditës) dhe zemra (mesatarja e rrumbullakosur) për çdo ditë', async () => {
    const db = newDb()
    const plugin = createFakeHealth({
      granted,
      steps: [
        { time: local('2026-12-09', '09:00'), count: 3000 },
        { time: local('2026-12-09', '18:00'), count: 4100 },
        { time: local('2026-12-10', '08:00'), count: 2500 },
        { time: local('2026-12-10', '12:00'), count: 9999 },
      ],
      sleep: [
        { start: local('2026-12-08', '23:00'), end: local('2026-12-09', '06:30') },
        { start: local('2026-12-09', '14:00'), end: local('2026-12-09', '14:45') },
        { start: local('2026-12-09', '23:30'), end: local('2026-12-10', '06:45') },
      ],
      restingHeartRate: [
        { time: local('2026-12-09', '08:00'), bpm: 56 },
        { time: local('2026-12-09', '20:00'), bpm: 59 },
      ],
    })
    await refreshHealthDays(db._health_days, plugin, options)
    const nine = await db._health_days.get('2026-12-09')
    expect(nine).toMatchObject({ steps: 7100, sleepMinutes: 450 + 45, restingHeartRate: 58 })
    const ten = await db._health_days.get('2026-12-10')
    expect(ten).toMatchObject({ steps: 2500, sleepMinutes: 435 })
    expect(ten?.restingHeartRate).toBeUndefined()
    expect(ten?.readAt).toBe(NOW.toISOString())
  })

  it('para zgjimit sot është ende dita e djeshme; lexon vetëm me lejet e dhëna', async () => {
    const db = newDb()
    const plugin = createFakeHealth({ granted: { ...granted, sleep: false, restingHeartRate: false }, steps: [{ time: local('2026-12-09', '23:00'), count: 800 }], sleep: [{ start: local('2026-12-09', '23:00'), end: local('2026-12-10', '02:30') }] })
    await refreshHealthDays(db._health_days, plugin, { now: at('2026-12-10T02:00:00'), wakeTime: WAKE, days: 2 })
    expect((await db._health_days.toArray()).map((row) => row.date).sort()).toEqual(['2026-12-08', '2026-12-09'])
    expect(await db._health_days.get('2026-12-09')).toMatchObject({ steps: 800 })
    expect((await db._health_days.get('2026-12-09'))?.sleepMinutes).toBeUndefined()
  })

  it('pa asnjë leje nuk lexon dhe nuk shkruan', async () => {
    const db = newDb()
    await refreshHealthDays(db._health_days, createFakeHealth(), options)
    expect(await db._health_days.count()).toBe(0)
  })

  it('ditën e kaluar të lexuar pas mbarimit nuk e lexon më; sot jo para 15 minutash', async () => {
    const db = newDb()
    const plugin = createFakeHealth({ granted, steps: [{ time: local('2026-12-10', '08:00'), count: 100 }] })
    const spy = vi.spyOn(plugin, 'readSteps')
    await refreshHealthDays(db._health_days, plugin, options)
    expect(spy).toHaveBeenCalledTimes(3)
    plugin.state.steps = [{ time: local('2026-12-10', '08:00'), count: 100 }, { time: local('2026-12-10', '09:00'), count: 50 }]
    await refreshHealthDays(db._health_days, plugin, { ...options, now: at('2026-12-10T10:10:00') })
    expect(spy).toHaveBeenCalledTimes(3)
    await refreshHealthDays(db._health_days, plugin, { ...options, now: at('2026-12-10T10:16:00') })
    expect(spy).toHaveBeenCalledTimes(4)
    expect((await db._health_days.get('2026-12-10'))?.steps).toBe(150)
  })

  it('një ditë e kaluar e lexuar para mbarimit (si "sot" dje) rilexohet një herë', async () => {
    const db = newDb()
    await db._health_days.put({ date: '2026-12-09', steps: 10, readAt: local('2026-12-09', '12:00') })
    const plugin = createFakeHealth({ granted, steps: [{ time: local('2026-12-09', '20:00'), count: 5000 }] })
    await refreshHealthDays(db._health_days, plugin, { ...options, days: 2 })
    expect((await db._health_days.get('2026-12-09'))?.steps).toBe(5000)
  })

  it('gabimi i plugin-it nuk del jashtë dhe ditët ekzistuese mbeten', async () => {
    const db = newDb()
    await db._health_days.put({ date: '2026-12-10', steps: 4000, sleepMinutes: 400, readAt: local('2026-12-10', '08:00') })
    const plugin = createFakeHealth({ granted })
    plugin.readSteps = async () => {
      throw new Error('boom')
    }
    await expect(refreshHealthDays(db._health_days, plugin, { ...options, days: 1 })).resolves.toBeUndefined()
    expect(await db._health_days.get('2026-12-10')).toMatchObject({ steps: 4000, sleepMinutes: 400, readAt: local('2026-12-10', '08:00') })
    plugin.permissions = async () => {
      throw new Error('boom')
    }
    await expect(refreshHealthDays(db._health_days, plugin, options)).resolves.toBeUndefined()
  })

  it('Health Connect i palidhur (leje false) nuk prek ditët', async () => {
    const db = newDb()
    await db._health_days.put({ date: '2026-12-10', steps: 1, readAt: local('2026-12-10', '08:00') })
    await refreshHealthDays(db._health_days, createFakeHealth({ status: 'not_installed' }), options)
    expect(await db._health_days.get('2026-12-10')).toMatchObject({ steps: 1 })
  })
})
