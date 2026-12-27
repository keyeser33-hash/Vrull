import { localDate } from '@/lib/calendar'
import { groupsOf } from '@/program/exercise-catalog'
import { type DayStatus, openOrder } from '@/program/overview'
import type { HistorySet } from '@/program/loads'
import { isTechniqueBlock } from '@/program/shortcut-to-size'
import type { Equipment, ProgramWeek, Target, Technique } from '@/program/types'
import { closesDay, upcomingDates, workoutMinutes } from '@/program/week-plan'
import { weekAccepted, type WeekRef, type WeekWeightRow } from '@/progress/week-weights'
import { firstMissedSinceLastSession, readMissedInput } from './missed-day'
import { daySessions, isFree } from './session-days'
import { currentFoodDate } from './nutrition'
import { type PauseView, pauseViewOn } from './pause'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { programView, type TrainingHistory, trainingHistory, trainingSnapshot } from './training'
import { weekWeightsView, workoutWeights } from './week-weights'

// Ekrani Programi (V2-E1-09, bordi "Programi"): blloqet me javët, java e treguesit me ditët, datat e
// parashikuara dhe kohën, stërvitja e radhës me ushtrimin e parë dhe peshën e javës (§7, V23), dhe
// peshat e javës që shqyrtohet. Radha ecën sipas stërvitjeve (Q3): datat janë vetëm parashikim.

export interface ProgrammeBlock {
  id: string
  name: string
  weeks: number
  /** Javët me çdo stërvitje të bërë ose të kapërcyer. */
  doneWeeks: number
  /** Java e treguesit brenda bllokut (nga 1), kur treguesi është këtu. */
  currentWeek: number | null
}

export interface ProgrammeDay {
  dayId: string
  dayNumber: number
  name: string
  status: DayStatus
  /** Data e parashikuar për stërvitjet që vijnë; null për ato të bëra ose të kapërcyera. */
  date: Date | null
  minutes: number
  /** Emrat e ushtrimeve me radhë. */
  exercises: string[]
  /** Ushtrimi i parë i dy grupeve të para të muskujve (rreshtat e ditëve të tjera). */
  lead: string[]
}

export interface NextExercise {
  exerciseId: string
  name: string
  sets: number
  target: Target
  weightKg: number | null
}

export interface ActiveProgramHome {
  programId: string
  programName: string
  template: string | null
  source: 'shortcut_to_size' | 'custom'
  completed: boolean
  blocks: ProgrammeBlock[]
  /** Java e treguesit në gjithë programin (nga 1) dhe sa javë ka programi. */
  weekNumber: number
  totalWeeks: number
  week: ProgramWeek & { blockId: string }
  days: ProgrammeDay[]
  doneDays: number
  next: {
    dayId: string
    inProgress: boolean
    /** Dita e humbur kur kjo stërvitje duhej bërë (V38); null kur nuk ka. */
    missedOn: string | null
    first: NextExercise | null
    /** Çdo ushtrim i stërvitjes me setet, përsëritjet dhe peshën e javës (V160); i pari është `first`. */
    exercises: NextExercise[]
  } | null
  /** Peshat e javës që shqyrtohet (§7): presin vendimin, të pranuara ose për më vonë. */
  review: {
    week: WeekRef
    block: ProgramWeek
    template: string | null
    startsOn: Date | null
    /** Datat e parashikuara të ditëve të asaj jave. */
    dates: Record<string, Date | null>
    /** `light`: çdo ditë e saj është e lehtë (V234), pa vendim për të marrë. */
    status: 'pending' | 'accepted' | 'postponed' | 'light'
  } | null
  /** Pauza e sotme (V233) ose ajo që nis nesër, edhe kur programi mbaroi; null kur programi ecën. */
  paused: PauseView | null
}

export const isFinished = (status: DayStatus) => status === 'done' || status === 'skipped'

/**
 * Sot u mbyll: një stërvitje e datës së sotme e bërë ose e kapërcyer (V210), dhe e radhës pritet ditën tjetër. Ajo e
 * nisur dje dhe e mbyllur pas mesnate është e djeshme. E lira (V231c) nuk e mbyll ditën e programit.
 */
export const trainedOn = (sessions: readonly LocalRow[], today: string) =>
  sessions.some((session) => closesDay(session.status) && !isFree(session) && String(session.date ?? '').slice(0, 10) === today)

export async function activeProgramHome(store: LocalStore, now: Date): Promise<ActiveProgramHome | null> {
  const view = await programView(store)
  if (!view) return null
  const [snapshot, [settings], sessions, program, missed] = await Promise.all([
    trainingSnapshot(store),
    store.all('user_settings'),
    daySessions(store),
    store.get('programs', view.programId),
    readMissedInput(store),
  ])
  const { programId, overview, pointer, exercises } = view
  const current = overview.weeks[overview.currentWeek]
  const counted = overview.weeks.filter((entry) => !isTechniqueBlock(entry.blockName))
  const today = localDate(now)
  const trainedToday = trainedOn(sessions, today)
  // Dita e humbur ndjek ditën e ushqimit si te Sot (V46, V207); pas një stërvitjeje me datën e sotme, kalendarin.
  const missedUntil = trainedToday ? today : await currentFoodDate(store, now)
  const trainingDays = (settings?.training_days as number[] | undefined) ?? []
  const pause = pauseViewOn(missed.pauses ?? [], today)
  const paused = pause !== null && !pause.planned

  const blocks = [...new Map(overview.weeks.map((entry) => [entry.blockId, entry])).values()].map((first) => {
    const weeks = overview.weeks.filter((entry) => entry.blockId === first.blockId)
    return {
      id: first.blockId,
      name: first.blockName,
      weeks: weeks.length,
      doneWeeks: weeks.filter((entry) => entry.days.every((day) => isFinished(day.status))).length,
      currentWeek: !pointer.completed && first.blockId === current.blockId ? current.week : null,
    }
  })

  // Çdo stërvitje e hapur me radhë, si te harta: e para janë ato që mbeten këtë javë, pastaj java e peshave.
  const keyOf = (blockId: string, week: number, dayId: string) => `${blockId}|${week}|${dayId}`
  const open = openOrder(overview)
  const dates = pointer.completed ? [] : upcomingDates({ count: open.length, trainingDays, today: now, trainedToday, dayTypes: missed.dayTypes, pauses: missed.pauses })
  const days: ProgrammeDay[] = current.days.map((day) => {
    const plan = view.plan(current.blockId, current.week, day.dayId)
    const names = plan.slots.map((slot) => exercises[slot.exerciseId]?.name ?? '')
    const index = open.indexOf(keyOf(current.blockId, current.week, day.dayId))
    return {
      dayId: day.dayId,
      dayNumber: day.dayNumber,
      name: day.name,
      status: day.status,
      date: index >= 0 ? (dates[index] ?? null) : null,
      minutes: workoutMinutes(plan.slots),
      exercises: names,
      lead: leadExercises(plan.slots.map((slot) => exercises[slot.exerciseId])),
    }
  })

  let next: ActiveProgramHome['next'] = null
  if (snapshot && snapshot.programId === programId && !snapshot.completed) {
    const weights = snapshot.plan.slots.length > 0 ? await workoutWeights(store, snapshot.plan) : null
    const lines = snapshot.plan.slots.map((slot) => ({
      exerciseId: slot.exerciseId,
      name: snapshot.exercises[slot.exerciseId]?.name ?? '',
      sets: slot.sets,
      target: slot.target,
      weightKg: weights?.get(slot.slotId)?.weightKg ?? null,
    }))
    next = {
      dayId: pointer.dayId,
      inProgress: snapshot.session !== null,
      missedOn: snapshot.session || paused ? null : firstMissedSinceLastSession(missed, missedUntil),
      first: lines[0] ?? null,
      exercises: lines,
    }
  }

  return {
    programId: view.programId,
    programName: view.programName,
    template: view.template,
    source: program?.source === 'shortcut_to_size' ? 'shortcut_to_size' : 'custom',
    completed: pointer.completed,
    blocks,
    // Java 0 (teknika) nuk numërohet: "java 1 nga 12" për Shortcut to Size, si te lista e programeve (V97b).
    weekNumber: isTechniqueBlock(current.blockName) ? 0 : counted.indexOf(current) + 1,
    totalWeeks: counted.length,
    week: {
      blockId: current.blockId,
      blockName: current.blockName,
      blockWeeks: blocks.find((block) => block.id === current.blockId)!.weeks,
      week: current.week,
      run: pointer.run,
    },
    days,
    doneDays: current.days.filter((day) => day.status === 'done').length,
    next,
    review: await reviewOf(),
    paused: pause,
  }

  /** Peshat e javës që shqyrtohet: e treguesit kur ai është te dita e parë, përndryshe java pas saj. */
  async function reviewOf(): Promise<ActiveProgramHome['review']> {
    if (pointer.completed) return null
    const weights = await weekWeightsView(store)
    // Programi aktiv mund të ndërrohet ndërkohë (editori, sinkronizimi): peshat e një programi tjetër
    // nuk tregohen; leximi i radhës sjell programin e ri të tërë.
    const block = blocks.find((candidate) => candidate.id === weights?.week.blockId)
    if (!weights || weights.programId !== programId || !block || weights.rows.length === 0) return null
    const status = weights.rows.every((row) => row.light) ? 'light' : weights.rows.some((row) => row.decision?.status === 'postponed') ? 'postponed' : weekAccepted(weights.rows) ? 'accepted' : 'pending'
    const reviewDates = Object.fromEntries(current.days.map((day) => [day.dayId, dates[open.indexOf(keyOf(weights.week.blockId, weights.week.week, day.dayId))] ?? null]))
    return {
      week: weights.week,
      block: { blockName: block.name, blockWeeks: block.weeks, week: weights.week.week, run: pointer.run },
      template: view!.template,
      status,
      // Data më e hershme, jo e ditës së parë sipas vendit: "Bëje sot këtë" e sjell një tjetër te sot (V271e).
      startsOn: Object.values(reviewDates).reduce<Date | null>((first, date) => (date && (!first || date < first) ? date : first), null),
      dates: reviewDates,
    }
  }
}

/** Ushtrimi i parë i çdo grupi (sipas muskulit të parë kryesor), për dy grupet e para të ditës. */
function leadExercises(list: ({ name: string; primary: string[] } | undefined)[]): string[] {
  const seen = new Set<string>()
  const lead: string[] = []
  for (const exercise of list) {
    const [group] = exercise ? groupsOf(exercise.primary.slice(0, 1)) : []
    if (!exercise || !group || seen.has(group)) continue
    seen.add(group)
    lead.push(exercise.name)
    if (lead.length === 2) break
  }
  return lead
}

export interface WeekReview {
  week: WeekRef
  block: ProgramWeek
  /** `programs.template` i programit aktiv. */
  template: string | null
  /** Java para saj në program, edhe në bllokun e mëparshëm; null te java e parë. */
  previous: Omit<ProgramWeek, 'run'> | null
  /** Treguesi është te dita e parë e kësaj jave: java e kaluar sapo u mbyll. */
  closed: boolean
  days: { dayId: string; dayNumber: number; name: string; date: Date | null }[]
  rows: WeekWeightRow[]
  exercises: Record<string, { name: string; equipment: Equipment; libraryId: string | null }>
  /** Për llogarinë e çdo rreshti: kur u arrit 1RM dhe hapat e peshës. */
  history: HistorySet[]
  overrides: TrainingHistory['overrides']
  steps: TrainingHistory['weightSteps']
  /** Intervali dhe teknika e ushtrimit të parë me peshë të javës ("6–8 përsëritje, drop set"). */
  headline: { target: Target; technique: Technique } | null
}

/** "Peshat e javës" (bordi "Sugjerimi"): java që shqyrtohet me propozimet, vendimet dhe llogaritë. */
export async function weekReview(store: LocalStore, now: Date): Promise<WeekReview | null> {
  const [home, weights, view, history] = await Promise.all([activeProgramHome(store, now), weekWeightsView(store), programView(store), trainingHistory(store)])
  const review = home?.review
  // Të katër leximet duhet të jenë i njëjti program: ndërrimi i tij në mes nuk jep pamje të përzier.
  if (!review || !weights || !view || home.programId !== view.programId || weights.programId !== view.programId) return null
  const index = view.overview.weeks.findIndex((entry) => entry.blockId === weights.week.blockId && entry.week === weights.week.week)
  const entry = view.overview.weeks[index]
  if (!entry) return null
  const before = view.overview.weeks[index - 1]
  const blockWeeks = (blockId: string) => view.overview.weeks.filter((candidate) => candidate.blockId === blockId).length
  const firstWeighted = entry.days
    .flatMap((day) => view.plan(entry.blockId, entry.week, day.dayId).slots)
    .find((slot) => view.exercises[slot.exerciseId]?.tracking === 'weight_reps')
  return {
    week: weights.week,
    block: review.block,
    template: view.template,
    // Java para kësaj vlen vetëm kur u bë në këtë xhiro: pas rinisjes nga Faza 1, "Java 0 u mbyll" nuk është e vërtetë (V196).
    previous: before?.days.some((day) => day.status === 'done') ? { blockName: before.blockName, blockWeeks: blockWeeks(before.blockId), week: before.week } : null,
    closed: weights.week.blockId === view.pointer.blockId && weights.week.week === view.pointer.week,
    // E zgjedhura për sot (`next`) del e para (V271e); të tjerat mbeten te vendi i tyre, edhe ato të bëra.
    days: [...entry.days]
      .sort((a, b) => Number(b.status === 'next') - Number(a.status === 'next'))
      .map((day) => ({ dayId: day.dayId, dayNumber: day.dayNumber, name: day.name, date: review.dates[day.dayId] ?? null })),
    rows: weights.rows,
    exercises: Object.fromEntries(
      Object.values(view.exercises).map((exercise) => [exercise.id, { name: exercise.name, equipment: exercise.equipment, libraryId: exercise.libraryId }]),
    ),
    history: history.sets,
    overrides: history.overrides,
    steps: history.weightSteps,
    headline: firstWeighted ? { target: firstWeighted.target, technique: firstWeighted.technique } : null,
  }
}
