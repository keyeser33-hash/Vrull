import { useEffect, useState } from 'react'
import { store, useLocalQuery } from '@/data/app-data'
import { weatherPlace } from '@/data/weather-place'
import { safeStorage } from '@/lib/safe-storage'
import { todayWeather, weatherExtraMl } from '@/weather/weather'

/**
 * Moti i sotëm për objektivin e ujit (V127): temperatura maksimale e qytetit të zgjedhur dhe shtesa në ml.
 * Ekrani nuk pret rrjetin: deri sa vlera të vijë (ose kur nuk ka qytet, internet ose vlerë të ruajtur) shtesa është 0.
 */
export function useTodayWeather(): { maxC: number | null; extraMl: number } {
  const place = useLocalQuery(() => weatherPlace(store), [])
  const [max, setMax] = useState<{ key: string; value: number } | null>(null)
  const lat = place?.lat
  const lon = place?.lon
  const key = lat === undefined || lon === undefined ? null : `${lat},${lon}`
  useEffect(() => {
    if (lat === undefined || lon === undefined || !key) return
    let cancelled = false
    void todayWeather(safeStorage, { lat, lon }, store.now()).then((value) => {
      if (!cancelled && value !== null) setMax({ key, value })
    })
    return () => {
      cancelled = true
    }
  }, [lat, lon, key])
  const maxC = key && max?.key === key ? max.value : null
  return { maxC, extraMl: maxC === null ? 0 : weatherExtraMl(maxC) }
}
