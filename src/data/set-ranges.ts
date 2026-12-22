import { planSession } from '@/program/engine'
import type { SessionPlan } from '@/program/types'
import type { SetRange } from '@/progress/strength-trend'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { programModel } from './training'

/** Intervali i planit ku u bë një set: `range` pa RIR-in ("12-15"), `key` me të. */
export interface PlannedRange extends SetRange {
  range: string
}

/**
 * Intervali i slotit ku u bë çdo set (V169c, V187), nga plani i javës së seancës së vet; null kur s'dihet (seancë
 * pa program ose slot i hequr) ose kur sloti ka sekonda. Plani lexohet një herë për çdo (bllok, javë, ditë).
 */
export async function setRanges(store: LocalStore, sessions: LocalRow[]): Promise<(set: { id: string }) => PlannedRange | null> {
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
  const ranges = new Map<string, PlannedRange>()
  for (const set of rows) {
    const session = bySession.get(String(set.session_id))
    const slots = session ? planOf(session)?.slots : undefined
    const target = (slots?.find((slot) => slot.slotId === set.slot_id) ?? slots?.find((slot) => slot.exerciseId === set.exercise_id))?.target
    if (target?.kind === 'reps') {
      const range = `${target.min}-${target.max}`
      ranges.set(set.id, { range, key: target.rir ? `${range}@${target.rir.min}-${target.rir.max}` : range, min: target.min })
    } else if (target && target.kind !== 'timed') {
      ranges.set(set.id, { range: String(target.reps), key: String(target.reps), min: target.reps })
    }
  }
  return (set) => ranges.get(set.id) ?? null
}
