import type { Joint } from '@/program/joint-load'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { pickWarmupMoves, type WarmupMove } from '@/program/warmup-moves'
import { sessionVolume } from '@/progress/history'
import { cardioDateAt } from './cardio'
import { sessionSnapshot } from './free-session'
import { rememberedAvoid } from './session-adapt'
import type { LocalStore } from './store'
import { weekNumber } from './stretching'

// Ngrohja me hapa (V229) mbi bazën. Vetëm lexon: ngrohja nuk ruhet askund, ndaj nuk hyn te setet, volumi ose rekordet.

export interface WarmupPlan {
  /** Lëvizjet janë zgjedhur për stërvitjen e hapur; false: për gjithë trupin. */
  session: boolean
  moves: WarmupMove[]
  /** Vendet që dhembin ("Përshtate për sot"): lëvizjet që i ngarkojnë nuk janë te lista. */
  avoid: Joint[]
}

/** Para setit të parë nuk ka ende sete: muskujt vijnë nga plani i sotëm i seancës, me ndërrimet dhe përshtatjen. */
export async function warmupPlan(store: LocalStore, sessionId: string | null): Promise<WarmupPlan> {
  const [snapshot, avoid, date] = await Promise.all([
    sessionId ? sessionSnapshot(store) : null,
    rememberedAvoid(store),
    cardioDateAt(store, store.now()),
  ])
  const open = snapshot && snapshot.session?.id === sessionId ? snapshot : null
  const groups = open
    ? sessionVolume(
        open.plan.slots.flatMap((slot) => Array.from({ length: slot.sets }, () => ({ exerciseId: slot.exerciseId, isWarmup: false }))),
        open.exercises,
        MUSCLE_GROUPS,
      )
    : []
  return { session: groups.length > 0, moves: pickWarmupMoves(groups, { avoid, turn: weekNumber(date) }), avoid }
}
