import { act, renderHook, waitFor } from '@testing-library/react'
import { createDatabase } from '@/data/db'
import { refreshHealthDays } from './days'
import { createFakeHealth } from './fake-plugin'
import { registerHealthDays, useHealthDays } from './store'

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

  it('pa asnjë leje (leja e hequr te Health Connect) tabela pastrohet dhe ekranet njoftohen', async () => {
    const db = newDb()
    await db._health_days.bulkPut([
      { date: '2026-12-09', steps: 1, readAt: local('2026-12-10', '08:00'), grants: 'steps' },
      { date: '2026-12-10', sleepMinutes: 400, readAt: local('2026-12-10', '08:00'), grants: 'sleep' },
    ])
    registerHealthDays(db._health_days)
    const { result } = renderHook(() => useHealthDays())
    await waitFor(() => expect(result.current).toHaveLength(2))
    const plugin = createFakeHealth({ granted: { ...granted, steps: false, sleep: false, restingHeartRate: false } })
    const read = vi.spyOn(plugin, 'readSteps')
    await act(() => refreshHealthDays(db._health_days, plugin, options))
    expect(await db._health_days.count()).toBe(0)
    await waitFor(() => expect(result.current).toEqual([]))
    expect(read).not.toHaveBeenCalled()
    registerHealthDays(null)
  })

  it('kur mungon vetëm një leje, fusha e saj fshihet nga rreshtat; të tjerat mbeten; rreshti pa fusha hiqet', async () => {
    const db = newDb()
    const plugin = createFakeHealth({
      granted,
      steps: [{ time: local('2026-12-09', '09:00'), count: 3000 }],
      sleep: [{ start: local('2026-12-08', '23:00'), end: local('2026-12-09', '06:30') }],
      restingHeartRate: [{ time: local('2026-12-09', '08:00'), bpm: 56 }],
    })
    await refreshHealthDays(db._health_days, plugin, options)
    expect(await db._health_days.get('2026-12-09')).toMatchObject({ steps: 3000, sleepMinutes: 450, restingHeartRate: 56 })
    plugin.state.granted = { ...granted, sleep: false }
    await refreshHealthDays(db._health_days, plugin, options)
    const row = await db._health_days.get('2026-12-09')
    expect(row).toMatchObject({ steps: 3000, restingHeartRate: 56 })
    expect(row?.sleepMinutes).toBeUndefined()
    expect((await db._health_days.get('2026-12-10'))?.sleepMinutes).toBeUndefined()
    // Vetëm hapat: dita pa hapa dhe pa gjë tjetër nuk mban rresht bosh të vjetër nga gjumi.
    await db._health_days.put({ date: '2026-12-01', sleepMinutes: 300, readAt: local('2026-12-02', '08:00') })
    await refreshHealthDays(db._health_days, plugin, options)
    expect(await db._health_days.get('2026-12-01')).toBeUndefined()
  })

  it('leja e gjumit jepet më vonë: ditët e kaluara rilexohen me bashkësinë e re; pa ndryshim nuk rilexohen', async () => {
    const db = newDb()
    const plugin = createFakeHealth({
      granted: { ...granted, sleep: false },
      steps: [{ time: local('2026-12-09', '09:00'), count: 3000 }],
      sleep: [{ start: local('2026-12-08', '23:00'), end: local('2026-12-09', '06:30') }],
    })
    await refreshHealthDays(db._health_days, plugin, options)
    expect((await db._health_days.get('2026-12-09'))?.sleepMinutes).toBeUndefined()
    plugin.state.granted = { ...granted }
    const sleepRead = vi.spyOn(plugin, 'readSleep')
    await refreshHealthDays(db._health_days, plugin, { ...options, now: at('2026-12-10T10:01:00') })
    expect(sleepRead).toHaveBeenCalledTimes(3)
    expect(await db._health_days.get('2026-12-09')).toMatchObject({ steps: 3000, sleepMinutes: 450, grants: 'steps,sleep,restingHeartRate' })
    await refreshHealthDays(db._health_days, plugin, { ...options, now: at('2026-12-10T10:02:00') })
    expect(sleepRead).toHaveBeenCalledTimes(3)
  })

  it('rreshtat e vjetra pa shenjën e lejeve rilexohen një herë', async () => {
    const db = newDb()
    await db._health_days.put({ date: '2026-12-09', steps: 10, readAt: local('2026-12-10', '09:00') })
    const plugin = createFakeHealth({ granted, steps: [{ time: local('2026-12-09', '09:00'), count: 20 }] })
    await refreshHealthDays(db._health_days, plugin, { ...options, days: 2 })
    expect(await db._health_days.get('2026-12-09')).toMatchObject({ steps: 20, grants: 'steps,sleep,restingHeartRate' })
  })

  it('lejet e dhëna nga thirrësi (përdoruesi i lidhur) zëvendësojnë ato të plugin-it', async () => {
    const db = newDb()
    const plugin = createFakeHealth({ granted, steps: [{ time: local('2026-12-10', '08:00'), count: 100 }] })
    const permissions = vi.spyOn(plugin, 'permissions')
    await refreshHealthDays(db._health_days, plugin, { ...options, permissions: { ...granted, steps: false, sleep: false, restingHeartRate: false } })
    expect(permissions).not.toHaveBeenCalled()
    expect(await db._health_days.count()).toBe(0)
  })
})

// Gjumi: nata fillon para ditës; nuk dimë nëse Health Connect i filtron seancat sipas mbivendosjes apo sipas fillimit.
describe('gjumi', () => {
  const night = { start: local('2026-12-09', '23:00'), end: local('2026-12-10', '06:30') }

  it.each(['overlap', 'start'] as const)('nata që fillon para ditës gjendet kur Health Connect filtron sipas %s', async (sleepFilter) => {
    const db = newDb()
    const plugin = createFakeHealth({ granted, sleepFilter, sleep: [night, { start: local('2026-12-08', '23:00'), end: local('2026-12-09', '06:00') }] })
    const read = vi.spyOn(plugin, 'readSleep')
    await refreshHealthDays(db._health_days, plugin, { ...options, days: 2 })
    expect((await db._health_days.get('2026-12-10'))?.sleepMinutes).toBe(450)
    expect((await db._health_days.get('2026-12-09'))?.sleepMinutes).toBe(420)
    // Kërkohet nga 24 orë para fillimit të ditës (04:00 e 10.12 → 04:00 e 09.12).
    expect(read).toHaveBeenCalledWith({ start: local('2026-12-09', '04:00'), end: NOW.toISOString() })
  })

  it.each(['overlap', 'start'] as const)('seancat e dy app-eve që mbivendosen numërohen një herë (%s)', async (sleepFilter) => {
    const db = newDb()
    const plugin = createFakeHealth({
      granted,
      sleepFilter,
      sleep: [
        night,
        // Një app tjetër: brenda së parës, dhe një që e zgjat mbarimin.
        { start: local('2026-12-10', '00:00'), end: local('2026-12-10', '05:00') },
        { start: local('2026-12-10', '05:30'), end: local('2026-12-10', '07:00') },
        // Nap i veçantë më vonë.
        { start: local('2026-12-10', '08:00'), end: local('2026-12-10', '08:30') },
      ],
    })
    await refreshHealthDays(db._health_days, plugin, { ...options, days: 1 })
    // 23:00–07:00 (480) + 08:00–08:30 (30).
    expect((await db._health_days.get('2026-12-10'))?.sleepMinutes).toBe(510)
  })

  it('seanca që mbaron para ditës ose pas saj nuk hyn', async () => {
    const db = newDb()
    const plugin = createFakeHealth({ granted, sleep: [{ start: local('2026-12-08', '22:00'), end: local('2026-12-09', '03:00') }] })
    await refreshHealthDays(db._health_days, plugin, { ...options, days: 1 })
    expect((await db._health_days.get('2026-12-10'))?.sleepMinutes).toBeUndefined()
  })
})
