import { localDate } from '@/lib/calendar'
import { GLASS_ML } from '@/nutrition/water'

// Moti pa UI (V127, SPEC §0.3n; docs/research/uji-moti.md): Open-Meteo (falas jo-komercial, pa çelës, CC BY 4.0)
// për kërkimin e qytetit dhe temperaturën maksimale të ditës, dhe shtesa e ujit sipas rregullit të dokumentuar.
// Asnjë ekran nuk pret rrjetin: çdo gabim kthen null, kurrë përjashtim.

export interface Place {
  name: string
  lat: number
  lon: number
  country: string
  admin1: string
}

export type Fetcher = (url: string) => Promise<Response>

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const STORAGE_KEY = 'th-weather'

/** Rregulli i shtesës (docs/research/uji-moti.md §3): pa shtesë deri në 25 °C, pastaj 100 ml për gradë, kufi sipër 1 000 ml. */
export const WEATHER_THRESHOLD_C = 25
export const WEATHER_ML_PER_DEGREE = 100
export const WEATHER_MAX_EXTRA_ML = 1000

/** Shtesa e ujit nga vapa, në ml, e rrumbullakosur në gota 250 ml. */
export function weatherExtraMl(maxTempC: number): number {
  if (!Number.isFinite(maxTempC) || maxTempC <= WEATHER_THRESHOLD_C) return 0
  const raw = (maxTempC - WEATHER_THRESHOLD_C) * WEATHER_ML_PER_DEGREE
  return Math.min(WEATHER_MAX_EXTRA_ML, Math.round(raw / GLASS_ML) * GLASS_ML)
}

const defaultFetcher: Fetcher = (url) => fetch(url)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Qytetet që përputhen me kërkimin (deri në 5), ose null kur rrjeti ose përgjigja dështon. */
export async function searchPlaces(query: string, lang: 'sq' | 'en', fetcher: Fetcher = defaultFetcher): Promise<Place[] | null> {
  const name = query.trim()
  if (name.length < 2) return []
  try {
    const url = `${GEOCODING}?${new URLSearchParams({ name, count: '5', language: lang, format: 'json' })}`
    const response = await fetcher(url)
    if (!response.ok) return null
    const body: unknown = await response.json()
    const results = (body as { results?: unknown } | null)?.results
    if (results === undefined) return []
    if (!Array.isArray(results)) return []
    const places: Place[] = []
    for (const row of results as Record<string, unknown>[]) {
      const placeName = text(row?.name).trim()
      const lat = row?.latitude
      const lon = row?.longitude
      if (placeName === '' || placeName.length > 80 || !isNumber(lat) || !isNumber(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
      places.push({ name: placeName, lat, lon, country: text(row.country), admin1: text(row.admin1) })
    }
    return places
  } catch {
    return null
  }
}

/** Temperatura maksimale e datës (°C) për qytetin, ose null. */
export async function fetchMaxTemperature(place: Pick<Place, 'lat' | 'lon'>, date: string, fetcher: Fetcher = defaultFetcher): Promise<number | null> {
  try {
    const params = new URLSearchParams({
      latitude: String(place.lat),
      longitude: String(place.lon),
      daily: 'temperature_2m_max',
      timezone: 'auto',
      forecast_days: '1',
    })
    const response = await fetcher(`${FORECAST}?${params}`)
    if (!response.ok) return null
    const daily = ((await response.json()) as { daily?: { time?: unknown; temperature_2m_max?: unknown } } | null)?.daily
    if (!daily || !Array.isArray(daily.time) || !Array.isArray(daily.temperature_2m_max)) return null
    const index = daily.time.indexOf(date)
    const value = index < 0 ? null : daily.temperature_2m_max[index]
    return isNumber(value) ? value : null
  } catch {
    return null
  }
}

interface Saved {
  date: string
  lat: number
  lon: number
  max: number
}

type WeatherStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function readSaved(storage: WeatherStorage): Saved | null {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as Partial<Saved> | null
    return value && typeof value.date === 'string' && isNumber(value.lat) && isNumber(value.lon) && isNumber(value.max) ? (value as Saved) : null
  } catch {
    return null
  }
}

/**
 * Temperatura maksimale e sotme e qytetit: një thirrje në ditë (ruhet në telefon sipas ditës dhe koordinatave);
 * pa internet vlera e ruajtur e ditës, ose null. Pa qytet: null, pa thirrje.
 */
export async function todayWeather(storage: WeatherStorage, place: Pick<Place, 'lat' | 'lon'> | null, now: Date, fetcher: Fetcher = defaultFetcher): Promise<number | null> {
  if (!place) return null
  const date = localDate(now)
  const saved = readSaved(storage)
  if (saved && saved.date === date && saved.lat === place.lat && saved.lon === place.lon) return saved.max
  const max = await fetchMaxTemperature(place, date, fetcher)
  if (max === null) return null
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ date, lat: place.lat, lon: place.lon, max } satisfies Saved))
  } catch {
    // Vlera vlen për këtë thirrje edhe kur nuk ruhet.
  }
  return max
}

/** Heq vlerën e ruajtur (kur hiqet qyteti). */
export function clearSavedWeather(storage: WeatherStorage) {
  storage.removeItem(STORAGE_KEY)
}
