import { localDate, shiftDate } from '@/lib/calendar'
import type { HistorySet } from '@/program/loads'
import { type ExerciseGoal, goalReached, type GoalStatus, goalStatus, normalGoal } from '@/progress/exercise-goal'
import { countedSessions, exposures, pairedChange, type Stall, stall, type StrengthPair, type StrengthRate, strengthRate } from '@/progress/strength-trend'
import { lighterSessions } from './lighter-day'
import { adaptedSessions } from './session-adapt'
import { daySessions } from './session-days'
import { setRanges } from './set-ranges'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { readTargetsProfile } from './targets-profile'
import { readTrainingProfile } from './training-profile'
import { trainingHistory } from './training'

// Synimet për ushtrimet (V186), ritmi (V187) dhe ngecja (V188) mbi bazën. Një synim është një çelës te
// `user_settings.reminders` (`goal:<uuid>`): bashkimi i dy telefonave punon sipas çelësit të nivelit të parë (V119), ndaj dy
// synime të vendosura pa rrjet mbeten të dyja. Ushtrimi rri te vlera, jo te çelësi, që rikthimi te një llogari tjetër ta gjejë.

const PREFIX = 'goal:'

const goalEntries = (reminders: unknown) =>
  Object.entries(reminders && typeof reminders === 'object' ? reminders : {}).flatMap(([key, value]) => {
    const goal = key.startsWith(PREFIX) ? normalGoal(value) : null
    return goal ? [{ key, goal }] : []
  })

/** Nga një synim për ushtrim: dy të vendosur në dy telefona lexohen si më i riu, njësoj te të dy. */
async function storedGoals(store: LocalStore): Promise<Map<string, { key: string; goal: ExerciseGoal }>> {
  const entries = goalEntries((await settingsRow(store))?.reminders)
  entries.sort((a, b) => a.goal.createdOn.localeCompare(b.goal.createdOn) || a.key.localeCompare(b.key))
  return new Map(entries.map((entry) => [entry.goal.exerciseId, entry]))
}

export interface NewGoal {
  exerciseId: string
  kg: number
  reps: number
  by: string
}

/**
 * Vendos ose ndryshon synimin e një ushtrimi. Kur ndryshon vetëm data e një synimi ende të hapur, dita e vendosjes mbetet;
 * përndryshe nis nga sot, ose nga dita e seancës së hapur kur ajo nisi para mesnatës: setet e saj mbajnë atë datë.
 */
export async function saveExerciseGoal(store: LocalStore, { exerciseId, kg, reps, by }: NewGoal) {
  const row = await settingsRow(store)
  if (!row) return
  const current = (await storedGoals(store)).get(exerciseId)
  const same = current && current.goal.kg === kg && current.goal.reps === reps
  const reached = same && goalReached(current.goal, (await trainingHistory(store)).sets, (await completedSessions(store)).dates)
  const createdOn = same && !reached ? current.goal.createdOn : await trainingDay(store)
  const key = current?.key ?? `${PREFIX}${crypto.randomUUID()}`
  await store.patchKeys('user_settings', row.id, 'reminders', (reminders) => ({ ...without(reminders, exerciseId), [key]: { kind: 'lift', exerciseId, kg, reps, by, createdOn } }))
}

export async function removeExerciseGoal(store: LocalStore, exerciseId: string) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', (reminders) => without(reminders, exerciseId))
}

const without = (reminders: unknown, exerciseId: string) =>
  Object.fromEntries(goalEntries(reminders).flatMap(({ key, goal }) => (goal.exerciseId === exerciseId ? [[key, undefined]] : [])))

/** Dita e stërvitjes: ajo e seancës së hapur kur nisi dje, përndryshe sot. */
async function trainingDay(store: LocalStore): Promise<string> {
  const today = localDate(store.now())
  const yesterday = shiftDate(today, -1)
  // Një seancë bosh e harruar e një dite tjetër mbetet e hapur dhe nuk është kjo.
  const open = (await daySessions(store)).some((row) => row.status === 'in_progress' && String(row.date).slice(0, 10) === yesterday)
  return open ? yesterday : today
}

/** Seancat e mbyllura me datën e tyre: një e hapur nuk e arrin synimin dhe nuk e ndryshon ritmin. */
async function completedSessions(store: LocalStore) {
  const rows = (await store.all('workout_sessions')).filter((row) => row.status === 'completed')
  return { rows, dates: new Map(rows.map((row) => [row.id, String(row.date).slice(0, 10)])) }
}

export interface LiftOutlook {
  goal: ExerciseGoal | null
  status: GoalStatus | null
  rate: StrengthRate | null
  stall: Stall | null
  /** Setet e punës të 28 ditëve të fundit: një peshë që u ngrit tashmë nuk është synim. */
  recent: { kg: number; reps: number; on: string }[]
}

async function readLiftData(store: LocalStore) {
  const [history, { rows, dates }, lighter, adapted] = await Promise.all([trainingHistory(store), completedSessions(store), lighterSessions(store), adaptedSessions(store)])
  const rangeOf = await setRanges(store, rows)
  return { history, rows, dates, lighter, adapted, rangeOf, counted: countedSessions([...dates].map(([id, date]) => ({ id, date })), lighter) }
}

export type LiftData = Awaited<ReturnType<typeof readLiftData>>

const reading = new WeakMap<LocalStore, Promise<LiftData>>()

/**
 * Historia, seancat që numërohen dhe intervalet e planit, për herët e çdo ushtrimi. Progresi i kërkon disa herë në të
 * njëjtin çast (Forca, synimet, vëllimi): lexohen një herë. Kopja hiqet menjëherë pas tij, që një shkrim të mos gjejë të vjetrën.
 */
export function liftData(store: LocalStore): Promise<LiftData> {
  let pending = reading.get(store)
  if (!pending) {
    pending = readLiftData(store)
    reading.set(store, pending)
    queueMicrotask(() => reading.delete(store))
  }
  return pending
}

/** Herët e ushtrimit (V187) nga setet e tij. */
const exposuresOf = ({ rangeOf, counted, adapted }: LiftData, exerciseId: string, sets: readonly HistorySet[]) =>
  exposures({ sets, exerciseId, rangeOf, sessions: counted, light: (set) => adapted.get(set.sessionId)?.has(exerciseId) ?? false })

/** Ndryshimi i 1RM-së në 28 ditë i çdo ushtrimi që ka dy herë të krahasueshme (V218b): Forca dhe raporti mujor. */
export function liftChanges(data: LiftData, today: string): Map<string, StrengthPair> {
  const byExercise = new Map<string, HistorySet[]>()
  for (const set of data.history.sets) {
    const sets = byExercise.get(set.exerciseId)
    if (sets) sets.push(set)
    else byExercise.set(set.exerciseId, [set])
  }
  return new Map(
    [...byExercise].flatMap(([exerciseId, sets]) => {
      const pair = pairedChange(exposuresOf(data, exerciseId, sets), today)
      return pair ? [[exerciseId, pair] as const] : []
    }),
  )
}

/** Synimi, ritmi dhe ngecja e çdo ushtrimi me sete ose me synim; me `only`, vetëm e atij ushtrimi. */
export async function liftOutlooks(store: LocalStore, only?: string): Promise<Map<string, LiftOutlook>> {
  const [data, goals] = await Promise.all([liftData(store), storedGoals(store)])
  const { history, dates } = data
  const today = localDate(store.now())
  const since = shiftDate(today, -28)
  const byExercise = new Map<string, HistorySet[]>([...goals.keys()].map((id) => [id, []]))
  for (const set of history.sets) {
    if (!dates.has(set.sessionId) || set.isWarmup || (only && set.exerciseId !== only)) continue
    const sets = byExercise.get(set.exerciseId)
    if (sets) sets.push(set)
    else byExercise.set(set.exerciseId, [set])
  }
  return new Map(
    [...byExercise].map(([exerciseId, sets]): [string, LiftOutlook] => {
      const list = exposuresOf(data, exerciseId, sets)
      const rate = strengthRate(list, today)
      const goal = goals.get(exerciseId)?.goal ?? null
      return [
        exerciseId,
        {
          goal,
          status: goal ? goalStatus({ goal, sets, sessions: dates, rate, today }) : null,
          rate,
          stall: stall(list, today),
          recent: sets.flatMap((set) => (set.weightKg && set.reps && dates.get(set.sessionId)! > since ? [{ kg: set.weightKg, reps: set.reps, on: dates.get(set.sessionId)! }] : [])),
        },
      ]
    }),
  )
}

export async function liftOutlook(store: LocalStore, exerciseId: string): Promise<LiftOutlook> {
  return (await liftOutlooks(store, exerciseId)).get(exerciseId) ?? { goal: null, status: null, rate: null, stall: null, recent: [] }
}

export interface ReachedGoal {
  exerciseId: string
  name: string
  kg: number
  reps: number
  on: string
}

/** Synimet e arritura nga një seancë, ose brenda disa ditëve. */
export async function reachedGoals(store: LocalStore, at: { sessionId: string } | { since: string; until: string }): Promise<ReachedGoal[]> {
  const goals = await storedGoals(store)
  if (goals.size === 0) return []
  const [{ sets }, { dates }, exercises] = await Promise.all([trainingHistory(store), completedSessions(store), store.all('exercises')])
  const names = new Map(exercises.map((row) => [row.id, String(row.name)]))
  return [...goals.values()].flatMap(({ goal }) => {
    const reached = goalReached(goal, sets, dates)
    const name = names.get(goal.exerciseId)
    if (!reached || name === undefined) return []
    const inside = 'sessionId' in at ? reached.sessionId === at.sessionId : reached.on >= at.since && reached.on <= at.until
    return inside ? [{ exerciseId: goal.exerciseId, name, kg: goal.kg, reps: goal.reps, on: reached.on }] : []
  })
}

/** Përdoruesi po humb yndyrë: objektivat personale e thonë vetë; pa ta, qëllimi i stërvitjes. Atëherë forca që mbahet është rezultat. */
export async function losingFat(store: LocalStore): Promise<boolean> {
  const [targets, training] = await Promise.all([readTargetsProfile(store), readTrainingProfile(store)])
  return targets.from && targets.choice !== 'jim' ? targets.goal === 'lose' : training?.goal === 'fat_loss'
}
