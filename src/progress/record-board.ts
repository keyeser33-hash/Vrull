import { e1rm, type HistorySet } from '@/program/loads'

// Rekordet personale te Progresi (Vala 12, V153): për çdo ushtrim me peshë, tri rekordet si te faqja
// e ushtrimit te Hevy: e1RM më e lartë, pesha më e madhe dhe seti me volumin më të madh (pesha ×
// përsëritjet), secili me ditën kur u arrit për herë të parë. Pa ngrohjet; e1RM sipas §7 (Epley, 1–15).

export interface RecordMark {
  weightKg: number
  reps: number
  /** Koha e setit që e vendosi rekordin (i pari, kur një set i mëvonshëm vetëm e barazon). */
  at: string
}

export interface RecordRow {
  exerciseId: string
  name: string
  /** Null kur asnjë set nuk jep e1RM (p.sh. vetëm sete mbi 15 përsëritje). */
  e1rm: (RecordMark & { e1rmKg: number }) | null
  heaviest: RecordMark
  bestSet: RecordMark & { volumeKg: number }
  /** Rekordi më i ri nga të tre, për radhën e listës. */
  latestAt: string
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** Rekordet e çdo ushtrimi me sete pune me peshë; të fundit të rinj sipër, pastaj sipas emrit. */
export function recordBoard(history: HistorySet[], names: Record<string, string>): RecordRow[] {
  const sets = history
    .filter((set) => !set.isWarmup && (set.weightKg ?? 0) > 0 && (set.reps ?? 0) > 0)
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const rows = new Map<string, RecordRow>()
  for (const set of sets) {
    const weightKg = set.weightKg!
    const reps = set.reps!
    const mark = { weightKg, reps, at: set.loggedAt }
    const value = e1rm(weightKg, reps, set.rir)
    const volumeKg = weightKg * reps
    const row = rows.get(set.exerciseId)
    if (!row) {
      rows.set(set.exerciseId, {
        exerciseId: set.exerciseId,
        name: names[set.exerciseId] ?? set.exerciseId,
        e1rm: value === null ? null : { ...mark, e1rmKg: round1(value) },
        heaviest: mark,
        bestSet: { ...mark, volumeKg },
        latestAt: set.loggedAt,
      })
      continue
    }
    // Vetëm një vlerë më e madhe e zëvendëson rekordin: barazimi e lë datën e parë.
    if (value !== null && (row.e1rm === null || round1(value) > row.e1rm.e1rmKg)) {
      row.e1rm = { ...mark, e1rmKg: round1(value) }
      row.latestAt = set.loggedAt
    }
    if (weightKg > row.heaviest.weightKg || (weightKg === row.heaviest.weightKg && reps > row.heaviest.reps)) {
      row.heaviest = mark
      row.latestAt = set.loggedAt
    }
    if (volumeKg > row.bestSet.volumeKg) {
      row.bestSet = { ...mark, volumeKg }
      row.latestAt = set.loggedAt
    }
  }
  return [...rows.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt) || a.name.localeCompare(b.name))
}
