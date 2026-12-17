// Mbyllja e seancës (V151): numri rendor i stërvitjes dhe volumi me krahasimin, funksione të pastra
// mbi seancat dhe setet (pa bazë, pa UI).

export interface CloseSession {
  id: string
  status: string
  endedAt: string | null
  programId: string | null
  dayId: string | null
  /** Sa sete ka seanca (ngrohjet përfshihen). */
  setCount: number
}

export interface CloseSet {
  weightKg: number | null
  reps: number | null
  seconds: number | null
  isWarmup: boolean
}

/** Seanca që numërohet: e mbyllur, me kohë mbylljeje dhe të paktën një set (si Historiku, pa të kapërcyerat). */
const counts = (session: CloseSession) => session.status === 'completed' && Boolean(session.endedAt) && session.setCount > 0

/** Renditja sipas kohës së mbylljes, me id-në kur kohët përputhen. */
const before = (a: CloseSession, b: CloseSession) => String(a.endedAt).localeCompare(String(b.endedAt)) || a.id.localeCompare(b.id)

/** Numri i stërvitjes: sa seanca të mbyllura ka llogaria deri te kjo, me këtë (të parën e ka 1). */
export function workoutOrdinal(sessions: CloseSession[], currentId: string): number {
  const current = sessions.find((session) => session.id === currentId)
  if (!current) return 1
  return 1 + sessions.filter((session) => session.id !== currentId && counts(session) && before(session, current) < 0).length
}

/** Volumi në kg: pesha × përsëritje e seteve të punës me peshë dhe përsëritje mbi zero, i plotë. */
export function volumeKg(sets: CloseSet[]): number {
  let total = 0
  for (const set of sets) {
    if (set.isWarmup) continue
    const weight = set.weightKg ?? 0
    const reps = set.reps ?? 0
    if (weight > 0 && reps > 0) total += weight * reps
  }
  return Math.round(total)
}

export interface VolumeComparison {
  volumeKg: number
  /** Volumi i herës së kaluar me të njëjtën ditë; null kur nuk ka. */
  previousKg: number | null
  deltaKg: number | null
}

/**
 * Volumi i seancës dhe krahasimi me seancën e fundit të mbyllur para saj me të njëjtin program dhe
 * të njëjtën ditë programi (cilado javë). Null pa sete me peshë.
 */
export function compareVolume(sessions: CloseSession[], setsBySession: Record<string, CloseSet[]>, currentId: string): VolumeComparison | null {
  const current = sessions.find((session) => session.id === currentId)
  if (!current) return null
  const volume = volumeKg(setsBySession[currentId] ?? [])
  if (volume <= 0) return null
  // Seanca e fundit e së njëjtës ditë që ka volum: një seancë pa sete me peshë nuk e fshin krahasimin.
  const previousKg = sessions
    .filter((session) => session.id !== currentId && counts(session) && session.dayId !== null && session.programId === current.programId && session.dayId === current.dayId && before(session, current) < 0)
    .sort(before)
    .map((session) => volumeKg(setsBySession[session.id] ?? []))
    .filter((kg) => kg > 0)
    .at(-1)
  if (previousKg === undefined) return { volumeKg: volume, previousKg: null, deltaKg: null }
  return { volumeKg: volume, previousKg, deltaKg: volume - previousKg }
}
