import { localDate, shiftDate } from '@/lib/calendar'
import { waterTargetMl } from '@/nutrition/water'
import type { SessionPlan } from '@/program/types'
import { closedProgrammeDates } from '@/program/week-plan'
import { sessionFoodDate } from '@/nutrition/food-day'
import { mondayOf } from '@/progress/weekly-goals'
import { ignoredStreaks, MUTE_AFTER_DAYS, type ReminderLogEntry } from '@/reminders/ignored'
import type { MutableKind, ReminderInput, ReminderToggles, SmartInput, WaterMode } from '@/reminders/plan'
import type { DayType } from '@/nutrition/targets'
import { dailyStates } from './daily-state'
import { readMissedInput } from './missed-day'
import { dayMarks, daySessions, isFree } from './session-days'
import { dayTypeFor, type NutritionDay, nutritionDay, planDay, targetsWeight } from './nutrition'
import { planWeekdays, weekdayOf } from './plan-week'
import { readProfile } from './profile'
import { readSchedule, type StoredMealPlan } from './schedule-settings'
import type { LocalStore } from './store'
import { settingsRow } from './settings-row'
import { supplementFoodIds, supplementList } from './supplements'
import { doneTodayMinutes, plannedWorkoutMinutes, queuedPlan, trainingSnapshot } from './training'
import { weatherExtraOn } from './weather-days'
import { weekWithData } from './weekly-goals'

// Cilësimet e rikujtuesve (SPEC §13) dhe të dhënat që u duhen për t'u planifikuar. Të gjitha
// cilësimet rrinë te `user_settings.reminders` (jsonb): çelësat, orët e qeta, llojet e heshtura
// dhe dita kur një lloj u ndez përsëri (V37), pa kolona të reja.

export interface ReminderSettings {
  toggles: ReminderToggles & { water: boolean; week: boolean; month: boolean }
  /** Dita ISO e matjes javore (7 = e diel). */
  measurementDay: number
  /** Intervali i qetë që zgjodhi përdoruesi; null pa interval. */
  quiet: { from: string; to: string } | null
  /** Llojet e heshtura vetë, me datën kur heshtën. */
  muted: Partial<Record<MutableKind, string>>
  /** Dita kur një lloj u ndez përsëri: ditët e injoruara para saj nuk numërohen. */
  resumed: Partial<Record<MutableKind, string>>
  /** Sa minuta para vaktit dhe stërvitjes vjen njoftimi (V79, V80); pa zgjedhje, 30. */
  lead: ReminderLead
  /** Si vjen uji (V81); pa zgjedhje, brenda njoftimit të çdo vakti. */
  water: WaterMode
}

/** Zgjedhjet e "Sa më parë" (V79); 0 = në orën e vaktit. */
export const REMINDER_LEADS = [0, 15, 30, 60] as const
export type ReminderLead = (typeof REMINDER_LEADS)[number]
export const WATER_MODES: readonly WaterMode[] = ['meals', 'behind', 'hours']

const DEFAULT_TOGGLES = { meals: true, supplements: true, training: true, measurements: true, water: true, week: true, month: true }
const TOGGLE_KEYS = Object.keys(DEFAULT_TOGGLES) as (keyof typeof DEFAULT_TOGGLES)[]
const KINDS: readonly MutableKind[] = ['meal', 'supplements', 'water']
const TIME = /^\d{2}:\d{2}$/

const dates = (value: unknown): Partial<Record<MutableKind, string>> => {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return Object.fromEntries(KINDS.filter((kind) => typeof source[kind] === 'string').map((kind) => [kind, String(source[kind]).slice(0, 10)]))
}

export async function reminderSettings(store: LocalStore): Promise<ReminderSettings> {
  const row = await settingsRow(store)
  const raw = row?.reminders && typeof row.reminders === 'object' ? (row.reminders as Record<string, unknown>) : {}
  const toggles = { ...DEFAULT_TOGGLES }
  for (const key of TOGGLE_KEYS) if (typeof raw[key] === 'boolean') toggles[key] = raw[key] as boolean
  const quiet = raw.quiet as { from?: unknown; to?: unknown } | null | undefined
  return {
    toggles,
    measurementDay: Number(row?.measurement_day ?? 7),
    quiet: quiet && typeof quiet.from === 'string' && typeof quiet.to === 'string' && TIME.test(quiet.from) && TIME.test(quiet.to) && quiet.from !== quiet.to ? { from: quiet.from, to: quiet.to } : null,
    muted: dates(raw.muted),
    resumed: dates(raw.resumed),
    lead: REMINDER_LEADS.find((value) => value === raw.lead) ?? 30,
    water: WATER_MODES.find((value) => value === raw.waterMode) ?? 'meals',
  }
}

// `patch` merr vlerat e çastit të shkrimit; pa rresht cilësimesh ende, rreshti krijohet me të paracaktuarat.
async function patchReminders(store: LocalStore, patch: (current: Record<string, unknown>) => Record<string, unknown>) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ ...DEFAULT_TOGGLES, ...current, ...patch(current) }))
  else await store.put('user_settings', { reminders: { ...DEFAULT_TOGGLES, ...patch({}) } })
}

export async function setReminderToggle(store: LocalStore, key: keyof ReminderSettings['toggles'], on: boolean) {
  await patchReminders(store, () => ({ [key]: on }))
}

export async function setReminderLead(store: LocalStore, lead: ReminderLead) {
  await patchReminders(store, () => ({ lead }))
}

export async function setWaterMode(store: LocalStore, waterMode: WaterMode) {
  await patchReminders(store, () => ({ waterMode }))
}

export async function setQuietHours(store: LocalStore, quiet: { from: string; to: string } | null) {
  await patchReminders(store, () => ({ quiet }))
}

/** Hesht llojet e injoruara 3 ditë rresht (V37). */
export async function muteReminders(store: LocalStore, kinds: readonly MutableKind[], today: string) {
  if (kinds.length === 0) return
  await patchReminders(store, ({ muted }) => ({ muted: { ...dates(muted), ...Object.fromEntries(kinds.map((kind) => [kind, today])) } }))
}

/** "Ndize përsëri": lloji vjen sërish dhe ditët e injoruara numërohen nga sot. */
export async function unmuteReminders(store: LocalStore, kind: MutableKind, today: string) {
  await patchReminders(store, (current) => {
    const muted = { ...dates(current.muted) }
    delete muted[kind]
    return { muted, resumed: { ...dates(current.resumed), [kind]: today } }
  })
}

export async function setMeasurementDay(store: LocalStore, day: number) {
  const row = await settingsRow(store)
  await store.put('user_settings', { id: row?.id, measurement_day: day })
}

/** Gjithçka që i duhet planit të rikujtuesve për 7 ditët nga `now`, me rikujtuesit e zgjuar (V37). */
export async function reminderInput(store: LocalStore, now: Date): Promise<ReminderInput> {
  const [profile, settings, supplements, snapshot, schedule, missed, workoutMinutes, doneMinutes] = await Promise.all([
    readProfile(store),
    reminderSettings(store),
    supplementList(store),
    trainingSnapshot(store),
    readSchedule(store),
    readMissedInput(store),
    plannedWorkoutMinutes(store),
    doneTodayMinutes(store),
  ])
  // Ditët me check-in (V50): rikujtuesi i stërvitjes shton "Si ndihesh?" vetëm në ditët pa të.
  const today = localDate(now)
  const checkedIn = [...(await dailyStates(store, Array.from({ length: 9 }, (_, index) => shiftDate(today, index - 1)))).keys()]
  const dayTypes: Record<string, DayType> = { ...missed.dayTypes }
  const queued = await queuedPlan(store)
  // E diela e vetme e planit është e kësaj jave. Pa asgjë për t'u përmbledhur (kushti i rrethit te Sot) nuk
  // njoftohet; çdo shkrim i ri e rinovon planin.
  const monday = mondayOf(today)
  const foodDayTypes = await foodTypes(store, now, profile.trainingDays)
  const withData = await weekWithData(store, monday)
  // Vetëm stërvitja e programit (V266d): ajo e mbetur sot pritet edhe pas një të lire ose pas "Bëje sot këtë" (V266c).
  const own = (await daySessions(store)).filter((row) => !isFree(row))
  const closedDates = [...closedProgrammeDates(dayMarks(own), missed.reopened)]
  const programmeDates = [...closedDates, ...own.filter((row) => row.status !== 'skipped').flatMap((row) => [sessionFoodDate(row, profile.wakeTime), String(row.date).slice(0, 10)])]
  return {
    from: now,
    days: 7,
    wakeTime: profile.wakeTime,
    sleepTime: profile.sleepTime,
    trainingTime: profile.trainingTime,
    workoutMinutes,
    doneWorkout: doneMinutes === null ? null : { date: localDate(store.now()), minutes: doneMinutes },
    trainingDays: profile.trainingDays,
    toggles: settings.toggles,
    measurementDay: settings.measurementDay,
    nextWorkout: snapshot && !snapshot.pointer.completed ? workoutOf(snapshot.plan, snapshot.template) : null,
    queuedWorkout: queued && workoutOf(queued, snapshot?.template ?? null),
    supplements,
    dayTypes,
    foodDayTypes,
    trainingTimes: schedule.trainingTimes,
    mealPlan: schedule.plan,
    startedOn: missed.startedOn,
    programmeFrom: missed.programmeFrom,
    pauses: missed.pauses,
    gaps: missed.gaps,
    sessionDates: missed.sessionDates,
    closedDates,
    programmeDates,
    trainedDates: missed.trainedDates,
    checkedIn,
    comeback: true,
    emptyWeeks: withData ? [] : [monday],
    smart: await smartInput(store, now, settings, foodDayTypes, schedule.plan),
  }
}

const workoutOf = ({ blockName, blockWeeks, week, run, dayNumber, dayName }: SessionPlan, template: string | null) => ({ blockName, blockWeeks, week, run, dayNumber, dayName, template })

/** Datat e planit: nga dita e djeshme, se vaktet pas mesnate i përkasin asaj. */
const planDates = (now: Date) => Array.from({ length: 8 }, (_, index) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + index - 1)))

/** Lloji i çdo dite siç e tregon Ushqimi (V260f): i zgjedhuri me dorë, ditët e stërvitjes jashtë pauzës, ose një stërvitje e bërë. */
async function foodTypes(store: LocalStore, now: Date, trainingDays: number[]): Promise<Record<string, DayType>> {
  return Object.fromEntries(await Promise.all(planDates(now).map(async (date) => [date, (await dayTypeFor(store, date, trainingDays)).dayType] as const)))
}

/**
 * Rikujtuesit në ditë për vaktet dhe suplementet bashkë (V37): 5 që nga vala 3 (28.11.2026), sa vaktet më të
 * shumta të "Si ha ti" (V68), që çdo vakt të ketë njoftimin e vet. Uji, stërvitja dhe "Mbyll ditën" nuk numërohen.
 */
export const MAX_DAILY_REMINDERS = 5

async function smartInput(
  store: LocalStore,
  now: Date,
  settings: ReminderSettings,
  types: Readonly<Record<string, DayType>>,
  { skipped, logging, ...mealPlan }: StoredMealPlan,
): Promise<SmartInput> {
  const dates = planDates(now)
  const [diary, supplementLogs, water, weightKg, trainingDay, restDay, supplementFoods, weatherExtras] = await Promise.all([
    Promise.all(dates.map((date) => store.where('diary_entries', 'date', date))),
    Promise.all(dates.map((date) => store.where('supplement_logs', 'date', date))),
    Promise.all(dates.map((date) => store.where('water_logs', 'date', date))),
    targetsWeight(store, localDate(now)),
    planDay(store, 'training', now),
    planDay(store, 'rest', now),
    supplementFoodIds(store),
    // Vetëm datat me temperaturë të ruajtur marrin shtesën e vapës (V127); datat e ardhshme jo.
    Promise.all(dates.map((date) => weatherExtraOn(store, date))),
  ])
  const planOf = (day: NutritionDay) =>
    Object.fromEntries(
      day.meals.map((meal) => [
        meal.meal,
        { items: meal.template.map((line) => ({ name: line.name, sourceId: line.sourceId })), kcal: meal.templateTotals.kcal, proteinG: meal.templateTotals.proteinG },
      ]),
    )
  // Datat që ndjekin ditën e javës (V237c) kanë vaktet e veta.
  const own = planWeekdays(mealPlan)
  const dated = await Promise.all(dates.filter((date) => own.includes(weekdayOf(date))).map(async (date) => [date, planOf(await nutritionDay(store, date, now))] as const))
  return {
    maxDaily: MAX_DAILY_REMINDERS,
    logged: {
      // Proteina e shënuar "E mora" nuk e bën vaktin të regjistruar.
      // Një vakt i kapërcyer (V71) është i mbyllur: nuk vjen rikujtues për të.
      meals: [
        ...diary
          .flat()
          .filter((row) => !supplementFoods.has(String(row.food_id)))
          .map((row) => `${String(row.date)}|${String(row.meal)}`),
        ...Object.entries(skipped).flatMap(([date, meals]) => meals.map((meal) => `${date}|${meal}`)),
      ],
      supplements: supplementLogs.flat().map((row) => `${String(row.date)}|${String(row.timing)}|${String(row.supplement_id)}`),
      water: Object.fromEntries(
        dates.map((date, index) => [
          date,
          water[index]
            .map((row) => ({ ml: Number(row.ml ?? 0), at: Date.parse(String(row.logged_at)) }))
            .filter((entry) => entry.ml > 0 && Number.isFinite(entry.at))
            .sort((a, b) => a.at - b.at),
        ]),
      ),
    },
    lead: settings.lead,
    water: settings.water,
    closeDay: { only: logging === 'evening' },
    quiet: settings.quiet,
    muted: Object.fromEntries(Object.keys(settings.muted).map((kind) => [kind, true])),
    waterTargets: weightKg === null ? {} : Object.fromEntries(dates.map((date, index) => [date, waterTargetMl(weightKg, types[date], weatherExtras[index])])),
    plan: { training: planOf(trainingDay), rest: planOf(restDay) },
    dated: Object.fromEntries(dated),
  }
}

/**
 * Heshtja vetë (V37): llojet që telefoni i tregoi 3 ditë rresht pa asnjë prekje dhe pa regjistrim
 * heshtin; kthen llojet që sapo heshtën.
 */
export async function muteIgnored(store: LocalStore, log: readonly ReminderLogEntry[], today: string): Promise<MutableKind[]> {
  if (log.length === 0) return []
  const settings = await reminderSettings(store)
  const dates = [...new Set(log.map((entry) => entry.date).filter(Boolean))]
  const supplementFoods = await supplementFoodIds(store)
  const facts = new Map(
    await Promise.all(
      dates.map(async (date) => {
        const [diary, supplements, water] = await Promise.all([
          store.where('diary_entries', 'date', date),
          store.where('supplement_logs', 'date', date),
          store.where('water_logs', 'date', date),
        ])
        return [
          date,
          {
            // Proteina e shënuar "E mora" nuk e bën vaktin të regjistruar.
            meals: new Set(diary.filter((row) => !supplementFoods.has(String(row.food_id))).map((row) => String(row.meal))),
            supplements: new Set(supplements.map((row) => String(row.timing))),
            // SPEC §13: asnjë regjistrim atë ditë; një gotë e vetme mjafton.
            water: water.some((row) => Number(row.ml ?? 0) > 0),
          },
        ] as const
      }),
    ),
  )
  const isLogged = (entry: ReminderLogEntry) => {
    const day = facts.get(entry.date)
    if (!day) return false
    const meal = entry.key.split('|')[2] ?? ''
    if (entry.kind === 'meal') return day.meals.has(meal)
    if (entry.kind === 'supplements') return day.supplements.has(meal)
    return entry.kind === 'water' ? day.water : true
  }
  const streaks = ignoredStreaks(log, isLogged, today, settings.resumed)
  const kinds = (Object.keys(streaks) as MutableKind[]).filter((kind) => streaks[kind] >= MUTE_AFTER_DAYS && !settings.muted[kind])
  await muteReminders(store, kinds, today)
  return kinds
}
