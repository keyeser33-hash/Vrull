import { shiftDate } from '@/lib/calendar'
import { isTechniqueBlock } from './shortcut-to-size'
import type { Block, PlannedSlot, Pointer, Target } from './types'

// Java e lehtë (V234): një javë programi me rreth një të tretën më pak sete, 90% të peshës dhe RIR 3. Pa UI dhe pa bazë.
// Setet, RIR-i dhe teknika i vendos motori (`planSession`), peshat `data/week-weights.ts`: çdo ekran, widget-i dhe
// njoftimi i seancës lexojnë këto dy vende dhe nuk e përsërisin rregullin.
//
// Ruajtja: një çelës i nivelit të parë për çdo javë te `user_settings.reminders`, si te pauza (`pause.ts`): dy telefona
// humbin vetëm ndryshimin më të vjetër të së njëjtës javë.

export interface LightWeek {
  programId: string
  run: number
  blockId: string
  week: number
  /** Dita kur u zgjodh (YYYY-MM-DD). */
  on: string
  /** Ditët e programit që janë të lehta: ato që nuk ishin bërë kur u zgjodh. */
  days: string[]
}

/** Pjesa e seteve që mbetet, dhe numri më i vogël. */
const SETS_SHARE = 2 / 3
const MIN_SETS = 2
export const LIGHT_RIR = 3
const PERCENT_SHARE = 0.9
/** Ditët nga java e lehtë e fundit te tjetra: katër javë. */
export const LIGHT_EVERY_DAYS = 28
/** Kaq ushtrime kryesore të ngecura, ose kaq ditë me gatishmëri të ulët nga 7 të fundit, e propozojnë. */
export const LIGHT_STALLED = 2
export const LIGHT_LOW_DAYS = 4
export const LIGHT_WINDOW_DAYS = 7

const PREFIX = 'light_weeks:'

export type LightPlace = Pick<LightWeek, 'programId' | 'run' | 'blockId' | 'week'>

export const lightWeekKey = ({ programId, run, blockId, week }: LightPlace) => `${PREFIX}${programId}|${run}|${blockId}|${week}`

/** Javët e lehta të ruajtura; ato që nuk lexohen, ose pa asnjë ditë, lihen jashtë. */
export function parseLightWeeks(reminders: unknown): LightWeek[] {
  if (!reminders || typeof reminders !== 'object') return []
  return Object.entries(reminders).flatMap(([key, raw]): LightWeek[] => {
    if (!key.startsWith(PREFIX) || !raw || typeof raw !== 'object') return []
    const [programId, run, blockId, week] = key.slice(PREFIX.length).split('|')
    const { on, days } = raw as { on?: unknown; days?: unknown }
    const list = Array.isArray(days) ? days.filter((day): day is string => typeof day === 'string') : []
    if (!programId || !blockId || !Number.isInteger(Number(run)) || !Number.isInteger(Number(week)) || typeof on !== 'string' || list.length === 0) return []
    return [{ programId, run: Number(run), blockId, week: Number(week), on, days: list }]
  })
}

/** A është e lehtë kjo stërvitje. Javët e dhëna janë të një programi. */
export const isLightDay = (weeks: readonly LightWeek[], at: Pick<Pointer, 'run' | 'blockId' | 'week' | 'dayId'>) =>
  weeks.some((week) => week.run === at.run && week.blockId === at.blockId && week.week === at.week && week.days.includes(at.dayId))

/** 3 → 2, 4 → 3, 5 → 3, 6 → 4; kurrë më shumë se sa ka plani. */
export const lightSets = (sets: number) => Math.min(sets, Math.max(MIN_SETS, Math.round(sets * SETS_SHARE)))

function lightTargetOf(target: Target): Target {
  if (target.kind === 'percent_1rm') return { ...target, percent: Math.round(target.percent * PERCENT_SHARE), amrap: false }
  if (target.kind !== 'reps') return target
  const rir = target.rir && target.rir.min > LIGHT_RIR ? target.rir : { min: LIGHT_RIR, max: LIGHT_RIR }
  return { kind: 'reps', min: target.min, max: target.max, beyond: false, rir }
}

/** Setet dhe synimi i një dite të lehtë. */
export const lighten = <S extends Pick<PlannedSlot, 'sets' | 'target'>>(slot: S): S => ({ ...slot, sets: lightSets(slot.sets), target: lightTargetOf(slot.target) })

/** Sloti i një dite të lehtë; pesha nuk është këtu. */
export const lightSlot = <S extends Pick<PlannedSlot, 'sets' | 'target' | 'technique'>>(slot: S): S => ({ ...lighten(slot), technique: { type: 'none' } })

/** Pse kjo javë nuk mund të jetë e lehtë: teknika (Java 0), java e parë e një faze, ose katër javët pas së fundit. */
export type LightRefusal = 'technique' | 'phase_start' | 'recent'

export function lightRefusal(program: { blocks: readonly Pick<Block, 'id' | 'name'>[] }, at: { blockId: string; week: number }, when: { last: string | null; today: string }): LightRefusal | null {
  const block = program.blocks.find((candidate) => candidate.id === at.blockId)
  if (block && isTechniqueBlock(block.name)) return 'technique'
  if (at.week <= 1) return 'phase_start'
  return when.last !== null && when.today < shiftDate(when.last, LIGHT_EVERY_DAYS) ? 'recent' : null
}

export type LightReason = { kind: 'stall'; exercises: string[] } | { kind: 'readiness'; days: number }

/** `stalled`: ushtrimet kryesore të ngecura tani (V188); `lowDays`: ditët me gatishmëri të ulët nga 7 të fundit. */
export function lightReason({ stalled, lowDays }: { stalled: readonly string[]; lowDays: number }): LightReason | null {
  if (stalled.length >= LIGHT_STALLED) return { kind: 'stall', exercises: [...stalled] }
  return lowDays >= LIGHT_LOW_DAYS ? { kind: 'readiness', days: lowDays } : null
}

/** Një stërvitje e asaj jave: dita, gjendja dhe sa sete ka. */
export interface WeekSession {
  dayId: string
  status: string
  sets: number
}

const isDone = (session: WeekSession) => session.status === 'completed' || (session.status === 'in_progress' && session.sets > 0)

/** Ditët që mbeten për t'u bërë: jo të bërat, jo të kapërcyerat dhe jo ajo me sete. */
export const remainingDays = (dayIds: readonly string[], sessions: readonly WeekSession[]) =>
  dayIds.filter((dayId) => !sessions.some((session) => session.dayId === dayId && (isDone(session) || session.status === 'skipped')))

/** "Hiqe": të pabërat kthehen si në program; ato që u bënë të lehta mbeten të tilla, që setet e tyre të mos quhen rënie. */
export const lightDaysAfterRemoval = (light: readonly string[], sessions: readonly WeekSession[]) => light.filter((dayId) => sessions.some((session) => session.dayId === dayId && isDone(session)))
