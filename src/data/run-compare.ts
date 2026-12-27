import { localDay } from '@/lib/calendar'
import { mainLifts } from '@/progress/main-lifts'
import { compareRuns, type RunCompare, type RunLift, type RunSession, weekKey } from '@/progress/run-compare'
import { adaptedSessions } from './session-adapt'
import { lighterSessions } from './lighter-day'
import { liftCandidates } from './progress'
import type { LocalStore } from './store'
import { type programView, trainingHistory } from './training'

// Xhiroja e kaluar kundrejt kësaj (V239): leximet për `progress/run-compare.ts`. Vetëm nga xhiroja e dytë.

export interface RunComparison extends RunCompare {
  lifts: (RunLift & { blockName: string })[]
}

type View = NonNullable<Awaited<ReturnType<typeof programView>>>

/** Xhiroja `run` kundrejt asaj para saj, në gjithë programin ose vetëm në një bllok. */
export async function runComparison(store: LocalStore, view: View, run: number, blockId?: string): Promise<RunComparison | null> {
  if (run < 2) return null
  const [rows, history, lighter, adapted, exercises] = await Promise.all([
    store.where('workout_sessions', 'program_id', view.programId),
    trainingHistory(store),
    lighterSessions(store),
    adaptedSessions(store),
    store.all('exercises'),
  ])
  const own = rows.filter((row) => Number(row.run ?? 1) === run || Number(row.run ?? 1) === run - 1)
  const sessions = own.map(
    (row): RunSession => ({ id: row.id, run: Number(row.run ?? 1), blockId: String(row.block_id), week: Number(row.week ?? 1), status: String(row.status), lighter: lighter.has(row.id), light: adapted.get(row.id) }),
  )
  const ids = new Set(own.map((row) => row.id))
  const sets = history.sets.filter((set) => ids.has(set.sessionId))
  // Ushtrimet kryesore të asaj kohe, jo të sotmes: një xhiro e vjetër ka të sajat.
  const until = own.filter((row) => Number(row.run ?? 1) === run).map((row) => localDay(String(row.date))).sort().at(-1)
  if (!until) return null
  const weeks = view.overview.weeks.filter((week) => !blockId || week.blockId === blockId)
  const current = view.overview.weeks[view.overview.currentWeek]
  const result = compareRuns({
    run,
    sessions,
    sets,
    lifts: mainLifts(liftCandidates(exercises, sets), until),
    names: new Map(exercises.map((row) => [row.id, String(row.name ?? '')])),
    order: weeks.map((week) => weekKey(week.blockId, week.week)),
    open: !view.pointer.completed && run === view.pointer.run ? weekKey(current.blockId, current.week) : null,
  })
  if (!result) return null
  return { ...result, lifts: result.lifts.map((lift) => ({ ...lift, blockName: weeks.find((week) => week.blockId === lift.blockId)!.blockName })) }
}
