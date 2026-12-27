import { shiftDate } from '@/lib/calendar'
import type { SessionPlan } from '@/program/types'
import { mondayOf } from '@/progress/weekly-goals'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { skippedToday, type TrainingSnapshot } from './training'
import { isFree } from './session-days'

// Java e programit te kreu (V214, V262c): e njëjta te Sot, Progresi, Trupi dhe Historiku.

export type HeaderWeek = (Pick<SessionPlan, 'blockName' | 'blockWeeks' | 'week' | 'run'> & { blockId: string; template: string | null }) | null

/** Sot, e hëna dhe e diela e javës kalendarike të `today`. */
export function calendarDays(today: string) {
  const monday = mondayOf(today)
  return { today, monday, sunday: shiftDate(monday, 6) }
}

/**
 * Java e stërvitjes së fundit të bërë brenda kësaj jave kalendarike (edhe kur treguesi ka kaluar te e ardhshmja),
 * përndryshe java e treguesit; pas një kapërcimi java e sotme (V210). Null pa program ose pasi mbaroi. `week`: e hëna dhe
 * e diela; kapërcimi vlen vetëm pa seancë të hapur dhe pa stërvitje programi të bërë sot.
 */
export async function headerWeek(
  store: LocalStore,
  snapshot: TrainingSnapshot | null,
  sessions: readonly LocalRow[],
  { today, monday, sunday }: { today: string; monday: string; sunday: string },
) {
  const programmeDone = sessions.some((row) => row.status === 'completed' && String(row.date) === today && !isFree(row))
  const skipped = !snapshot || snapshot.session || programmeDone ? null : await skippedToday(store)
  // Vetëm seancat e xhiros së tanishme të programit aktiv.
  const lastDone = sessions
    .filter(
      (row) =>
        row.status === 'completed' &&
        !!snapshot &&
        row.program_id === snapshot.programId &&
        Number(row.run ?? 1) === snapshot.pointer.run &&
        String(row.date) >= monday &&
        String(row.date) <= sunday,
    )
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.ended_at).localeCompare(String(b.ended_at)))
    .at(-1)
  const doneBlock = lastDone ? await store.get('program_blocks', String(lastDone.block_id)) : undefined
  const programWeek: HeaderWeek = skipped
    ? { ...skipped.plan, template: skipped.template }
    : !snapshot || snapshot.completed
      ? null
      : doneBlock
        ? { blockId: doneBlock.id, blockName: String(doneBlock.name), blockWeeks: Number(doneBlock.weeks), week: Number(lastDone!.week ?? 1), run: snapshot.pointer.run, template: snapshot.template }
        : { ...snapshot.plan, template: snapshot.template }
  return { skipped, programWeek }
}
