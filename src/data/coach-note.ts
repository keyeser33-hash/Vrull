import { planSession } from '@/program/engine'
import type { SessionPlan, Target } from '@/program/types'
import { type CoachProgress, nextLift, nextOccurrence, sessionProgress } from '@/progress/coach-note'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { activeProgram, programModel, trainingHistory } from './training'
import { workoutWeights } from './week-weights'

// Shënimi i trajnerit te mbyllja e seancës (V158, SPEC §0.3v): rregullat jetojnë te `progress/coach-note.ts`;
// ky modul lexon historinë e seancave të mbyllura dhe peshën e herës tjetër nga i njëjti burim si Sot,
// seanca dhe Programi (`workoutWeights`). Pa rrjet dhe pa AI.

export interface CoachNote {
  /** Rreshti i parë me emrin e ushtrimit (anglisht); null kur asnjë ushtrim s'ka herë të kaluar me peshë. */
  progress: (CoachProgress & { exerciseName: string | null }) | null
  /** "Herën tjetër: Squat 65 kg × 10–12"; null pa propozim, pas fundit të programit ose kur dita u bë sërish. */
  next: { exerciseName: string; weightKg: number; target: Target } | null
}

/** Shënimi i një seance të mbyllur; null kur seanca s'është e mbyllur ose s'ka asnjë nga dy rreshtat. */
export async function sessionCoachNote(store: LocalStore, sessionId: string): Promise<CoachNote | null> {
  const session = await store.get('workout_sessions', sessionId)
  if (!session || session.status !== 'completed') return null
  const [history, sessions, exercises] = await Promise.all([trainingHistory(store), store.all('workout_sessions'), store.all('exercises')])
  const names = new Map(exercises.map((row) => [row.id, String(row.name)]))
  // Herën e kaluar: vetëm seancat e mbyllura (një e kapërcyer ose e hapur nuk është "herë").
  const completed = new Set(sessions.filter((row) => row.status === 'completed').map((row) => row.id))
  const progress = sessionProgress(
    history.sets.filter((set) => completed.has(set.sessionId)),
    sessionId,
    await setRanges(store, sessions),
  )
  const preferred = progress && 'exerciseId' in progress ? progress.exerciseId : null
  const next = await nextTime(store, session, sessions, preferred)
  if (!progress && !next) return null
  return {
    progress: progress ? { ...progress, exerciseName: 'exerciseId' in progress ? (names.get(progress.exerciseId) ?? null) : null } : null,
    next: next ? { exerciseName: names.get(next.exerciseId) ?? '', weightKg: next.weightKg, target: next.target } : null,
  }
}

/**
 * Intervali i slotit ku u bë çdo set (V169c), nga plani i javës së seancës së vet; bosh kur s'dihet (seancë
 * pa program ose slot i hequr). Plani lexohet një herë për çdo (bllok, javë, ditë).
 */
async function setRanges(store: LocalStore, sessions: LocalRow[]) {
  const rows = await store.all('set_logs')
  const programIds = [...new Set(sessions.flatMap((row) => (row.program_id ? [String(row.program_id)] : [])))]
  const models = new Map(await Promise.all(programIds.map(async (id) => [id, await programModel(store, id)] as const)))
  const bySession = new Map(sessions.map((row) => [row.id, row]))
  const plans = new Map<string, SessionPlan | null>()
  const planOf = (session: LocalRow) => {
    const engine = models.get(String(session.program_id))?.engine
    if (!engine?.blocks.some((block) => block.id === session.block_id) || !engine.days.some((day) => day.id === session.day_id)) return null
    const key = `${session.block_id}|${session.week}|${session.day_id}`
    const plan = plans.get(key) ?? planSession(engine, { run: 1, blockId: String(session.block_id), week: Number(session.week ?? 1), dayId: String(session.day_id), completed: false })
    plans.set(key, plan)
    return plan
  }
  const ranges = new Map<string, string>()
  for (const set of rows) {
    const session = bySession.get(String(set.session_id))
    const slots = session ? planOf(session)?.slots : undefined
    const target = (slots?.find((slot) => slot.slotId === set.slot_id) ?? slots?.find((slot) => slot.exerciseId === set.exercise_id))?.target
    if (target?.kind === 'reps') ranges.set(set.id, `${target.min}-${target.max}`)
    else if (target && target.kind !== 'timed') ranges.set(set.id, String(target.reps))
  }
  return (set: { id: string }) => ranges.get(set.id) ?? ''
}

/**
 * Herën tjetër që vjen dita e kësaj seance, te programi aktiv: pesha e javës së asaj stërvitjeje. Null kur
 * seanca s'është e programit aktiv, kur programi mbaron pa e sjellë sërish ditën, ose kur ajo stërvitje
 * është nisur ose bërë tashmë (shënimi i një seance të vjetër nuk flet për të ardhmen që kaloi).
 */
async function nextTime(store: LocalStore, session: LocalRow, sessions: LocalRow[], preferred: string | null) {
  if (!session.program_id || !session.block_id || !session.day_id) return null
  const loaded = await activeProgram(store)
  if (!loaded || loaded.row.id !== session.program_id) return null
  const run = Number(session.run ?? 1)
  const next = nextOccurrence(loaded.engine, { run, blockId: String(session.block_id), week: Number(session.week ?? 1), dayId: String(session.day_id), completed: false })
  if (!next) return null
  const done = sessions.some(
    (row) =>
      row.program_id === session.program_id &&
      Number(row.run ?? 1) === run &&
      row.block_id === next.blockId &&
      Number(row.week ?? 1) === next.week &&
      row.day_id === next.dayId &&
      (row.status === 'completed' || row.status === 'in_progress'),
  )
  if (done) return null
  const weights = await workoutWeights(store, { blockId: next.blockId, week: next.week, dayId: next.dayId })
  const plan = planSession(loaded.engine, next)
  return nextLift(
    plan.slots.flatMap((slot) => {
      const row = weights.get(slot.slotId)
      return row ? [{ exerciseId: row.exerciseId, weightKg: row.weightKg, target: row.target }] : []
    }),
    preferred,
  )
}
