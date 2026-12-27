import { compareText } from '@/lib/compare-text'
import { numberOrNull } from '@/lib/number'
import { NO_BLOCK } from '@/program/free-workout'
import type { HistorySet } from '@/program/loads'
import type { WorkedSession } from '@/program/recovery'
import { templateOf } from './program-template'
import { isFree } from './session-days'
import type { LocalRow } from './tables'

// Setet e historisë dhe stërvitjet e bëra, të ndërtuara një herë për çdo ndryshim (V263d). Tridhjetë lexues e kërkojnë
// historinë, shpesh disa në një ekran, dhe me tre vjet të importuara ndërtimi dhe renditja e 16 000 seteve bëhej çdo herë nga
// e para. Rreshtat e `store`-it janë të përbashkët dhe kurrë nuk ndryshohen në vend (`table-cache.ts`), ndaj të njëjtët rreshta
// japin të njëjtën histori, dhe një rresht i pandryshuar të njëjtin set.

export interface HistoryRows {
  sessions: readonly LocalRow[]
  blocks: readonly LocalRow[]
  sets: readonly LocalRow[]
  exercises: readonly LocalRow[]
  programs: readonly LocalRow[]
}

export interface HistorySets {
  /** Sipas kohës. Lista dhe setet janë të përbashkëta: filtrohen ose kopjohen, nuk ndryshohen. */
  sets: HistorySet[]
  worked: WorkedSession[]
}

interface Built {
  rows: HistoryRows
  value: HistorySets
  /** Seti i ndërtuar nga çdo rresht, me rreshtat nga u ndërtua. */
  made: Map<LocalRow, Made>
}

interface Made {
  session: LocalRow
  block: LocalRow | undefined
  program: LocalRow | undefined
  set: HistorySet
}

/** Në prova lista ngrihet, që një lexues që e ndryshon në vend të kapet (si rreshtat te `table-cache.ts`). */
const FREEZE = import.meta.env.MODE === 'test'

const sameRows = (a: readonly LocalRow[], b: readonly LocalRow[]) => a === b || (a.length === b.length && a.every((row, index) => row === b[index]))
const TABLES = ['sets', 'sessions', 'exercises', 'blocks', 'programs'] as const

/** Ndërton historinë; kujton të fundit, që një lexim i dytë pa ndryshime të marrë po atë listë. */
export function historyBuilder(): (rows: HistoryRows) => HistorySets {
  let last: Built | null = null
  return (rows) => {
    if (last && TABLES.every((table) => sameRows(last!.rows[table], rows[table]))) return last.value
    last = build(rows, last)
    return last.value
  }
}

function build(rows: HistoryRows, last: Built | null): Built {
  const sessions = new Map(rows.sessions.map((session) => [session.id, session]))
  const blocks = new Map(rows.blocks.map((block) => [block.id, block]))
  const programs = new Map(rows.programs.map((program) => [program.id, program]))
  // Ushtrimet me një set te vendi i tyre: ajo që i shtohet pa vend të njëjtës seancë është punë shtesë (V241).
  const slotted = new Set<string>()
  for (const row of rows.sets) if (row.slot_id) slotted.add(`${row.session_id}:${row.exercise_id}`)

  const made = new Map<LocalRow, Made>()
  for (const row of rows.sets) {
    const session = sessions.get(String(row.session_id))
    if (!session) continue
    const block = blocks.get(String(session.block_id))
    const program = programs.get(String(session.program_id))
    const extra = !row.slot_id && slotted.has(`${row.session_id}:${row.exercise_id}`)
    const before = last?.made.get(row)
    const same = before && before.session === session && before.block === block && before.program === program && Boolean(before.set.extra) === extra
    made.set(row, same ? before : { session, block, program, set: toHistorySet(row, session, block, program, extra) })
  }
  const sets = [...made.values()].map((entry) => entry.set).sort((a, b) => compareText(a.loggedAt, b.loggedAt))
  if (FREEZE) {
    for (const set of sets) Object.freeze(set)
    Object.freeze(sets)
  }
  return { rows, made, value: { sets, worked: workedSessions(rows, sets) } }
}

function toHistorySet(row: LocalRow, session: LocalRow, block: LocalRow | undefined, program: LocalRow | undefined, extra: boolean): HistorySet {
  return {
    id: row.id,
    exerciseId: String(row.exercise_id),
    slotId: (row.slot_id as string | null | undefined) ?? null,
    ...(extra ? { extra: true as const } : {}),
    sessionId: session.id,
    run: Number(session.run ?? 1),
    blockId: session.block_id ? String(session.block_id) : undefined,
    blockPosition: isFree(session) ? NO_BLOCK : Number(block?.position ?? 0),
    blockName: String(block?.name ?? ''),
    template: program ? templateOf(program) : null,
    blockWeeks: Number(block?.weeks ?? 1),
    week: Number(session.week ?? 1),
    setNumber: Number(row.set_number),
    weightKg: numberOrNull(row.weight_kg),
    reps: numberOrNull(row.reps),
    seconds: numberOrNull(row.seconds),
    rir: numberOrNull(row.rir),
    isWarmup: Boolean(row.is_warmup),
    loggedAt: String(row.logged_at),
  }
}

/** Çdo stërvitje e mbyllur me muskujt që punuan, sipas mbylljes. */
function workedSessions(rows: HistoryRows, sets: readonly HistorySet[]): WorkedSession[] {
  const primary = new Map(rows.exercises.map((exercise) => [exercise.id, (exercise.primary_muscles as string[] | undefined) ?? []]))
  const musclesOf = new Map<string, Set<string>>()
  for (const set of sets) {
    let keys = musclesOf.get(set.sessionId)
    if (!keys) musclesOf.set(set.sessionId, (keys = new Set()))
    for (const key of primary.get(set.exerciseId) ?? []) keys.add(key)
  }
  return rows.sessions
    .filter((session) => session.status === 'completed' && session.ended_at)
    .map((session) => ({ endedAt: String(session.ended_at), primaryKeys: [...(musclesOf.get(session.id) ?? [])] }))
    .sort((a, b) => compareText(a.endedAt, b.endedAt))
}
