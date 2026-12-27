import { localDate, shiftDate } from '@/lib/calendar'
import { openWorkouts } from '@/program/engine'
import { LIGHT_WINDOW_DAYS, type LightPlace, lightReason, type LightReason, lightRefusal, lightWeekKey, LIGHT_EVERY_DAYS, remainingDays } from '@/program/light-week'
import type { ProgramWeek } from '@/program/types'
import { mainLifts } from '@/progress/main-lifts'
import { LOW_BELOW } from '@/readiness/readiness'
import { dailyStates, readinessOfState } from './daily-state'
import { liftOutlooks } from './exercise-goals'
import { lastLightDate, sessionsOfWeek } from './light-week'
import { currentFoodDate } from './nutrition'
import { pauseView } from './pause'
import { templateOf } from './program-template'
import { liftCandidates } from './progress'
import type { LocalStore } from './store'
import { activeProgram, closedWorkouts, trainingHistory } from './training'

// Java e lehtë te ekranet (V234): cila javë është e lehtë, cilat mund të zgjidhen dhe kur propozohet. Ruajtja dhe seancat:
// `light-week.ts`; rregullat: `program/light-week.ts`.

/** "Jo tani": çelësi i javës që nuk propozohet më, në këtë telefon. */
const DISMISSED_KEY = 'light-week-dismissed'

export interface LightChoice extends LightPlace {
  /** Java e treguesit ("këtë javë"), ose ajo pas saj. */
  current: boolean
  week: number
  label: ProgramWeek
  template: string | null
  /** Stërvitjet e pabëra: ato bëhen të lehta. */
  workouts: number
}

export interface LightWeekView {
  /** Javët e lehta me stërvitje ende të pabëra: kjo, ose ajo pas saj. */
  chosen: LightChoice[]
  /** Javët që mund të bëhen të lehta tani. */
  choices: LightChoice[]
  /** Dita nga e cila mund të zgjidhet një tjetër, kur e fundit është më pak se katër javë larg. */
  againOn: string | null
}

type Loaded = NonNullable<Awaited<ReturnType<typeof activeProgram>>>

/** Java e treguesit dhe e para pas saj me një stërvitje të hapur, me gjendjen e secilës; null pa program aktiv. */
async function readView(store: LocalStore): Promise<(LightWeekView & { loaded: Loaded }) | null> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.pointer.completed) return null
  const { engine, pointer, row } = loaded
  const sessions = await store.where('workout_sessions', 'program_id', row.id)
  const next = openWorkouts(engine, pointer, closedWorkouts(sessions, pointer.run)).find((at) => at.blockId !== pointer.blockId || at.week !== pointer.week)
  const last = await lastLightDate(store)
  const today = localDate(store.now())
  const chosen: LightChoice[] = []
  const choices: LightChoice[] = []
  let recent = false
  for (const at of [pointer, next]) {
    const block = engine.blocks.find((candidate) => candidate.id === at?.blockId)
    if (!at || !block) continue
    const place: LightPlace = { programId: row.id, run: at.run, blockId: at.blockId, week: at.week }
    const open = remainingDays(engine.days.map((day) => day.id), await sessionsOfWeek(store, place))
    const light = engine.light?.find((week) => lightWeekKey(week) === lightWeekKey(place))?.days ?? []
    const entry: LightChoice = {
      ...place,
      current: at === pointer,
      label: { blockName: block.name, blockWeeks: block.weeks, week: at.week, run: at.run },
      template: templateOf(row),
      workouts: open.length,
    }
    if (open.some((day) => light.includes(day))) chosen.push(entry)
    else if (open.length > 0) {
      const refusal = lightRefusal(engine, at, { last, today })
      if (refusal === null) choices.push(entry)
      else if (refusal === 'recent') recent = true
    }
  }
  return { loaded, chosen, choices, againOn: recent && chosen.length === 0 && last ? shiftDate(last, LIGHT_EVERY_DAYS) : null }
}

export async function lightWeekView(store: LocalStore): Promise<LightWeekView | null> {
  const view = await readView(store)
  return view && { chosen: view.chosen, choices: view.choices, againOn: view.againOn }
}

export interface LightWeekOffer {
  week: LightChoice
  reason: { kind: 'stall'; exercises: string[] } | { kind: 'readiness'; days: number }
}

/** Ushtrimet kryesore të ngecura tani (V188), me emër: ngecja kërkon një herë brenda 14 ditëve, pra janë në të njëjtat dy javë. */
async function stalledLifts(store: LocalStore, today: string): Promise<string[]> {
  const [history, exercises, outlooks] = await Promise.all([trainingHistory(store), store.all('exercises'), liftOutlooks(store)])
  const names = new Map(exercises.map((row) => [row.id, String(row.name)]))
  return mainLifts(liftCandidates(exercises, history.sets), today).flatMap((id) => (outlooks.get(id)?.stall ? [names.get(id) ?? ''] : []))
}

async function lowReadinessDays(store: LocalStore): Promise<number> {
  const today = await currentFoodDate(store, store.now())
  const states = await dailyStates(store, Array.from({ length: LIGHT_WINDOW_DAYS }, (_, index) => shiftDate(today, -index)))
  return [...states.values()].filter((state) => readinessOfState(state).percent < LOW_BELOW).length
}

/** Kaq stërvitje i duhen javës së tanishme për t'u propozuar; me më pak propozohet ajo pas saj. */
const ENOUGH_WORKOUTS = 2

/**
 * Propozimi te Programi: kur trupi ose forca e kërkojnë dhe java e lejon. Null gjatë pauzës, pas "Jo tani" për po atë javë,
 * dhe kur një javë e lehtë është zgjedhur tashmë.
 */
export async function lightWeekOffer(store: LocalStore): Promise<LightWeekOffer | null> {
  const view = await readView(store)
  if (!view || view.chosen.length > 0) return null
  const week = view.choices.find((choice) => !choice.current || choice.workouts >= ENOUGH_WORKOUTS)
  if (!week || (await store.readDevice(DISMISSED_KEY)) === lightWeekKey(week) || (await pauseView(store))) return null
  const [stalled, lowDays] = await Promise.all([stalledLifts(store, localDate(store.now())), lowReadinessDays(store)])
  const reason: LightReason | null = lightReason({ stalled, lowDays })
  return reason && { week, reason }
}

export const dismissLightWeek = (store: LocalStore, week: LightPlace) => store.writeDevice(DISMISSED_KEY, lightWeekKey(week))

