import { localDay } from '@/lib/calendar'
import { e1rm, type HistorySet } from '@/program/loads'
import type { Point } from './metrics'
import type { StrengthPair } from './strength-trend'

// Forca (SPEC §8, TH-13): e1RM më i mirë i çdo dite për ushtrim. Setet e ngrohjes nuk numërohen.

const round1 = (value: number) => Math.round(value * 10) / 10

export function e1rmSeries(sets: HistorySet[], exerciseId: string): Point[] {
  const best = new Map<string, number>()
  for (const set of sets) {
    if (set.exerciseId !== exerciseId || set.isWarmup) continue
    const value = e1rm(set.weightKg, set.reps, set.rir)
    if (value === null) continue
    const date = localDay(set.loggedAt)
    best.set(date, Math.max(best.get(date) ?? 0, value))
  }
  return [...best.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value: round1(value) }))
}

export interface StrengthRow {
  exerciseId: string
  name: string
  /** Me një çift të krahasueshëm, hera e re e tij; përndryshe vlera e fundit. */
  latest: Point
  change: { from: Point; delta: number } | null
  points: number
  /** Dita e parë me e1RM. */
  first: string
}

/** `changes`: herët që krahasohen (V218b), një për ushtrim; pa to rreshti nuk ka ndryshim. */
export function strengthSummary(sets: HistorySet[], names: Record<string, string>, changes: ReadonlyMap<string, StrengthPair> = new Map()): StrengthRow[] {
  const ids = [...new Set(sets.map((set) => set.exerciseId))]
  return ids
    .flatMap((exerciseId) => {
      const series = e1rmSeries(sets, exerciseId)
      const latest = series.at(-1)
      if (!latest) return []
      return [{ exerciseId, name: names[exerciseId] ?? 'Ushtrim', latest, change: null as StrengthRow['change'], points: series.length, first: series[0].date }]
    })
    .sort((a, b) => b.latest.date.localeCompare(a.latest.date) || a.name.localeCompare(b.name))
    .map((row) => {
      const pair = changes.get(row.exerciseId)
      return pair ? { ...row, latest: pair.to, change: { from: pair.from, delta: round1(pair.to.value - pair.from.value) } } : row
    })
}

/**
 * Rreshtat që tregon Forca: ata me synim të parët (V186d), pastaj më të fundit. Ata që kanë ngecur (V188) nuk mbeten jashtë
 * kufirit, por rrinë në radhën e vet.
 */
export function strengthShown<T extends { exerciseId: string }>(rows: readonly T[], pinned: { goals: ReadonlySet<string>; stalled: ReadonlySet<string> }, limit: number): T[] {
  const goals = rows.filter((row) => pinned.goals.has(row.exerciseId))
  const others = rows.filter((row) => !pinned.goals.has(row.exerciseId))
  const isStalled = (row: T) => pinned.stalled.has(row.exerciseId)
  const kept = new Set([...others.filter(isStalled), ...others.filter((row) => !isStalled(row))].slice(0, Math.max(0, limit - goals.length)))
  return [...goals.slice(0, limit), ...others.filter((row) => kept.has(row))]
}
