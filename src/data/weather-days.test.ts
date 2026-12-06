import { wipeLocalData } from './account'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore, WEATHER_DAYS_KEPT, WEATHER_TABLE } from './store'
import { refreshWeather, weatherExtraOn } from './weather-days'
import { saveWeatherPlace } from './weather-place'

// Moti i ruajtur sipas datës (V127): dita e motit = dita e ushqimit (V46), një thirrje në ditë, 30 minuta pa thirrje pas dështimit.
const USER = '11111111-1111-4111-8111-111111111111'
const PLACE = { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' }
const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response

function memoryStorage() {
  const map = new Map<string, string>()
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key) }
}

async function setup(now: { value: Date }) {
  const store = createLocalStore(createDatabase(`weather-${crypto.randomUUID()}`), { userId: () => USER, now: () => now.value })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2], trainingTime: '17:00', wakeTime: '07:10', sleepTime: '23:00' }, () => new Date(2026, 11, 1, 8, 0))
  await saveWeatherPlace(store, PLACE)
  return store
}

describe('refreshWeather', () => {
  it('merr ditën e ushqimit: 00:30 para orës së zgjimit kërkohet dita e djeshme', async () => {
    const now = { value: new Date(2026, 11, 7, 0, 30) }
    const store = await setup(now)
    const fetcher = vi.fn(async (_url: string) => json({ daily: { time: ['2026-12-06'], temperature_2m_max: [31] } }))
    await refreshWeather(store, memoryStorage(), fetcher)
    const url = new URL(String(fetcher.mock.calls[0][0]))
    expect(url.searchParams.get('start_date')).toBe('2026-12-06')
    expect(url.searchParams.get('end_date')).toBe('2026-12-06')
    expect(await store.weatherDay('2026-12-06')).toMatchObject({ maxC: 31, lat: 41.33, lon: 19.82 })
    expect(await store.weatherDay('2026-12-07')).toBeUndefined()
    expect(await weatherExtraOn(store, '2026-12-06')).toBe(500)
  })

  it('një thirrje në ditë; qytet tjetër ose ditë tjetër: thirrje e re; njofton dëgjuesit', async () => {
    const now = { value: new Date(2026, 11, 7, 10, 0) }
    const store = await setup(now)
    const seen: string[] = []
    store.subscribe((table) => seen.push(table))
    const fetcher = vi.fn(async (_url: string) => json({ daily: { time: ['2026-12-07'], temperature_2m_max: [30] } }))
    await refreshWeather(store, memoryStorage(), fetcher)
    await refreshWeather(store, memoryStorage(), fetcher)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(seen).toContain(WEATHER_TABLE)
    await saveWeatherPlace(store, { name: 'Shkodër', lat: 42.07, lon: 19.51, country: 'Shqipëri' })
    await refreshWeather(store, memoryStorage(), fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
    now.value = new Date(2026, 11, 8, 10, 0)
    await refreshWeather(store, memoryStorage(), async () => json({ daily: { time: ['2026-12-08'], temperature_2m_max: [12] } }))
    expect(await store.weatherDay('2026-12-08')).toMatchObject({ maxC: 12 })
    expect(await store.weatherDay('2026-12-07')).toMatchObject({ maxC: 30 })
  })

  it('pas dështimit nuk provohet për 30 minuta, pastaj provohet', async () => {
    const now = { value: new Date(2026, 11, 7, 10, 0) }
    const store = await setup(now)
    const storage = memoryStorage()
    const offline = vi.fn(async (_url: string): Promise<Response> => {
      throw new Error('offline')
    })
    await refreshWeather(store, storage, offline)
    now.value = new Date(2026, 11, 7, 10, 29)
    await refreshWeather(store, storage, offline)
    expect(offline).toHaveBeenCalledTimes(1)
    now.value = new Date(2026, 11, 7, 10, 31)
    await refreshWeather(store, storage, offline)
    expect(offline).toHaveBeenCalledTimes(2)
    expect(await store.weatherDay('2026-12-07')).toBeUndefined()
  })

  it('pa qytet: pa thirrje', async () => {
    const store = createLocalStore(createDatabase(`weather-${crypto.randomUUID()}`), { userId: () => USER })
    const fetcher = vi.fn()
    await refreshWeather(store, memoryStorage(), fetcher)
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('ruajtja', () => {
  it('fshirja e të dhënave të telefonit e pastron edhe motin', async () => {
    const db = createDatabase(`weather-${crypto.randomUUID()}`)
    await db._weather_days.put({ date: '2026-12-07', maxC: 30, lat: 1, lon: 2, readAt: '2026-12-07T08:00:00.000Z' })
    await wipeLocalData(db, async () => {})
    expect(await db._weather_days.count()).toBe(0)
  })

  it('mban vetëm 30 ditët e fundit', async () => {
    const store = await setup({ value: new Date(2026, 11, 7, 10, 0) })
    for (let day = 1; day <= 35; day += 1) {
      const date = `2026-11-${String(day).padStart(2, '0')}`
      if (day <= 30) await store.saveWeatherDay({ date, maxC: 20, lat: 1, lon: 2, readAt: `${date}T08:00:00.000Z` })
    }
    await store.saveWeatherDay({ date: '2026-12-01', maxC: 20, lat: 1, lon: 2, readAt: '2026-12-01T08:00:00.000Z' })
    await store.saveWeatherDay({ date: '2026-12-02', maxC: 20, lat: 1, lon: 2, readAt: '2026-12-02T08:00:00.000Z' })
    expect(WEATHER_DAYS_KEPT).toBe(30)
    expect(await store.weatherDay('2026-11-01')).toBeUndefined()
    expect(await store.weatherDay('2026-11-02')).toBeUndefined()
    expect(await store.weatherDay('2026-11-03')).toBeDefined()
    expect(await store.weatherDay('2026-12-02')).toBeDefined()
  })
})
