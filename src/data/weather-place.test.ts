import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { PENDING } from './tables'
import { parseWeatherPlace, removeWeatherPlace, saveWeatherPlace, weatherPlace } from './weather-place'

// Qyteti për motin te cilësimet e sinkronizuara (V127).
const USER = '11111111-1111-4111-8111-111111111111'
const TIRANA = { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri', admin1: 'Tirana' }

function setup() {
  const db = createDatabase(`weather-place-${crypto.randomUUID()}`)
  return { db, store: createLocalStore(db, { userId: () => USER }) }
}
const onboard = (store: ReturnType<typeof setup>['store']) =>
  completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })

describe('weather_place', () => {
  it('pa rresht cilësimesh nuk ruhet asgjë', async () => {
    const { store } = setup()
    expect(await saveWeatherPlace(store, TIRANA)).toBe(false)
    expect(await weatherPlace(store)).toBeNull()
  })

  it('ruan emrin, koordinatat dhe shtetin (jo rajonin) dhe pret dërgimin', async () => {
    const { db, store } = setup()
    await onboard(store)
    expect(await weatherPlace(store)).toBeNull()
    expect(await saveWeatherPlace(store, TIRANA)).toBe(true)
    expect(await weatherPlace(store)).toEqual({ name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
    const [row] = await db.user_settings.toArray()
    expect(row.weather_place).toEqual({ name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
    expect(row._dirty).toBe(PENDING)
  })

  it('heqja kthen null', async () => {
    const { store } = setup()
    await onboard(store)
    await saveWeatherPlace(store, TIRANA)
    await removeWeatherPlace(store)
    expect(await weatherPlace(store)).toBeNull()
  })

  it('nuk ruan vlera jashtë CHECK-ut të migrimit', async () => {
    const { store } = setup()
    await onboard(store)
    for (const bad of [{ ...TIRANA, name: '' }, { ...TIRANA, name: 'x'.repeat(81) }, { ...TIRANA, lat: 91 }, { ...TIRANA, lon: -181 }, { ...TIRANA, lat: Number.NaN }]) {
      expect(await saveWeatherPlace(store, bad)).toBe(false)
    }
    expect(await weatherPlace(store)).toBeNull()
    expect(parseWeatherPlace({ name: 'A', lat: 90, lon: -180 })).toEqual({ name: 'A', lat: 90, lon: -180, country: '' })
    expect(parseWeatherPlace('Tiranë')).toBeNull()
  })
})
