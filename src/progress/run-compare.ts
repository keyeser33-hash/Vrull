import { e1rm, type HistorySet } from '@/program/loads'
import { volumeKg } from './close-stats'

// Krahasimi me xhiron e mëparshme (V239), pa UI dhe pa bazë: vetëm javët (blloku dhe java) që kanë një stërvitje të
// mbyllur te të dyja xhirot. Një javë që e ka njëra xhiro nuk del si zero, por lihet jashtë. Ushtrimet njihen nga id-ja.

export interface RunSession {
  id: string
  run: number
  blockId: string
  week: number
  status: string
  /** Seanca më e lehtë (V50): nuk mat forcën. */
  lighter?: boolean
  /** Ushtrimet me intervalin e lehtë të një përshtatjeje (V181). */
  light?: ReadonlySet<string>
}

export interface RunLift {
  exerciseId: string
  name: string
  blockId: string
  week: number
  /** Seti më i fortë i asaj jave, te xhiroja e mëparshme dhe te kjo. */
  from: { weightKg: number; reps: number }
  to: { weightKg: number; reps: number }
  fromKg: number
  toKg: number
}

export interface RunCompare {
  previousRun: number
  /** Null kur e vetmja javë e përbashkët është ende e hapur. */
  totals: { weeks: number; done: { before: number; now: number }; volumeKg: { before: number; now: number } } | null
  lifts: RunLift[]
}

export interface RunCompareInput {
  /** Xhiroja që shfaqet; krahasohet me atë para saj. */
  run: number
  sessions: readonly RunSession[]
  sets: readonly HistorySet[]
  /** Ushtrimet kryesore, me radhën e tyre. */
  lifts: readonly string[]
  names: ReadonlyMap<string, string>
  /** Javët e programit me radhë, "blockId|week". */
  order: readonly string[]
  /** Java e hapur e xhiros që shfaqet: e papërfunduar, ndaj jashtë shumave. */
  open: string | null
}

export const weekKey = (blockId: string, week: number) => `${blockId}|${week}`

export function compareRuns({ run, sessions, sets, lifts, names, order, open }: RunCompareInput): RunCompare | null {
  if (run < 2) return null
  const completed = sessions.filter((session) => session.status === 'completed' && (session.run === run || session.run === run - 1))
  const weeksOf = (of: number) => new Set(completed.filter((session) => session.run === of).map((session) => weekKey(session.blockId, session.week)))
  const before = weeksOf(run - 1)
  const now = weeksOf(run)
  const shared = order.filter((key) => before.has(key) && now.has(key))
  if (shared.length === 0) return null

  const bySession = new Map<string, HistorySet[]>()
  for (const set of sets) bySession.set(set.sessionId, [...(bySession.get(set.sessionId) ?? []), set])
  const inWeek = (of: number, key: string) => completed.filter((session) => session.run === of && weekKey(session.blockId, session.week) === key)

  const closed = shared.filter((key) => key !== open)
  const totalOf = (of: number) => {
    const own = closed.flatMap((key) => inWeek(of, key))
    return { done: own.length, volume: volumeKg(own.flatMap((session) => bySession.get(session.id) ?? []).map((set) => ({ ...set, seconds: set.seconds ?? null }))) }
  }
  const [a, b] = [totalOf(run - 1), totalOf(run)]
  const totals = closed.length ? { weeks: closed.length, done: { before: a.done, now: b.done }, volumeKg: { before: a.volume, now: b.volume } } : null

  const best = (of: number, key: string, exerciseId: string) => {
    let top: { weightKg: number; reps: number; value: number } | null = null
    for (const session of inWeek(of, key)) {
      if (session.lighter || session.light?.has(exerciseId)) continue
      for (const set of bySession.get(session.id) ?? []) {
        if (set.exerciseId !== exerciseId || set.isWarmup) continue
        const value = e1rm(set.weightKg, set.reps, set.rir)
        if (value !== null && (!top || value > top.value)) top = { weightKg: set.weightKg!, reps: set.reps!, value }
      }
    }
    return top
  }
  const found = lifts.flatMap((exerciseId): RunLift[] => {
    const name = names.get(exerciseId)
    if (!name) return []
    // E fundit sipas programit: aty ku përdoruesi është tani.
    for (const key of [...shared].reverse()) {
      const from = best(run - 1, key, exerciseId)
      const to = best(run, key, exerciseId)
      if (!from || !to) continue
      const [blockId, week] = key.split('|')
      return [{ exerciseId, name, blockId, week: Number(week), from: { weightKg: from.weightKg, reps: from.reps }, to: { weightKg: to.weightKg, reps: to.reps }, fromKg: from.value, toKg: to.value }]
    }
    return []
  })
  return totals || found.length ? { previousRun: run - 1, totals, lifts: found } : null
}
