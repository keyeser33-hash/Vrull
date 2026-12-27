import { compareText } from '@/lib/compare-text'
import { setsOf } from '@/program/history-index'
import { e1rm, type HistorySet } from '@/program/loads'

// Rekordi që ndahet me kartë (V232b): seti me e1RM më të lartë të ushtrimit (ose seti i dhënë, kur vjen
// nga mbyllja e një seance) dhe sa e kaloi më të mirin para seancës së tij.

export interface SharedRecord {
  weightKg: number
  reps: number
  e1rmKg: number
  /** Null kur s'ka seancë më të hershme me e1RM. */
  gainKg: number | null
  at: string
}

export function shareRecord(history: HistorySet[], exerciseId: string, setId?: string | null): SharedRecord | null {
  const sets = setsOf(history, exerciseId)
    .filter((set) => !set.isWarmup && (set.weightKg ?? 0) > 0)
    .flatMap((set) => {
      const value = e1rm(set.weightKg, set.reps, set.rir)
      return value === null ? [] : [{ set, value }]
    })
    .sort((a, b) => compareText(a.set.loggedAt, b.set.loggedAt))
  if (!sets.length) return null
  const best = sets.find((entry) => entry.set.id === setId) ?? sets.reduce((top, entry) => (entry.value > top.value ? entry : top))
  const startedAt = sets.find((entry) => entry.set.sessionId === best.set.sessionId)!.set.loggedAt
  const before = sets.filter((entry) => entry.set.sessionId !== best.set.sessionId && entry.set.loggedAt < startedAt)
  const gain = before.length ? best.value - Math.max(...before.map((entry) => entry.value)) : 0
  return { weightKg: best.set.weightKg!, reps: best.set.reps!, e1rmKg: best.value, gainKg: gain > 0 ? gain : null, at: best.set.loggedAt }
}
