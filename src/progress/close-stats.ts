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
  /** Firma e planit të javës së saj (V169b): slotet, setet dhe intervalet; null kur plani s'lexohet. */
  signature?: string | null
  /** Seanca më e lehtë (V50): nuk është referencë kur ka tjetër. */
  lighter?: boolean
}

export interface CloseSet {
  weightKg: number | null
  reps: number | null
  seconds: number | null
  isWarmup: boolean
  /** Set jashtë planit (V241): hyn te volumi, jo te krahasimi. */
  extra?: boolean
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

/** Volumi i seteve të planit: vetëm ai krahasohet mes dy seancave. */
const planKg = (sets: CloseSet[] | undefined): number => volumeKg((sets ?? []).filter((set) => !set.extra))

export interface VolumeComparison {
  /** Volumi i gjithë seancës, me punën shtesë. */
  volumeKg: number
  /** Volumi i planit te seanca e referencës (e njëjta ditë dhe i njëjti plan); null kur nuk ka. */
  previousKg: number | null
  /** Ndryshimi i volumit të planit. */
  deltaKg: number | null
  /** Njëra nga të dyja ka punë shtesë (V241) që krahasimi e lë jashtë. */
  planOnly: boolean
  /** Id-ja e seancës së referencës. */
  reference: string | null
  /** Referenca është vërtet hera e fundit e kësaj dite (V169a). */
  lastTime: boolean
  /** Dita ka seancë të mëparshme me volum, edhe kur s'është e krahasueshme. */
  hasHistory: boolean
}

/**
 * Volumi i seancës dhe krahasimi (V169b) me seancën e fundit të mbyllur para saj me të njëjtin program, të
 * njëjtën ditë dhe të njëjtën firmë plani (pa firmë, cilado javë). Krahasohen vetëm setet e planit: një ushtrim i shtuar
 * një herë do të dilte si rënie herën tjetër (V241). Null pa sete me peshë.
 */
export function compareVolume(sessions: CloseSession[], setsBySession: Record<string, CloseSet[]>, currentId: string): VolumeComparison | null {
  const current = sessions.find((session) => session.id === currentId)
  if (!current) return null
  const volume = volumeKg(setsBySession[currentId] ?? [])
  if (volume <= 0) return null
  // Vetëm seancat që kanë volum: një seancë pa sete me peshë nuk e fshin krahasimin.
  const prior = sessions
    .filter((session) => session.id !== currentId && counts(session) && session.dayId !== null && session.programId === current.programId && session.dayId === current.dayId && before(session, current) < 0)
    .sort(before)
    .filter((session) => planKg(setsBySession[session.id]) > 0)
  const mine = planKg(setsBySession[currentId])
  const same = mine <= 0 ? [] : current.signature ? prior.filter((session) => session.signature === current.signature) : prior
  const full = same.filter((session) => !session.lighter)
  const reference = (full.length ? full : same).at(-1)
  const hasHistory = prior.length > 0
  if (!reference) return { volumeKg: volume, previousKg: null, deltaKg: null, planOnly: false, reference: null, lastTime: false, hasHistory }
  const previousKg = planKg(setsBySession[reference.id])
  const planOnly = mine !== volume || previousKg !== volumeKg(setsBySession[reference.id] ?? [])
  return { volumeKg: volume, previousKg, deltaKg: mine - previousKg, planOnly, reference: reference.id, lastTime: reference === prior.at(-1), hasHistory }
}
