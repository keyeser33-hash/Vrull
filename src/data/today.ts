import { localDate, weekRange } from '@/lib/calendar'
import { dayTheme, type DayTheme } from '@/progress/history'
import { planSetCounts } from '@/program/extra-work'
import { MUSCLE_GROUPS, type MuscleGroup } from '@/program/muscles'
import { daysOn, inGap, isMissed, isTrainingDay, missedYesterday } from '@/program/missed-day'
import { isPaused, type PauseSpan } from '@/program/pause'
import { recoveryFor, type RecoveryStatus } from '@/program/recovery'
import { upcomingDates, workoutMinutes } from '@/program/week-plan'
import type { ProgramWeek, Target, Tracking } from '@/program/types'
import type { MealKey } from '@/nutrition/meals'
import { weekCardMonday } from '@/progress/weekly-goals'
import { weekWithData } from './weekly-goals'
import { readDailyChoice } from './daily-state'
import { sessionWeights } from './free-session'
import { readMissedInput } from './missed-day'
import { type PauseView, pauseViewOn } from './pause'
import { minutesInFoodDay, sessionFoodDate } from '@/nutrition/food-day'
import { currentFoodDate, dayTargets, nutritionDay, sessionsOfDay } from './nutrition'
import { readProfile } from './profile'
import { readSchedule, trainingTimeOn } from './schedule-settings'
import { workoutTime } from './workout-time'
import { isFree } from './session-days'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { skippedToday, trainingHistory, trainingSnapshot, type TrainingSnapshot } from './training'
import { pendingWeights } from '@/progress/week-weights'
import { weekWeightsView } from './week-weights'
import { type WelcomeBack, measuresOn, welcomeBack } from './welcome-back'

// Ekrani Sot (V2-E1-06, bordi "Sot"): çfarë i duhet nga baza lokale, në një vend. Java kalendarike
// me ditët e bëra dhe të pushimit, stërvitja e radhës me kohëzgjatjen (`workoutMinutes`, si te
// Programi), grupin kryesor, rikuperimin e tij dhe ushtrimin ku nis (me peshën e javës nga
// `workoutWeights`, si te seanca dhe Programi), dhe proteina e sotme (§9).
// Gatishmëria, uji, faktet, sfida dhe miqtë vijnë me Etapat 3 dhe 4.

/** missed: ditë stërvitjeje e kaluar pa seancë (V38). */
export type TodayDayState = 'done' | 'rest' | 'planned' | 'missed'

export interface TodayWeekDay {
  /** "2026-11-02" */
  date: string
  /** Dita ISO: 1 = e hënë ... 7 = e diel. */
  weekday: number
  /** Dita e muajit. */
  day: number
  state: TodayDayState
  today: boolean
  /** Seanca e mbyllur e ditës, që prekja e saj ta hapë: e fundit, kur janë disa; e lira (V231) vetëm pa një të programit. */
  sessionId: string | null
}

const isoWeekday = (date: Date) => date.getDay() || 7
const atNoon = (date: string) => new Date(`${date}T12:00:00`)
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12)

/**
 * Java kalendarike (e hënë–e diel) që përmban `now`: një ditë me seancë të mbyllur është e bërë;
 * një ditë jashtë ditëve të stërvitjes është pushim; të tjerat janë ditë stërvitjeje. Seancat vijnë
 * me radhën e mbylljes: e fundit e një dite është ajo që hapet.
 */
export function calendarWeek(
  now: Date,
  trainingDays: number[],
  completed: { date: string; id: string; free?: boolean }[],
  missed: (date: string) => boolean = () => false,
  /** Ditë me lloj të zgjedhur (stërvitja e shtyrë, V50): vlen mbi ditët e stërvitjes të profilit. */
  dayTypes: Readonly<Record<string, 'training' | 'rest'>> = {},
  /** Ditë e lirë: e kaluar, para nisjes së programit (V214). */
  free: (date: string) => boolean = () => false,
  /** Ditët e stërvitjes që vlenin në një datë (V253c). */
  daysFor: (date: string) => readonly number[] = () => trainingDays,
): TodayWeekDay[] {
  const [monday] = weekRange(now)
  const today = localDate(now)
  const done = new Map([...completed.filter((session) => session.free), ...completed.filter((session) => !session.free)].map((session) => [session.date, session.id]))
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(atNoon(monday), index)
    const key = localDate(date)
    const weekday = isoWeekday(date)
    return {
      date: key,
      weekday,
      day: date.getDate(),
      state: done.has(key) ? 'done' : free(key) ? 'rest' : missed(key) ? 'missed' : (dayTypes[key] ? dayTypes[key] === 'training' : daysFor(key).includes(weekday)) ? 'planned' : 'rest',
      today: key === today,
      sessionId: done.get(key) ?? null,
    }
  })
}

/** Dita e parë pas sotme që është ditë stërvitjeje; null pa ditë stërvitjeje dhe në një pauzë pa datë kthimi (V233). */
export function nextTrainingDate(now: Date, trainingDays: number[], dayTypes: Readonly<Record<string, 'training' | 'rest'>> = {}, pauses: readonly PauseSpan[] = []): string | null {
  const [next] = upcomingDates({ count: 1, trainingDays, today: now, trainedToday: true, dayTypes, pauses })
  return next ? localDate(next) : null
}

export interface FocusGroup {
  group: MuscleGroup
  /** Çelësat kryesorë të stërvitjes brenda grupit: ku shikon modeli 3D. */
  keys: string[]
}

/**
 * Grupi kryesor: grupi i muskujve kryesorë të ushtrimit të parë që ka muskuj të njohur, me të gjithë
 * çelësat kryesorë të stërvitjes që bien brenda tij. Jep rikuperimin e kartës dhe ku shikon modeli 3D.
 */
export function mainGroup(slots: { exerciseId: string }[], exercises: Record<string, { primary: string[] } | undefined>): FocusGroup | null {
  const primary = [...new Set(slots.flatMap((slot) => exercises[slot.exerciseId]?.primary ?? []))]
  for (const slot of slots) {
    for (const key of exercises[slot.exerciseId]?.primary ?? []) {
      const group = MUSCLE_GROUPS.find((candidate) => candidate.keys.includes(key))
      if (group) return { group, keys: primary.filter((candidate) => group.keys.includes(candidate)) }
    }
  }
  return null
}

/**
 * train: ditë stërvitjeje; session: seanca e nisur; rest: ditë pushimi; done: stërvitja e sotme u mbyll;
 * skipped: stërvitja u kapërcye sot (V210), deri në fund të ditës; completed: programi u përfundua; none: pa program aktiv.
 */
export type TodayMode = 'train' | 'session' | 'rest' | 'done' | 'skipped' | 'completed' | 'none'

export interface TodayExercise {
  name: string
  tracking: Tracking
  target: Target
  /** Pesha e javës (vendimi i përdoruesit ose propozimi); null kur zgjidhet te seti. */
  weightKg: number | null
  /** Pesha e javës kur seanca e parë pas pushimit e ul `weightKg` në 90% (V43): "55 në vend të 62,5"; përndryshe null. */
  weekKg: number | null
  /** Pesha e nisjes që hap seanca kur `weightKg` është null (V212); null kur app-i nuk propozon asgjë. */
  startKg: number | null
}

export interface TodayWorkout {
  /** "Dita e gjoksit": si te historiku, nga muskuli kryesor i ushtrimit të parë. */
  theme: DayTheme | null
  exercises: number
  sets: number
  minutes: number
  /** Setet e ruajtura te seanca e hapur, edhe ato shtesë. */
  loggedSets: number
  /** Setet shtesë të bëra (V241): `sets` numëron vetëm planin. */
  extraSets: number
  /** Muskujt kryesorë të gjithë stërvitjes (modeli 3D). */
  primary: string[]
  focus: FocusGroup | null
  /** Rikuperimi i grupit kryesor (§11). */
  recovery: RecoveryStatus | null
  /** Ushtrimi ku nis stërvitja, ose ku mbeti seanca e hapur. */
  first: TodayExercise | null
}

export interface TodayView {
  /** Ora e telefonit kur u lexua pamja (data te kreu). */
  now: Date
  mode: TodayMode
  snapshot: TrainingSnapshot | null
  week: TodayWeekDay[]
  /**
   * Java e programit e rripit dhe e kreut (V214): e stërvitjes së fundit të bërë në këtë javë kalendarike, edhe kur
   * treguesi ka kaluar; pa të, ajo e stërvitjes së radhës. Null pa program.
   */
  programWeek: (ProgramWeek & { blockId: string; template: string | null }) | null
  /** Dita e radhës e stërvitjes pas sotme (dita e pushimit, pas mbylljes). */
  nextDate: string | null
  /** Stërvitja e kapërcyer sot, me "Ktheje" (V210), edhe kur kapërcimi mbylli programin; null kur nuk ka. */
  skipped: Awaited<ReturnType<typeof skippedToday>>
  /** Asnjë set i ruajtur ende: stërvitja e parë. */
  firstEver: boolean
  workout: TodayWorkout | null
  protein: { eatenG: number; targetG: number | null }
  /** Ushqimi i ditës së ushqimit (V46): kaloritë dhe proteina kundrejt objektivave, dhe vakti i radhës. */
  food: TodayFood
  /** Vaktet e orarit të ditës së ushqimit (V35), me çfarë u ngrënë, dhe orët e zgjimit e të gjumit (ritmi i ditës, V57). */
  meals: TodayMeal[]
  wakeTime: string
  sleepTime: string
  /** Çasti i tanishëm në minuta nga mesnata e ditës së ushqimit (V46). */
  nowMinutes: number
  /** Ora e stërvitjes së sotme (V35) dhe e ditës së radhës: "Sot · 17:15 · Stërvitja 1". */
  trainingTime: string
  nextTime: string | null
  /**
   * Karta "Java jote" (V43, SPEC §0.3c): e hëna e javës që përmbledh, nga e diela 20:00 deri në fund të
   * së hënës (`weekCardMonday`); null jashtë saj, për një javë para nisjes ose pa asnjë të dhënë (V220d).
   */
  weekCard: string | null
  /** Data e ushqimit dhe e ujit, dhe nëse sot është ditë stërvitjeje (objektivi i ujit, V36). */
  date: string
  trainingDay: boolean
  /** Pyetja e ditës së humbur (V38): dje ishte ditë stërvitjeje pa seancë; null kur nuk ka. */
  missed: TodayMissed | null
  /**
   * "Mirë se u ktheve" (V43): 7 ditë ose më shumë pa seancë të mbyllur, me një program me stërvitje;
   * null kur nuk ka. Zë vendin e kartës së ditës së humbur. Çelësi: `setLighterFirstSession`.
   */
  welcomeBack: WelcomeBack | null
  /**
   * "Shtyje për nesër" (V50, V2-E3-06): stërvitja e sotme kalon nesër; sot është ditë pushimi (`mode: 'rest'`,
   * `nextDate` nesër) deri në "Ktheje për sot". Nuk vlen pasi seanca ka nisur.
   */
  postponed: boolean
  /** Një stërvitje e lirë u mbyll sot (V231): rreshti "E bërë" del edhe kur stërvitja e programit pret ende. */
  freeDone: boolean
  /** Stërvitjet e lira të mbyllura të ditës së ushqimit, me orën e nisjes, për vijën e ditës (V260g). */
  freeWorkouts: { sessionId: string; time: string; minutes: number }[]
  /** Rreshtat "E bërë sot", sipas mbylljes: stërvitja e fundit e programit dhe e fundit e lirë (V231c). */
  doneToday: string[]
  /**
   * Pauza (V233), sot ose nga nesër pas një stërvitjeje: karta e saj zë vendin e stërvitjes, ose del mbi kartën e programit
   * të mbaruar. Null me seancë të hapur.
   */
  paused: PauseView | null
  /**
   * Peshat e reja të javës së stërvitjes së radhës që presin vendimin (V23); 0 jashtë ditës së pushimit ose të
   * bërë, dhe kur java që shqyrtohet nuk është java e stërvitjes së radhës. Rreshti "N pesha të
   * reja" hap peshat e javës (§0.3f).
   */
  pendingWeights: number
  /**
   * Pas mesnate, sa kohë dita e ushqimit është ende ajo e djeshme (V251f): stërvitja e mbyllur e asaj dite, që vija e ditës
   * dhe rreshti "E bërë" të flasin për të njëjtën ditë si ushqimi; null përndryshe.
   */
  doneBefore: { sessionId: string; time: string } | null
}

/** Një vakt i orarit të ditës së ushqimit, për ritmin e ditës dhe segmentet e proteinës. */
export interface TodayMeal {
  meal: MealKey
  time: string
  /** Minutat nga mesnata e ditës së ushqimit (pas mesnate mbi 1440). */
  minutes: number
  /** Ka regjistrim ushqimi (proteina e shënuar "E mora" nuk e bën vaktin të ngrënë, V39). */
  eaten: boolean
  /** "E kapërceva" (V71): i mbyllur pa ushqim. */
  skipped: boolean
  kcal: number
  proteinG: number
}

export interface TodayFood {
  kcal: number
  targetKcal: number | null
  proteinG: number
  targetProteinG: number | null
  /** Vakti i radhës me orën ("Snack pasdite, 17:45"); null kur s'ka më vakte sot. */
  next: { meal: MealKey; time: string } | null
}

export interface TodayMissed {
  /** Dita e humbur. */
  date: string
  /** Sa ditë stërvitjeje rresht janë humbur deri dje. */
  streak: number
  /** Ora e stërvitjes nëse bëhet sot. */
  time: string
  /** Ajo orë ka kaluar: "Po, tani" nis stërvitjen (V207). */
  timePassed: boolean
  /** Kaloritë e sotme si ditë stërvitjeje. */
  trainingKcal: number | null
}

/** Sot ka stërvitje të radhës: dita e stërvitjes ose seanca e nisur. */
export const isTrainingMode = (view: Pick<TodayView, 'mode'>) => view.mode === 'train' || view.mode === 'session'

const clockMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Stërvitja e fundit e mbyllur e asaj dite ushqimi (V207), e programit para së lirës, me orën e nisjes si te Ushqimi. */
function doneOn(sessions: readonly LocalRow[], date: string, wakeTime: string): TodayView['doneBefore'] {
  const done = sessions
    .filter((row) => row.status === 'completed' && sessionFoodDate(row, wakeTime) === date)
    .sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at)))
  const last = done.findLast((row) => !isFree(row)) ?? done.at(-1)
  if (!last) return null
  const started = new Date(String(last.started_at ?? last.ended_at))
  return { sessionId: last.id, time: `${String(started.getHours()).padStart(2, '0')}:${String(started.getMinutes()).padStart(2, '0')}` }
}

export async function todayView(store: LocalStore): Promise<TodayView> {
  const now = store.now()
  const today = localDate(now)
  // Ushqimi dhe uji ndjekin ditën e ushqimit (V46); stërvitja dhe java mbeten sipas kalendarit.
  const eatingDate = await currentFoodDate(store, now)
  const [snapshot, history, profile, sessions, nutrition, schedule] = await Promise.all([
    trainingSnapshot(store),
    trainingHistory(store),
    readProfile(store),
    store.all('workout_sessions'),
    nutritionDay(store, eatingDate, now),
    readSchedule(store),
  ])
  const completed = sessions
    .filter((row) => row.status === 'completed')
    .sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at)))
    .map((row) => ({ date: String(row.date), id: row.id, free: isFree(row) }))
  // E lira (V231c) e bën ditën te rripi, por stërvitja e programit mbetet ajo e radhës.
  const doneHere = completed.filter((session) => session.date === today)
  const programmeDone = doneHere.some((session) => !session.free)
  const freeDone = doneHere.some((session) => session.free)
  // Dita e humbur ndjek ditën e ushqimit (V46): dita e stërvitjes nuk ka mbaruar para ndërrimit të saj.
  // Shtyrja lexohet me datën e kalendarit, atë që tregon karta.
  const [choice, missedInput] = await Promise.all([readDailyChoice(store, today), readMissedInput(store)])
  // Stërvitja e shtyrë (V50): sot pushim dhe nesër stërvitje; llojet e ditëve i ka `readMissedInput` (V214).
  const postponedHere = choice?.choice === 'tomorrow'
  const pauses = missedInput.pauses ?? []
  // Pa program me stërvitje (asnjë, ose i mbaruar) nuk ka ditë të humbura.
  const programmeOpen = !!snapshot && !snapshot.completed
  const week = calendarWeek(
    now,
    profile.trainingDays,
    completed,
    (date) => programmeOpen && isMissed(missedInput, date, eatingDate),
    missedInput.dayTypes,
    // Para nisjes së programit, ose para hapave të parë të një përdoruesi të ri, s'kishte stërvitje; as në pauzë (V233).
    (date) => isPaused(pauses, date) || (missedInput.dayTypes[date] === undefined && inGap(missedInput.gaps, date)) || (date < eatingDate && [missedInput.programmeFrom, missedInput.startedOn].some((from) => !!from && date < from)),
    (date) => daysOn(missedInput, date),
  )
  const question = programmeOpen && !snapshot.session && !isPaused(pauses, today) ? missedYesterday(missedInput, eatingDate) : null
  // Orët brenda ditës së ushqimit: pas orës së gjumit nuk pyetet; pas orës së stërvitjes "Po" do të thotë tani.
  const nowMinutes = minutesInFoodDay(now, eatingDate)
  const trainingAt = trainingTimeOn(schedule, eatingDate)
  const wake = clockMinutes(profile.wakeTime)
  let sleep = clockMinutes(profile.sleepTime)
  if (sleep <= wake) sleep += 1440
  let training = clockMinutes(trainingAt)
  if (training < wake - 60) training += 1440
  const missed: TodayMissed | null =
    question && nowMinutes < sleep
      ? { ...question, time: trainingAt, timePassed: nowMinutes > training, trainingKcal: (await dayTargets(store, eatingDate, 'training'))?.kcal ?? null }
      : null
  const trainingToday = !postponedHere && isTrainingDay(missedInput, today)
  // Me seancën të hapur "Mirë se u ktheve" matet në datën e saj, si peshat (`workoutWeights`).
  const openRow = snapshot?.session ? await store.get('workout_sessions', snapshot.session.id) : undefined
  const openDate = openRow && (await measuresOn(store, openRow)) ? openRow.date : null
  // Pauza (V233): me një seancë të nisur sot, ose me sete, ajo mbetet karta e ditës. Vlen edhe pas fundit të programit
  // dhe pa program, sepse Ushqimi e ndjek ende dhe vetëm karta e mbyll.
  const paused = snapshot?.session && (snapshot.session.sets.length > 0 || String(openRow?.date).slice(0, 10) === today) ? null : pauseViewOn(pauses, today)
  const pausedToday = isPaused(pauses, today)
  const back = programmeOpen && !pausedToday ? await welcomeBack(store, openDate ? String(openDate).slice(0, 10) : today) : null
  // Pa seancë të nisur dhe pa stërvitje të bërë sot, "Shtyje për nesër" vlen; stërvitja e radhës është nesër.
  const postponed = postponedHere && !pausedToday && programmeOpen && !snapshot.session && !programmeDone
  // Me seancë të hapur ose pas një stërvitjeje të bërë sot, kapërcimi nuk është më lajmi i ditës.
  const skipped = !snapshot || snapshot.session || programmeDone ? null : await skippedToday(store)
  const nextDate = nextTrainingDate(now, profile.trainingDays, missedInput.dayTypes, pauses)
  // Vetëm seancat e xhiros së tanishme të programit aktiv.
  const lastDone = sessions
    .filter(
      (row) =>
        row.status === 'completed' &&
        !!snapshot &&
        row.program_id === snapshot.programId &&
        Number(row.run ?? 1) === snapshot.pointer.run &&
        String(row.date) >= week[0].date &&
        String(row.date) <= week[6].date,
    )
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.ended_at).localeCompare(String(b.ended_at)))
    .at(-1)
  const doneBlock = lastDone ? await store.get('program_blocks', String(lastDone.block_id)) : undefined
  // Programi i mbaruar nuk ka javë; pas kapërcimit kreu mban javën e sotme, jo atë të stërvitjes që vjen (V210).
  const programWeek: TodayView['programWeek'] = skipped
    ? { ...skipped.plan, template: skipped.template }
    : !snapshot || snapshot.completed
      ? null
      : doneBlock
        ? { blockId: doneBlock.id, blockName: String(doneBlock.name), blockWeeks: Number(doneBlock.weeks), week: Number(lastDone!.week ?? 1), run: snapshot.pointer.run, template: snapshot.template }
        : { ...snapshot.plan, template: snapshot.template }
  const base = {
    skipped,
    now,
    snapshot,
    programWeek,
    week,
    nextDate,
    firstEver: history.sets.length === 0,
    protein: { eatenG: Math.round(nutrition.totals.proteinG), targetG: nutrition.targets ? Math.round(nutrition.targets.proteinG) : null },
    food: {
      kcal: Math.round(nutrition.totals.kcal),
      targetKcal: nutrition.targets ? Math.round(nutrition.targets.kcal) : null,
      proteinG: Math.round(nutrition.totals.proteinG),
      targetProteinG: nutrition.targets ? Math.round(nutrition.targets.proteinG) : null,
      next: nutrition.next ? { meal: nutrition.next.meal, time: nutrition.next.time } : null,
    },
    meals: nutrition.meals.map((slot) => ({ meal: slot.meal, time: slot.time, minutes: slot.minutes, eaten: slot.status === 'done', skipped: slot.status === 'skipped', kcal: Math.round(slot.totals.kcal), proteinG: Math.round(slot.totals.proteinG) })),
    wakeTime: profile.wakeTime,
    sleepTime: profile.sleepTime,
    nowMinutes,
    trainingTime: trainingTimeOn(schedule, today),
    nextTime: nextDate ? trainingTimeOn(schedule, nextDate) : null,
    weekCard: await weekWithData(store, weekCardMonday(now)),
    date: eatingDate,
    trainingDay: nutrition.dayType === 'training',
    missed,
    welcomeBack: back,
    postponed,
    doneBefore: eatingDate === today ? null : doneOn(sessions, eatingDate, profile.wakeTime),
    paused,
    freeDone,
    freeWorkouts: await Promise.all(
      (await sessionsOfDay(store, eatingDate))
        .filter((row) => isFree(row) && row.status === 'completed')
        .map(async (row) => ({ sessionId: row.id, ...(await workoutTime(store, schedule, eatingDate, row)) })),
    ),
    doneToday: doneHere.filter((session, index) => !doneHere.slice(index + 1).some((later) => later.free === session.free)).map((session) => session.id),
  }
  if (!snapshot) return { ...base, pendingWeights: 0, mode: 'none', workout: null }

  const { plan, exercises, session } = snapshot
  const mode: TodayMode = snapshot.completed
    ? 'completed'
    : session
      ? 'session'
      : programmeDone
        ? 'done'
        : skipped
          ? 'skipped'
          : trainingToday
          ? 'train'
          : 'rest'
  if (mode === 'completed') return { ...base, pendingWeights: 0, mode, workout: null }

  const primary = [...new Set(plan.slots.flatMap((slot) => exercises[slot.exerciseId]?.primary ?? []))]
  const focus = mainGroup(plan.slots, exercises)
  const recovery = focus ? (recoveryFor([focus.group], primary, history.worked, now)[0]?.status ?? null) : null
  const logged = (slotId: string) => session?.sets.filter((set) => set.slotId === slotId).length ?? 0
  const current = plan.slots.find((slot) => logged(slot.slotId) < slot.sets) ?? plan.slots[0]
  const counts = planSetCounts(plan.slots.map((slot) => ({ slot, done: logged(slot.slotId) })))
  let first: TodayExercise | null = null
  if (current) {
    const exercise = exercises[current.exerciseId]
    const weight = (await sessionWeights(store, snapshot)).get(current.slotId)
    first = {
      name: exercise?.name ?? '',
      tracking: exercise?.tracking ?? 'weight_reps',
      target: current.target,
      weightKg: weight?.weightKg ?? null,
      weekKg: weight?.weekKg ?? null,
      startKg: weight?.start?.weightKg ?? null,
    }
  }
  // Stërvitja e radhës me peshat e javës së vet që presin vendimin: vetëm kur Sot e tregon si rresht (pushim, e bërë).
  const review = mode === 'rest' || mode === 'done' || mode === 'skipped' ? await weekWeightsView(store) : null
  const awaiting = review && review.week.blockId === plan.blockId && review.week.week === plan.week ? pendingWeights(review.rows) : 0
  return {
    ...base,
    pendingWeights: awaiting,
    mode,
    workout: {
      theme: dayTheme(exercises[plan.slots[0]?.exerciseId ?? '']?.primary ?? []),
      exercises: plan.slots.length,
      sets: counts.total,
      minutes: workoutMinutes(plan.slots),
      loggedSets: session?.sets.length ?? 0,
      extraSets: counts.extra,
      primary,
      focus,
      recovery,
      first,
    },
  }
}
