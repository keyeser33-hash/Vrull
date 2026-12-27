// Gara e javës (V238), pa UI: ku rri rrethi te korsia dhe nga ku niset, sipas asaj që u pa herën e fundit në këtë telefon.

/** Çelësi i telefonit (`writeDevice`): vendet e para herën e fundit. */
export const RACE_SEEN_KEY = 'friends_race_seen'

export interface RaceSeen {
  /** Java dhe lloji i sfidës: një javë a sfidë tjetër nis nga fillimi. */
  week: string
  counts: Record<string, number>
}

export const raceValue = (count: number, target: number) => Math.min(1, Math.max(0, target > 0 ? count / target : 0))

/** Numri nga niset rrethi: ai që u pa, kurrë më shumë se i tanishmi (rrethi nuk kthehet mbrapsht). */
export function raceStart(seen: unknown, week: string, userId: string, count: number): number {
  const stored = seen as Partial<RaceSeen> | null | undefined
  const before = stored?.week === week ? (stored.counts as Record<string, unknown> | undefined)?.[userId] : undefined
  return typeof before === 'number' ? Math.min(before, count) : 0
}

export const seenAfter = (week: string, rows: readonly { userId: string; count: number }[]): RaceSeen => ({ week, counts: Object.fromEntries(rows.map((row) => [row.userId, row.count])) })
