import { useEffect, useState } from 'react'
import { store } from '@/data/app-data'
import { RACE_SEEN_KEY, raceStart, seenAfter } from '@/friends/race'

/**
 * Nga ku niset secili; undefined derisa të lexohet telefoni. Vendet ruhen vetëm nga java e lexuar tani nga serveri, që
 * një kopje e vjetër të mos i kthejë pas.
 */
export function useRaceStart(week: string, rows: { userId: string; count: number }[], live: boolean) {
  const [seen, setSeen] = useState<unknown>(undefined)
  useEffect(() => {
    let cancelled = false
    void store.readDevice(RACE_SEEN_KEY).then((value) => {
      if (!cancelled) setSeen(value ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [])
  const next = JSON.stringify(seenAfter(week, rows))
  const read = seen !== undefined
  useEffect(() => {
    if (read && live && rows.length > 1) void store.writeDevice(RACE_SEEN_KEY, JSON.parse(next))
  }, [read, live, next, rows.length])
  return seen === undefined ? undefined : (userId: string, count: number) => raceStart(seen, week, userId, count)
}
