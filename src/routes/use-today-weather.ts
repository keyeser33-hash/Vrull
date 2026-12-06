import { useEffect } from 'react'
import { store, useLocalQuery } from '@/data/app-data'
import { type DayWeather, refreshWeather, weatherOn } from '@/data/weather-days'
import { weatherPlace } from '@/data/weather-place'
import { safeStorage } from '@/lib/safe-storage'

/**
 * Moti i ditës për objektivin e ujit (V127): temperatura e ruajtur te telefoni (`_weather_days`); kur vjen nga rrjeti,
 * leximi rillogaritet vetë. Ekrani nuk pret rrjetin: pa qytet, internet ose vlerë të ruajtur shtesa është 0.
 */
export function useTodayWeather(date: string): { maxC: number | null; extraMl: number } {
  const place = useLocalQuery(() => weatherPlace(store), [])
  const key = place ? `${place.lat},${place.lon}` : null
  useEffect(() => {
    if (key) void refreshWeather(store, safeStorage)
  }, [key, date])
  const day: DayWeather | null | undefined = useLocalQuery(() => weatherOn(store, date), [date])
  return { maxC: day?.maxC ?? null, extraMl: day?.extraMl ?? 0 }
}
