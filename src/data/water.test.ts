import { waterTargetMl } from '@/nutrition/water'
import { appliedLog, applyReminderActions } from './reminder-actions'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { saveWeatherPlace } from './weather-place'
import { addWater, restoreWater, undoWater, waterDay, waterLogs, waterTime } from './water'

// Uji (V36, V2-E2-07): një gotë = 250 ml; objektivi 35 ml/kg, i rrumbullakosur në 0,25 L, +0,5 L
// në ditët e stërvitjes.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

describe('objektivi i ujit', () => {
  it('35 ml/kg në 0,25 L, +0,5 L në ditët e stërvitjes', () => {
    expect(waterTargetMl(88, 'rest')).toBe(3000)
    expect(waterTargetMl(88, 'training')).toBe(3500)
    expect(waterTargetMl(80, 'rest')).toBe(2750)
    expect(waterTargetMl(60, 'training')).toBe(2500)
  })
})

describe('uji i ditës', () => {
  async function setup() {
    const store = createLocalStore(createDatabase(`water-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-12-07', '10:00') })
    await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () =>
      at('2026-12-01', '08:00'),
    )
    return store
  }

  it('gotat mblidhen, objektivi ndjek llojin e ditës', async () => {
    const store = await setup()
    expect(await waterDay(store, '2026-12-07')).toEqual({ date: '2026-12-07', totalMl: 0, targetMl: 3500, lastId: null, weatherExtraMl: 0 })
    await addWater(store, '2026-12-07', at('2026-12-07', '09:00'))
    const second = await addWater(store, '2026-12-07', at('2026-12-07', '11:00'))
    expect(await waterDay(store, '2026-12-07')).toEqual({ date: '2026-12-07', totalMl: 500, targetMl: 3500, lastId: second, weatherExtraMl: 0 })
    expect((await waterDay(store, '2026-12-09')).targetMl).toBe(3000)
  })

  it('"Kthe mbrapsht" heq gotën e fundit', async () => {
    const store = await setup()
    const first = await addWater(store, '2026-12-07', at('2026-12-07', '09:00'))
    const second = await addWater(store, '2026-12-07', at('2026-12-07', '11:00'))
    await undoWater(store, second)
    expect(await waterDay(store, '2026-12-07')).toMatchObject({ totalMl: 250, lastId: first })
  })

  it('shtesa e motit vjen nga temperatura e ruajtur e datës, e njëjtë për çdo thirrës (V127)', async () => {
    const store = await setup()
    const place = { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' }
    await saveWeatherPlace(store, place)
    await store.saveWeatherDay({ date: '2026-12-07', maxC: 33, lat: 41.33, lon: 19.82, readAt: '2026-12-07T08:00:00.000Z' })
    expect(await waterDay(store, '2026-12-07')).toMatchObject({ targetMl: 3500 + 750, weatherExtraMl: 750 })
    // Dita tjetër pa rresht: pa shtesë; dita e kaluar mban objektivin e saj.
    expect(await waterDay(store, '2026-12-08')).toMatchObject({ weatherExtraMl: 0 })
    await store.saveWeatherDay({ date: '2026-12-06', maxC: 29, lat: 41.33, lon: 19.82, readAt: '2026-12-06T08:00:00.000Z' })
    expect((await waterDay(store, '2026-12-06')).weatherExtraMl).toBe(500)
    expect((await waterDay(store, '2026-12-07')).weatherExtraMl).toBe(750)
  })

  it('qytet tjetër (koordinata të ndryshme) ose pa qytet: pa shtesë', async () => {
    const store = await setup()
    await store.saveWeatherDay({ date: '2026-12-07', maxC: 33, lat: 41.33, lon: 19.82, readAt: '2026-12-07T08:00:00.000Z' })
    expect((await waterDay(store, '2026-12-07')).weatherExtraMl).toBe(0)
    await saveWeatherPlace(store, { name: 'Shkodër', lat: 42.07, lon: 19.51, country: 'Shqipëri' })
    expect((await waterDay(store, '2026-12-07')).weatherExtraMl).toBe(0)
  })

  it('gotat e ditës më të rejat lart; e hequra kthehet me të njëjtin rresht (V203)', async () => {
    const store = await setup()
    const first = await addWater(store, '2026-12-07', at('2026-12-07', '09:00'))
    const second = await addWater(store, '2026-12-07', at('2026-12-07', '11:00'), 330)
    expect((await waterLogs(store, '2026-12-07')).map((log) => [log.id, log.ml])).toEqual([[second, 330], [first, 250]])
    await undoWater(store, first)
    await restoreWater(store, first)
    expect((await waterLogs(store, '2026-12-07')).map((log) => log.id)).toEqual([second, first])
  })

  it('ora e një gote bie brenda ditës së ushqimit të hapur (V46): zgjimi 08:20, dita ndërron në 05:20', async () => {
    const store = await setup()
    const now = at('2026-12-07', '10:00')
    expect(await waterTime(store, '2026-12-07', now)).toBe(now)
    expect(await waterTime(store, '2026-12-05', now)).toEqual(at('2026-12-05', '10:00'))
    // Pas mesnate, e hapur dita e pardjeshme: 01:00 i përket asaj pas mesnatës së saj.
    expect(await waterTime(store, '2026-12-05', at('2026-12-07', '01:00'))).toEqual(at('2026-12-06', '01:00'))
  })

  it('një gotë nga njoftimi, e hequr te fleta, nuk kthehet kur radha zbatohet përsëri', async () => {
    const store = await setup()
    const applied = appliedLog()
    const actions = [{ id: 'tap-1', action: 'drank' as const, key: 'water|2026-12-07|', data: { date: '2026-12-07', ml: 250 } }]
    await applyReminderActions(store, actions, applied)
    await undoWater(store, (await waterLogs(store, '2026-12-07'))[0].id)
    await applyReminderActions(store, actions, applied)
    expect(await waterLogs(store, '2026-12-07')).toEqual([])
  })

  it('pa peshë, pa objektiv', async () => {
    const store = createLocalStore(createDatabase(`water-${crypto.randomUUID()}`), { userId: () => USER })
    expect((await waterDay(store, '2026-12-07')).targetMl).toBeNull()
  })
})
