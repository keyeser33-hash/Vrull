import { type Fetcher, fetchMaxTemperature, markWeatherFailed, weatherExtraMl, weatherRetryAllowed } from '@/weather/weather'
import { currentFoodDate } from './nutrition'
import type { LocalStore } from './store'
import { weatherPlace } from './weather-place'

// Temperatura e ditës për ujin (V127): `_weather_days` (vetëm në telefon, sipas datës), që objektivi i ujit i një dite të jetë
// i njëjtë kudo (Sot, Ushqimi, qëllimet, arritjet, raporti, rikujtuesit) dhe ditët e kaluara të mbajnë atë që kishin.

export interface DayWeather {
  maxC: number
  extraMl: number
}

type WeatherStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Moti i ruajtur i një dite, vetëm kur koordinatat përputhen me qytetin e tanishëm; pa rrjet. Ndryshe null. */
export async function weatherOn(store: LocalStore, date: string): Promise<DayWeather | null> {
  const [place, row] = await Promise.all([weatherPlace(store), store.weatherDay(date)])
  if (!place || !row || row.lat !== place.lat || row.lon !== place.lon) return null
  return { maxC: row.maxC, extraMl: weatherExtraMl(row.maxC) }
}

/** Shtesa e ujit (ml) e një dite: 0 pa qytet, pa temperaturë të ruajtur ose pa vapë. */
export async function weatherExtraOn(store: LocalStore, date: string): Promise<number> {
  return (await weatherOn(store, date))?.extraMl ?? 0
}

/**
 * Merr temperaturën e ditës së ushqimit të sotme (V46: para orës së zgjimit është dita e djeshme) dhe e ruan. Një thirrje në
 * ditë; pas një dështimi nuk provohet për 30 minuta. Nuk hedh gabim dhe asgjë nuk e pret.
 */
export async function refreshWeather(store: LocalStore, storage: WeatherStorage, fetcher?: Fetcher): Promise<void> {
  try {
    const place = await weatherPlace(store)
    if (!place) return
    const now = store.now()
    const date = await currentFoodDate(store, now)
    const saved = await store.weatherDay(date)
    if (saved && saved.lat === place.lat && saved.lon === place.lon) return
    if (!weatherRetryAllowed(storage, now.getTime())) return
    const maxC = await fetchMaxTemperature(place, date, fetcher)
    if (maxC === null) {
      markWeatherFailed(storage, now.getTime())
      return
    }
    await store.saveWeatherDay({ date, maxC, lat: place.lat, lon: place.lon, readAt: now.toISOString() })
  } catch {
    // Pa shtesë deri herën tjetër.
  }
}
