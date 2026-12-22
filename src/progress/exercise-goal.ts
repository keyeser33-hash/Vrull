import { e1rm, type HistorySet } from '@/program/loads'
import { goalOutlook, type GoalOutlook, type StrengthRate } from './strength-trend'

// Synimi për një ushtrim (V186, SPEC §0.3ab): peshë × përsëritje deri në një datë. Arritja llogaritet nga historia dhe nuk
// ruhet, që një set i ndrequr ose i hequr ta ndryshojë. Pa UI dhe pa bazë.

/** Përsëritjet që një synim mund të ketë: mbi 15 nuk ka 1RM të vlerësuar. */
export const GOAL_REPS = { min: 1, max: 15 }
export const GOAL_MAX_KG = 999

export interface ExerciseGoal {
  exerciseId: string
  kg: number
  reps: number
  /** Deri kur, dhe kur u vendos (YYYY-MM-DD). */
  by: string
  createdOn: string
}

const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

/** Vlera e ruajtur, ose null kur nuk është një synim i plotë (një version tjetër, një redaktim me dorë). */
export function normalGoal(raw: unknown): ExerciseGoal | null {
  if (!raw || typeof raw !== 'object') return null
  const { kind, exerciseId, kg, reps, by, createdOn } = raw as Record<string, unknown>
  if (kind !== 'lift' || typeof exerciseId !== 'string' || !exerciseId || !isDate(by) || !isDate(createdOn)) return null
  if (typeof kg !== 'number' || !(kg > 0 && kg <= GOAL_MAX_KG) || typeof reps !== 'number' || !Number.isInteger(reps) || reps < GOAL_REPS.min || reps > GOAL_REPS.max) return null
  return { exerciseId, kg, reps, by, createdOn }
}

export const goalE1rm = (goal: Pick<ExerciseGoal, 'kg' | 'reps'>) => e1rm(goal.kg, goal.reps) ?? goal.kg

/** Hera e parë që e arriti: `sessions` janë seancat e mbyllura me datën e tyre. */
export function goalReached(
  goal: Pick<ExerciseGoal, 'exerciseId' | 'kg' | 'reps' | 'createdOn'>,
  sets: readonly HistorySet[],
  sessions: ReadonlyMap<string, string>,
): { on: string; sessionId: string } | null {
  let first: { on: string; sessionId: string } | null = null
  for (const set of sets) {
    if (set.exerciseId !== goal.exerciseId || set.isWarmup || (set.weightKg ?? 0) < goal.kg || (set.reps ?? 0) < goal.reps) continue
    const on = sessions.get(set.sessionId)
    if (on !== undefined && on >= goal.createdOn && (first === null || on < first.on)) first = { on, sessionId: set.sessionId }
  }
  return first
}

/** Hera e fundit që u bë tashmë mes seteve të fundit: një peshë që sapo u ngrit nuk është synim. */
export function doneOn(goal: Pick<ExerciseGoal, 'kg' | 'reps'>, recent: readonly { kg: number; reps: number; on: string }[]): string | null {
  return recent.reduce<string | null>((last, set) => (set.kg >= goal.kg && set.reps >= goal.reps && (last === null || set.on > last) ? set.on : last), null)
}

/** Sa mbi forcën e tanishme propozohet synimi i parë, dhe me sa përsëritje. */
const FIRST_GOAL = { share: 1.05, reps: 5 }

/** Synimi që propozohet: 5% mbi 1RM-në e tanishme, te hapi më i afërt lart që nuk është bërë ende. `up` rrit një hap. */
export function suggestedGoal(
  oneRmKg: number,
  { recent, round, up }: { recent: readonly { kg: number; reps: number; on: string }[]; round: (kg: number) => number; up: (kg: number) => number },
): { kg: number; reps: number } {
  const { share, reps } = FIRST_GOAL
  let kg = up(round((oneRmKg * share) / (1 + reps / 30)))
  while (kg < GOAL_MAX_KG && doneOn({ kg, reps }, recent) !== null) kg = up(kg)
  return { kg: Math.min(kg, GOAL_MAX_KG), reps }
}

export type GoalStatus = { kind: 'reached'; on: string; sessionId: string } | { kind: 'expired' } | GoalOutlook

export function goalStatus(input: { goal: ExerciseGoal; sets: readonly HistorySet[]; sessions: ReadonlyMap<string, string>; rate: StrengthRate | null; today: string }): GoalStatus {
  const { goal, today } = input
  const reached = goalReached(goal, input.sets, input.sessions)
  if (reached) return { kind: 'reached', ...reached }
  if (goal.by < today) return { kind: 'expired' }
  return goalOutlook({ goalE1rmKg: goalE1rm(goal), by: goal.by, rate: input.rate, today })
}
