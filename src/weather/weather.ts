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

export type Fetcher = (url: string, signal?: AbortSignal) => Promise<Response>

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
/** Afati i çdo thirrjeje drejt Open-Meteo-s; pas tij ekrani vazhdon pa shtesë. */
export const FETCH_TIMEOUT_MS = 8000
/** Pas një dështimi nuk provohet përsëri për 30 minuta. */
export const RETRY_AFTER_MS = 30 * 60 * 1000
const STORAGE_KEY = 'th-weather'
const FAILED_KEY = 'th-weather-failed'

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

const defaultFetcher: Fetcher = (url, signal) => fetch(url, { signal })

/**
 * Një thirrje me afat (AbortController + setTimeout): kur afati mbaron, thirrja ndërpritet dhe rezultati është një gabim, edhe
 * kur `fetcher` nuk e respekton sinjalin. `run` përfshin leximin e trupit, që edhe ai të mos varet pa fund.
 */
async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms = FETCH_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('timeout'))
    }, ms)
  })
  try {
    return await Promise.race([run(controller.signal), expired])
  } finally {
    clearTimeout(timer)
  }
}
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Qytetet që përputhen me kërkimin (deri në 5), ose null kur rrjeti ose përgjigja dështon. */
export async function searchPlaces(query: string, lang: 'sq' | 'en', fetcher: Fetcher = defaultFetcher): Promise<Place[] | null> {
  const name = query.trim()
  if (name.length < 2) return []
  try {
    const url = `${GEOCODING}?${new URLSearchParams({ name, count: '5', language: lang, format: 'json' })}`
    const body = await withTimeout(async (signal) => {
      const response = await fetcher(url, signal)
      return response.ok ? ((await response.json()) as unknown) : undefined
    })
    if (body === undefined) return null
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

/**
 * Temperatura maksimale e datës (°C) për qytetin, ose null. Data është dita e ushqimit (V46), kërkohet vetë (`start_date` =
 * `end_date`), me `timezone=auto`; vlera merret me `time.indexOf(date)`, ose `time[0]` kur përgjigja ka vetëm një ditë (qytet
 * në zonë tjetër kohore).
 */
export async function fetchMaxTemperature(place: Pick<Place, 'lat' | 'lon'>, date: string, fetcher: Fetcher = defaultFetcher): Promise<number | null> {
  try {
    const params = new URLSearchParams({
      latitude: String(place.lat),
      longitude: String(place.lon),
      daily: 'temperature_2m_max',
      timezone: 'auto',
      start_date: date,
      end_date: date,
    })
    const body = await withTimeout(async (signal) => {
      const response = await fetcher(`${FORECAST}?${params}`, signal)
      return response.ok ? ((await response.json()) as unknown) : undefined
    })
    const daily = (body as { daily?: { time?: unknown; temperature_2m_max?: unknown } } | null | undefined)?.daily
    if (!daily || !Array.isArray(daily.time) || !Array.isArray(daily.temperature_2m_max)) return null
    const index = daily.time.indexOf(date)
    const value = index >= 0 ? daily.temperature_2m_max[index] : daily.time.length === 1 ? daily.temperature_2m_max[0] : null
    return isNumber(value) ? value : null
  } catch {
    return null
  }
}

type WeatherStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** A lejohet një thirrje e re: jo brenda 30 minutave nga dështimi i fundit. */
export function weatherRetryAllowed(storage: WeatherStorage, nowMs: number): boolean {
  try {
    const failedAt = Number(storage.getItem(FAILED_KEY))
    return !Number.isFinite(failedAt) || failedAt <= 0 || nowMs < failedAt || nowMs - failedAt >= RETRY_AFTER_MS
  } catch {
    return true
  }
}

/** Shënon dështimin e fundit të rrjetit. */
export function markWeatherFailed(storage: WeatherStorage, nowMs: number) {
  try {
    storage.setItem(FAILED_KEY, String(nowMs))
  } catch {
    // Pa shenjë, thirrja riprovohet herën tjetër; ekrani nuk pret.
  }
}

/** Heq shenjën e dështimit (kur ndërrohet ose hiqet qyteti) dhe vlerën e vjetër të ruajtur te localStorage (para V127 temperatura rrinte atje). */
export function clearSavedWeather(storage: WeatherStorage) {
  try {
    storage.removeItem(FAILED_KEY)
    storage.removeItem(STORAGE_KEY)
  } catch {
    // Asgjë për të pastruar.
  }
}
