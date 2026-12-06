import type { Place } from '@/weather/weather'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Qyteti për motin (V127): `user_settings.weather_place` (jsonb { name, lat, lon, country }), sinkronizohet. Pa rresht
// cilësimesh (para hapave të parë) nuk ruhet asgjë. Vlerat brenda CHECK-ut të migrimit: emri 1–80, lat ±90, lon ±180.
// Rajoni (`admin1`) nuk ruhet: vetëm emri dhe koordinatat.

export type SavedPlace = Pick<Place, 'name' | 'lat' | 'lon' | 'country'>

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** Vlera e ruajtur nëse është e vlefshme sipas CHECK-ut, ndryshe null. */
export function parseWeatherPlace(value: unknown): SavedPlace | null {
  if (!value || typeof value !== 'object') return null
  const { name, lat, lon, country } = value as Record<string, unknown>
  if (typeof name !== 'string' || name.length < 1 || name.length > 80) return null
  if (!finite(lat) || !finite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { name, lat, lon, country: typeof country === 'string' ? country : '' }
}

export async function weatherPlace(store: LocalStore): Promise<SavedPlace | null> {
  return parseWeatherPlace((await settingsRow(store))?.weather_place)
}

/** Ruan qytetin e zgjedhur; false kur nuk ka rresht ose qyteti nuk është i vlefshëm. */
export async function saveWeatherPlace(store: LocalStore, place: Place | SavedPlace): Promise<boolean> {
  const value = parseWeatherPlace({ name: place.name, lat: place.lat, lon: place.lon, country: place.country })
  const row = await settingsRow(store)
  if (!row || !value) return false
  await store.put('user_settings', { id: row.id, weather_place: value })
  return true
}

export async function removeWeatherPlace(store: LocalStore): Promise<void> {
  const row = await settingsRow(store)
  if (row && row.weather_place !== null && row.weather_place !== undefined) await store.put('user_settings', { id: row.id, weather_place: null })
}
