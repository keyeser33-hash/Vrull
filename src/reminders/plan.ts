import type { I18n } from '@/i18n'
import { foodDayRange } from '@/health/days'
import { shiftDate } from '@/lib/calendar'
import { foodName, mealName, missedNo, nameInSentence, programDayName, programDayNameInSentence, programWeekLabel, supplementName } from '@/i18n/domain'
import { JIM_FOODS, JIM_MEALS } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import { foodDayPath } from '@/nutrition/food-route'
import { type MealPlan, mealSchedule } from '@/nutrition/schedule'
import { type SupplementDef, supplementHoursOf } from '@/nutrition/supplements'
import type { DayType } from '@/nutrition/targets'
import { GLASS_ML } from '@/nutrition/water'
import { isTrainingDay, type MissedInput, missedYesterday } from '@/program/missed-day'
import { isPaused, type PauseSpan, returnsOn } from '@/program/pause'
import { WEEK_CARD_HOUR } from '@/progress/weekly-goals'

// Rikujtuesit (SPEC §13), pa UI: njoftimet e ditëve të ardhshme sipas orarit të vakteve, të
// suplementeve, të stërvitjes dhe të matjes javore. Telefoni i planifikon dhe i rinovon sa herë
// hapet app-i ose ndryshojnë cilësimet, stërvitja e radhës ose suplementet. Tekstet vijnë në gjuhën
// e app-it në kohën e planifikimit ('reminders.notify.*'), si njoftimi i pushimit.

/** Stërvitja e radhës, që njoftimi i mëngjesit ta thotë: "Faza 1 · Java 2 · Stërvitja 3". */
export interface NextWorkout {
  blockName: string | null
  blockWeeks: number
  week: number
  run: number
  dayNumber: number
  /** Emri i ditës së programit ("Shpinë, biceps, bark"), për njoftimin e ditës së humbur. */
  dayName?: string
  /** `programs.template` i programit: emrat përkthehen vetëm kur vjen nga një shabllon. */
  template?: string | null
}

export interface ReminderToggles {
  meals: boolean
  supplements: boolean
  training: boolean
  measurements: boolean
  /** Uji sipas ritmit (V37); pa vlerë, i ndezur. */
  water?: boolean
  /** "Java jote është gati" të dielën në 20:00 (V43); pa vlerë, i ndezur. */
  week?: boolean
  /** "Raporti i muajit është gati" në datën 1 në 09:00 (V120); pa vlerë, i ndezur. */
  month?: boolean
}

/** Llojet që heshtin vetë pas 3 ditëve të injoruara (V37). */
export type MutableKind = 'meal' | 'supplements' | 'water'

/** Rikujtuesit e zgjuar (V37, SPEC §13). Pa to, plani mbetet si te 0.20 (çdo vakt, pa butona). */
type PlannedMeals = Partial<Record<MealKey, { items: readonly { name: string; sourceId: string | null }[]; kcal: number; proteinG: number }>>

export interface SmartInput {
  /** Njoftimet e vakteve dhe suplementeve në ditë; uji (një në ditë), stërvitja dhe matja nuk numërohen. */
  maxDaily: number
  /** Çfarë është regjistruar: "data|vakti" për vaktet, "data|vakti|suplementi" për suplementet, uji sipas datës (ml dhe ora, ms). */
  logged: { meals: readonly string[]; supplements: readonly string[]; water: Readonly<Record<string, readonly { ml: number; at: number }[]>> }
  /** Intervali i qetë që zgjedh përdoruesi ("12:30"–"14:00"); njoftimet bien në fund të tij. */
  quiet: { from: string; to: string } | null
  muted: Readonly<Partial<Record<MutableKind, true>>>
  /** Sa minuta para orës vjen njoftimi i vaktit dhe i dyti i stërvitjes (V79, V80); pa vlerë, në orën e vaktit. */
  lead?: number
  /** Uji (V81): kur je prapa ritmit (si te V37), brenda njoftimit të çdo vakti, ose çdo 2 orë. Pa vlerë, 'behind'. */
  water?: WaterMode
  /** "Mbyll ditën" (V82): njoftim `CLOSE_BEFORE_SLEEP` minuta para gjumit kur ka vakte pa shënuar; `only`: vaktet e ditës heshtin (V69, "në mbrëmje"). */
  closeDay?: { only: boolean }
  /** Objektivi i ujit sipas datës; pa të, pa rikujtues uji. */
  waterTargets: Readonly<Record<string, number>>
  /** Plani im sipas llojit të ditës: artikujt dhe makrot e çdo vakti; pa të, plani i Jimit. */
  plan: Readonly<Partial<Record<DayType, PlannedMeals>>>
  /** Plani i datave që ndjekin ditën e javës (V237c); vlen mbi `plan`. */
  dated?: Readonly<Record<string, PlannedMeals>>
}

export interface ReminderInput {
  from: Date
  days: number
  wakeTime: string
  sleepTime: string
  trainingTime: string
  /** Ditët ISO (1 = e hënë ... 7 = e diel). */
  trainingDays: number[]
  toggles: ReminderToggles
  measurementDay: number
  /** Stërvitja e radhës, për ditën e parë të stërvitjes. */
  nextWorkout: NextWorkout | null
  /** Radha e programit nga nesër, kur `nextWorkout` u zgjodh vetëm për sot (V242). */
  queuedWorkout?: NextWorkout | null
  /** `custom`: i shtuar nga përdoruesi, që njoftohet te çdo kohë e tij edhe jashtë vakteve (V198). */
  supplements: (Omit<SupplementDef, 'key'> & { id: string; enabled: boolean; custom?: boolean })[]
  /** Llojet e ditëve të ndryshuara me dorë, sipas datës. */
  dayTypes: Record<string, DayType>
  /** Lloji që tregon Ushqimi (V260f), për vaktet: një stërvitje e bërë e bën ditën stërvitjeje. Rikujtuesit e stërvitjes s'e lexojnë. */
  foodDayTypes?: Readonly<Record<string, DayType>>
  /** Kohëzgjatja e vlerësuar e stërvitjes (V62), për orën e vaktit pas stërvitjes; pa të, 60 min. */
  workoutMinutes?: number | null
  /** Stërvitja e bërë sot (V267d): zgjatja e saj vlen vetëm për datën e saj, jo për ditët e tjera. */
  doneWorkout?: { date: string; minutes: number } | null
  /** Ora e stërvitjes sipas ditës ISO (V35); pa të, `trainingTime` për çdo ditë. */
  trainingTimes?: Record<number, string>
  /** Plani i vakteve (V35): vlen nga `from`, para saj `previous`; `training`: ora e stërvitjes vetëm për një datë (V76). */
  mealPlan?: MealPlan & { from: string | null; previous: MealPlan | null; training?: { date: string; time: string } | null }
  /** Dita e humbur (V38): dita e parë që numërohet dhe datat me seancë; pa to, pa njoftimin. */
  startedOn?: string | null
  /** E nesërmja e nisjes së programit (V214): para saj asnjë ditë e humbur. */
  programmeFrom?: string | null
  sessionDates?: readonly string[]
  /** Pauzat (V233): ditët e tyre nuk kanë njoftim stërvitjeje, pyetje për ditën e humbur ose kujtesë kthimi. */
  pauses?: readonly PauseSpan[]
  /** Ditët mes dy programeve (V253d): asnjë njoftim stërvitjeje. */
  gaps?: MissedInput['gaps']
  /** Datat ku stërvitja u mbyll (u bë ose u kapërcye) pa një seancë tjetër të hapur: atë ditë s'ka njoftim stërvitjeje. */
  closedDates?: readonly string[]
  /** Datat me një stërvitje të bërë, edhe të lirë (V275e): atë ditë nuk pyetet për djen. */
  trainedDates?: readonly string[]
  /**
   * Datat ku stërvitja e programit nisi ose u mbyll, pa të lirat (V266d): pa njoftimin e dytë dhe pa emrin. Pa këtë
   * fushë (thirrës të vjetër) vlen `sessionDates`.
   */
  programmeDates?: readonly string[]
  /**
   * Datat që kanë check-in (V50): rikujtuesi i stërvitjes shton "Si ndihesh?" në ditët pa të. Pa këtë fushë
   * (thirrës të vjetër) teksti nuk ndryshon.
   */
  checkedIn?: readonly string[]
  /** Javët (e hëna) që s'kanë ende asgjë për t'u përmbledhur: e diela e tyre nuk njoftohet, se faqja do të ishte bosh. */
  emptyWeeks?: readonly string[]
  /** Kujtesat e kthimit (V176b): tri njoftime pas fundit të planit, për kur app-i nuk hapet. */
  comeback?: boolean
  smart?: SmartInput
}

export type WaterMode = 'behind' | 'meals' | 'hours'
export type ReminderKind = 'meal' | 'supplements' | 'water' | 'training' | 'measurement' | 'missed' | 'week' | 'month' | 'close' | 'comeback'
export type ReminderActionId = 'ate' | 'snooze' | 'drank' | 'took' | 'yes' | 'no' | 'plan'

export interface Reminder {
  id: number
  at: Date
  title: string
  body: string
  kind: ReminderKind
  /** Butonat te njoftimi (V37), që telefoni i zbaton pa hapur app-in. */
  actions?: { id: ReminderActionId; title: string }[]
  /** Çfarë regjistron një buton: dita, vakti, suplementet ose gota; te "Java jote" e hëna e javës, te raporti dita e parë e muajit. */
  data?: { date: string; meal?: MealKey; meals?: MealKey[]; supplementIds?: string[]; ml?: number }
  /** Njoftimi pas butonit, sipas butonit ("Dreka u regjistrua"). */
  done?: Partial<Record<ReminderActionId, { title: string; body: string }>>
  /** "lloji|data|vakti": njoftimi dhe shtyrja e tij hiqen sapo regjistrohet. */
  key?: string
  /** Çfarë shikon telefoni kur njoftimi bie me përgjigje që app-i s'i ka marrë ende (V247). */
  check?: ReminderCheck
}

/**
 * "Mbyll ditën" dhe uji (V247): para se njoftimi të dalë, telefoni (ReminderNotifier.java) sheh radhët e butonave,
 * të widget-it dhe të pllakës. Kur s'mbetet asgjë, njoftimi nuk del; kur mbetet më pak, del me `alt`, pa numra.
 */
export interface ReminderCheck {
  /** Vaktet që numëron teksti i "Mbyll ditën". */
  meals?: MealKey[]
  /** Vaktet e hapura që s'u ka ardhur ora: kur `meals` u përgjigjën të gjitha, ky tekst zë vendin e njoftimit. */
  later?: { meals: MealKey[]; title: string; body: string }
  /**
   * Uji: gotat e radhës brenda [from, until); me `enoughMl` ose më shumë, njoftimi s'ka punë. `once`: një në ditë,
   * pra s'del kur një njoftim me të njëjtin çelës është treguar tashmë.
   */
  water?: { from: number; until: number; enoughMl: number; once?: boolean }
  alt?: { title: string; body: string; done?: Reminder['done'] }
}

/** Id-të e rikujtuesve: 5000–5199 (timer-i i pushimit ka 4201). */
export const REMINDER_IDS = { first: 5000, last: 5199 }
/** "Shty" e sjell njoftimin sërish pas kaq minutash (telefoni e mban me listën). */
export const SNOOZE_MINUTES = 30

const pad = (value: number) => String(value).padStart(2, '0')
const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const at = (day: Date, time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  // Zgjimi dhe stërvitja e mëngjesit; vaktet pas mesnate vijnë nga minutat e orarit (V46).
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
}
const addMinutes = (time: string, minutes: number) => {
  const [hours, mins] = time.split(':').map(Number)
  const total = (((hours * 60 + mins + minutes) % 1440) + 1440) % 1440
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}
/** Përparësia e vakteve kur ka më shumë se kufiri: rreth stërvitjes, gjumi, drekë e darkë, pastaj të tjerat. */
const MEAL_PRIORITY: readonly MealKey[] = ['pre_workout', 'post_workout', 'bedtime', 'lunch', 'dinner', 'breakfast_1', 'snack_pm', 'snack_am', 'breakfast_2', 'intra_workout']
/** Pikat e ujit: gjysma dhe tre të katërtat e ditës zgjuar; rikujtuesi kur je më shumë se një gotë prapa. */
const WATER_CHECKS = [0.5, 0.75]
/** "Çdo 2 orë" (V81): nga dy orë pas zgjimit deri një orë para gjumit. */
const WATER_EVERY_MINUTES = 120
/** "Mbyll ditën" vjen kaq minuta para gjumit (V82). */
export const CLOSE_BEFORE_SLEEP = 90
/** Ora e datës 1 kur vjen "Raporti i muajit është gati" (V120). */
export const MONTH_REPORT_HOUR = 9
/** Kujtesat e kthimit (V176b): sa ditë pas hapjes së fundit vijnë. Plani i ditëve mbaron para të parës. */
const COMEBACK_DAYS = [8, 15, 29] as const
/** Id-të e tyre, pas grupeve të ditëve (deri në 5159) dhe brenda `REMINDER_IDS`, që plani i ri t'i zëvendësojë. */
const COMEBACK_FIRST_ID = 5160
/** Njoftimi i ditës së kthimit nga pauza (V258c), kur ajo bie pas ditëve të planit; një i vetëm, pas kujtesave. */
const RETURN_ID = 5170

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function planReminders(input: ReminderInput, { t, fmt, lang }: Pick<I18n, 't' | 'fmt' | 'lang'>): Reminder[] {
  const lower = (name: string) => nameInSentence(name, lang)
  const sentence = (names: string[]) => names.map((name, index) => (index === 0 ? name : lower(name))).join(', ')
  const litres = (ml: number) => fmt.number(ml / 1000, { minDigits: 1, maxDigits: 2 })
  const workoutOn = (date: string) => (date === isoDate(input.from) ? input.nextWorkout : (input.queuedWorkout ?? input.nextWorkout))
  const labelOf = (workout: NextWorkout | null) => workout && t('reminders.notify.workoutLabel', { week: programWeekLabel(t, workout, workout.template ?? null), day: String(workout.dayNumber) })
  const { smart } = input
  const reminders: Reminder[] = []
  let labelUsed = false
  const done = new Set(input.programmeDates ?? input.sessionDates ?? [])
  const closed = new Set(input.closedDates ?? [])
  const missedInput: MissedInput = { trainingDays: input.trainingDays, startedOn: input.startedOn ?? null, programmeFrom: input.programmeFrom, sessionDates: input.sessionDates ?? [], dayTypes: input.dayTypes, pauses: input.pauses, gaps: input.gaps, trainedDates: input.trainedDates }
  const paused = (date: string) => isPaused(input.pauses ?? [], date)
  const loggedMeals = new Set(smart?.logged.meals ?? [])
  const loggedSupplements = new Set(smart?.logged.supplements ?? [])
  // Orët e qeta që zgjedh përdoruesi: njoftimi bie në fund të intervalit.
  const afterQuiet = (when: Date): Date => {
    if (!smart?.quiet) return when
    const from = minutesOf(smart.quiet.from)
    const to = minutesOf(smart.quiet.to)
    const minute = when.getHours() * 60 + when.getMinutes()
    const inside = from <= to ? minute >= from && minute < to : minute >= from || minute < to
    if (!inside) return when
    const moved = new Date(when.getFullYear(), when.getMonth(), when.getDate(), 0, to)
    if (moved < when) moved.setDate(moved.getDate() + 1)
    return moved
  }
  // Dita e kthimit nga pauza (V258c): njoftimi i saj i mëngjesit thotë se programi vazhdon.
  const returnDate = input.toggles.training && input.nextWorkout ? returnWorkoutDate(missedInput, input.closedDates ?? [], isoDate(input.from)) : null
  const returnWorkout = returnDate ? workoutOn(returnDate) : null
  const returnTitle = returnWorkout?.dayName
    ? t('reminders.notify.returnNamed', { name: programDayNameInSentence(t, returnWorkout.dayName, returnWorkout.template ?? null, lang) })
    : t('reminders.notify.return')
  let returnPlanned = false
  // Ditët e stërvitjes së planit pa seancë ende: pas tyre treguesi i programit nuk dihet.
  let pending = 0
  // Dita e djeshme vetëm për vaktet pas mesnate që nuk kanë ardhur ende (V46): planifikimi në 00:10
  // nuk e humb "Para gjumit" të 00:30.
  for (let offset = -1; offset < input.days; offset++) {
    const day = new Date(input.from.getFullYear(), input.from.getMonth(), input.from.getDate() + offset)
    const late = offset < 0
    const date = isoDate(day)
    const weekday = day.getDay() || 7
    const workout = isTrainingDay(missedInput, date)
    // Vaktet ndjekin Ushqimin (V260f); pa të, ditën e stërvitjes dhe atë të zgjedhur me dorë, edhe në pauzë (V233).
    const training = input.foodDayTypes?.[date] ? input.foodDayTypes[date] === 'training' : workout || input.dayTypes[date] === 'training'
    // Ora "vetëm sot" (V76) fiton mbi orën e ditës së javës.
    const trainingTime = (input.mealPlan?.training?.date === date ? input.mealPlan.training.time : undefined) ?? input.trainingTimes?.[weekday] ?? input.trainingTime
    const plan = input.mealPlan && input.mealPlan.from !== null && date < input.mealPlan.from ? (input.mealPlan.previous ?? undefined) : input.mealPlan
    const idBase = REMINDER_IDS.first + (offset + 1) * 20
    // Sa më parë, por parakoha nuk e çon njoftimin para zgjimit (V209), dhe kurrë pas vetë orës: një vakt që vetë bie
    // para zgjimit (para stërvitjes së hershme, ose i lëvizur me dorë) njoftohet në orën e tij.
    const wakeAt = at(day, input.wakeTime).getTime()
    const ahead = (when: Date, lead: number) => new Date(Math.min(when.getTime(), Math.max(when.getTime() - lead * 60_000, wakeAt)))
    const dayItems: Omit<Reminder, 'id'>[] = []

    if (input.toggles.measurements && weekday === input.measurementDay && !late) {
      dayItems.push({ at: at(day, input.wakeTime), title: t('reminders.notify.measurement'), body: t('reminders.notify.measurementText'), kind: 'measurement', key: `measurement|${date}|` })
    }
    // Dita e humbur (V38): rregulli i Sot (`missedYesterday`), vetëm me një program që ka ende
    // stërvitje. Kur dje ka ende kohë (një ditë e planit), njoftimi ikën vetë me seancën, sepse plani
    // rillogaritet.
    if (!late && input.toggles.training && input.nextWorkout && missedYesterday(missedInput, date)) {
      const known = (offset === 0 ? 0 : pending - 1) === 0 ? workoutOn(date) : null
      if (smart) {
        const time = fmt.time(at(day, trainingTime))
        const next = nextTrainingDay(day, (candidate) => isTrainingDay(missedInput, isoDate(candidate)))
        const ask = known
          ? known.dayName
            ? t('reminders.notify.missedAsk', { day: String(known.dayNumber), name: programDayNameInSentence(t, known.dayName, known.template ?? null, lang), time })
            : t('reminders.notify.missedAskShort', { day: String(known.dayNumber), time })
          : t('reminders.notify.missedAskNext', { time })
        dayItems.push({
          at: at(day, addMinutes(input.wakeTime, 30)),
          title: t('reminders.notify.missed'),
          body: ask,
          kind: 'missed',
          key: `missed|${date}|`,
          data: { date },
          actions: [
            { id: 'yes', title: t('reminders.notify.yes') },
            { id: 'no', title: missedNo(t, next ? next.getDay() || 7 : null) },
          ],
          done: {
            yes: { title: t('reminders.notify.missedYesDone'), body: t('reminders.notify.missedYesDoneText', { time }) },
            no: { title: t('reminders.notify.missedNoDone'), body: next ? t('reminders.notify.missedNoDoneText', { day: fmt.weekday(next) }) : '' },
          },
        })
      } else {
        const body = known ? t('reminders.notify.missedText', { day: String(known.dayNumber) }) : t('reminders.notify.missedNext')
        dayItems.push({ at: at(day, addMinutes(input.wakeTime, 30)), title: t('reminders.notify.missed'), body, kind: 'missed' })
      }
    }
    // "Java jote është gati" (V43, SPEC §0.3c): të dielën në 20:00, një herë në javë, jashtë kufirit
    // ditor (si stërvitja dhe matja); orët e qeta e shtyjnë si çdo njoftim. Prekja hap përmbledhjen.
    if (!late && weekday === 7 && input.toggles.week !== false) {
      const monday = isoDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 6))
      if (!input.emptyWeeks?.includes(monday)) {
        dayItems.push({
          at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), WEEK_CARD_HOUR, 0),
          title: t('reminders.notify.week'),
          body: t('reminders.notify.weekText'),
          kind: 'week',
          key: `week|${monday}|`,
          data: { date: monday },
        })
      }
    }
    // "Raporti i muajit është gati" (V120, SPEC §0.3m): data 1 në 09:00, për muajin e kaluar, jashtë kufirit ditor;
    // orët e qeta e shtyjnë si çdo njoftim. Prekja hap Progresi › Muaji (`reminderRoute`).
    if (!late && day.getDate() === 1 && input.toggles.month !== false) {
      const previous = new Date(day.getFullYear(), day.getMonth() - 1, 1)
      const month = `${previous.getFullYear()}-${pad(previous.getMonth() + 1)}`
      dayItems.push({
        at: new Date(day.getFullYear(), day.getMonth(), 1, MONTH_REPORT_HOUR, 0),
        title: t('reminders.notify.month'),
        body: t('reminders.notify.monthText', { month: t(`report.month.${previous.getMonth() + 1}` as 'report.month.1') }),
        kind: 'month',
        key: `month|${month}|`,
        data: { date: `${month}-01` },
      })
    }
    if (workout && !done.has(date) && !late) pending += 1
    if (input.toggles.training && workout && !late && !closed.has(date)) {
      // Emri shkon te njoftimi i parë që tregohet vërtet (V225k): jo te ai që ka kaluar dhe jo te një ditë e bërë.
      const morning = at(day, addMinutes(input.wakeTime, 30))
      const named: boolean = !labelUsed && !done.has(date) && afterQuiet(morning) > input.from
      const workoutLabel = labelOf(workoutOn(date))
      const back = date === returnDate
      returnPlanned ||= back
      const title = back ? returnTitle : named && workoutLabel ? t('reminders.notify.workout', { label: workoutLabel }) : t('reminders.notify.workoutToday')
      labelUsed ||= named
      // Ora e stërvitjes me formatin e gjuhës (24 orë në të dyja).
      const trainingAt = fmt.time(at(day, trainingTime))
      const workoutAt = t('reminders.notify.workoutAt', { time: trainingAt })
      // Dita pa check-in (V50): "Stërvitja 18:00. Si ndihesh?".
      // Prekja e tij hap story-n e parë pa përgjigje të gjendjes së ditës (V57, `reminderRoute`), jo vetëm Sot.
      const asks = !!input.checkedIn && !input.checkedIn.includes(date)
      const body = asks ? `${workoutAt}. ${t('checkin.reminder')}` : workoutAt
      dayItems.push({ at: morning, title, body, kind: 'training', ...(asks ? { key: `checkin|${date}|` } : {}) })
      // I dyti, pak para orës së ditës (V80): vetëm kur dita s'ka ende seancë. Ora "vetëm sot" (V76) e lëviz bashkë me vete.
      const lead = smart?.lead ?? 0
      if (lead > 0 && !done.has(date)) {
        const startAt = at(day, trainingTime)
        const soonAt = ahead(startAt, lead)
        // Stërvitja para zgjimit ose në zgjim nuk ka njoftim të dytë; më afër zgjimit, titulli thotë minutat që mbeten.
        const left = Math.round((startAt.getTime() - soonAt.getTime()) / 60_000)
        if (left > 0) dayItems.push({ at: soonAt, title: t('reminders.notify.workoutSoon', { minutes: left }), body: workoutAt, kind: 'training' })
      }
    }

    // Vaktet dhe suplementet e tyre: një njoftim për vakt. Me rikujtuesit e zgjuar, pa vaktet dhe
    // suplementet e regjistruara, pa llojet e heshtura, dhe të shumtën `maxDaily` sipas përparësisë.
    // "Në mbrëmje" (V69, V82): vaktet nuk njoftohen gjatë ditës; i mbledh "Mbyll ditën".
    const meals = input.toggles.meals && !smart?.muted.meal && !smart?.closeDay?.only
    const lead = smart?.lead ?? 0
    // Uji brenda njoftimit të vaktit (V81): vetëm sa kohë objektivi i ditës nuk është mbyllur.
    const waterLeft = smart?.water === 'meals' && input.toggles.water !== false && !smart.muted.water && (smart.waterTargets[date] ?? 0) > (smart.logged.water[date] ?? []).reduce((sum, entry) => sum + entry.ml, 0)
    const open: { meal: MealKey; minutes: number }[] = []
    // Vaktet e hapura me ushqime në plan: vetëm ato i regjistron "Krejt si në plan" (V172c).
    const ready: { meal: MealKey; minutes: number }[] = []
    const withSupplements = input.toggles.supplements && !smart?.muted.supplements
    const myPlan = smart?.dated?.[date] ?? smart?.plan[training ? 'training' : 'rest']
    const candidates: (Omit<Reminder, 'id'> & { priority: number })[] = []
    const scheduleInput = { wakeTime: input.wakeTime, sleepTime: input.sleepTime, trainingTime: training ? trainingTime : null, workoutMinutes: input.doneWorkout?.date === date ? input.doneWorkout.minutes : input.workoutMinutes, plan }
    const dayMeals = mealSchedule(scheduleInput)
    // Vaktet, pastaj orët e suplementeve që nuk janë vakt (V198): pa ushqim dhe jashtë "Mbyll ditën". Një orë me një
    // suplement që shtoi përdoruesi mban vendin e saj te përparësia e §13; ajo vetëm me listën e planit vjen pas
    // vakteve, që kufiri i ditës (`maxDaily`) të mos i heqë njoftimin mëngjesit për një orë që askush nuk e kërkoi.
    const slots = [
      ...dayMeals.map(({ meal, minutes }) => ({ meal, minutes, offPlan: false, items: input.supplements.filter((item) => item.enabled && item.timing.includes(meal)) })),
      ...supplementHoursOf(input.supplements, scheduleInput).map(({ meal, minutes, supplements }) => ({ meal, minutes, offPlan: true, items: supplements })),
    ]
    for (const { meal, minutes, offPlan, items } of slots) {
      // Minutat e ditës: një vakt pas mesnate bie të nesërmen kalendarike, por i përket kësaj dite (V46).
      const mealAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)
      const mealKey = `${date}|${meal}`
      const mealLogged = loggedMeals.has(mealKey)
      if (!offPlan && !mealLogged) open.push({ meal, minutes })
      // Njoftimi vjen `lead` minuta para vaktit (V79), jo para zgjimit (V209); titulli mban orën e vaktit.
      const notifyAt = ahead(mealAt, lead)
      const taken = withSupplements ? items.filter((item) => !loggedSupplements.has(`${mealKey}|${item.id}`)) : []
      const supplements = taken.map((item) => supplementName(t, item.name))
      const planned = offPlan ? undefined : myPlan?.[meal]
      const foods = offPlan
        ? []
        : planned
        ? planned.items.map((item) => foodName(t, item))
        : (JIM_MEALS[meal] ?? []).map((item) => foodName(t, { name: JIM_FOODS[item.food].name, sourceId: `jim:${item.food}` }))
      const priority = MEAL_PRIORITY.indexOf(meal) + (offPlan && !items.some((item) => item.custom) ? MEAL_PRIORITY.length : 0)
      if (!mealLogged && foods.length > 0) ready.push({ meal, minutes })
      const data = { date, meal, supplementIds: taken.map((item) => item.id) }
      if (meals && foods.length > 0 && !mealLogged) {
        const withFoods = supplements.length > 0 ? t('reminders.notify.mealWith', { foods: sentence(foods), supplements: supplements.map(lower).join(', ') }) : sentence(foods)
        const body = waterLeft ? t('reminders.notify.mealWater', { text: withFoods }) : withFoods
        const name = mealName(t, meal, dayMeals)
        candidates.push({
          at: notifyAt,
          title: lead > 0 ? t('reminders.notify.mealAt', { meal: name, time: fmt.time(mealAt) }) : name,
          body,
          kind: 'meal',
          priority,
          ...(smart
            ? {
                key: `meal|${mealKey}`,
                data,
                actions: [
                  { id: 'ate' as const, title: t('reminders.notify.ate') },
                  { id: 'snooze' as const, title: t('reminders.notify.snooze', { minutes: SNOOZE_MINUTES }) },
                ],
                done: {
                  ate: {
                    title: t('reminders.notify.mealDone', { meal: name }),
                    body: planned ? t('reminders.notify.mealDoneText', { kcal: Math.round(planned.kcal), protein: Math.round(planned.proteinG) }) : t('reminders.notify.mealDonePlain'),
                  },
                },
              }
            : {}),
        })
      } else if (supplements.length > 0) {
        candidates.push({
          at: notifyAt,
          title: t('reminders.notify.supplements', { meal: mealName(t, meal, offPlan ? undefined : dayMeals) }),
          body: supplements.join(', '),
          kind: 'supplements',
          priority,
          ...(smart
            ? {
                key: `supplements|${mealKey}`,
                data,
                actions: [
                  { id: 'took' as const, title: t('reminders.notify.took') },
                  { id: 'snooze' as const, title: t('reminders.notify.snooze', { minutes: SNOOZE_MINUTES }) },
                ],
                done: { took: { title: t('reminders.notify.supplementsDone'), body: supplements.join(', ') } },
              }
            : {}),
        })
      }
    }
    const chosen = smart ? [...candidates].sort((a, b) => a.priority - b.priority || a.at.getTime() - b.at.getTime()).slice(0, smart.maxDaily) : candidates
    for (const { priority: _priority, ...item } of chosen) dayItems.push(item)

    // "Mbyll ditën" (V82): një njoftim para gjumit kur ka vakte pa shënuar; prekja hap ekranin (`reminderRoute`).
    // Heshtja e rikujtuesve të vakteve (V37) nuk e prek (V176c): është mënyra e shkurtër për t'i zëvendësuar.
    if (smart?.closeDay && input.toggles.meals && open.length > 0) {
      const sleep = minutesOf(input.sleepTime)
      // Gjumi pas mesnate i përket së nesërmes kalendarike (V46).
      const sleepMinute = sleep <= minutesOf(input.wakeTime) ? sleep + 1440 : sleep
      // Numërohen vetëm vaktet që ora e tyre ka ardhur (V96b): vakti para gjumit nuk është ende "pa shënuar".
      const due = (entry: { minutes: number }) => entry.minutes <= sleepMinute - CLOSE_BEFORE_SLEEP
      const dueMeals = open.filter(due).map((entry) => entry.meal)
      const laterMeals = open.filter((entry) => !due(entry)).map((entry) => entry.meal)
      const count = dueMeals.length
      const planned = ready.filter(due).map((entry) => entry.meal)
      dayItems.push({
        at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, sleepMinute - CLOSE_BEFORE_SLEEP),
        title: t('reminders.notify.close'),
        body: count > 0 ? t('reminders.notify.closeText', { count }) : t('reminders.notify.closeTextNone'),
        kind: 'close',
        key: `close|${date}|`,
        data: planned.length > 0 ? { date, meals: planned } : { date },
        ...(count > 0
          ? {
              check: {
                meals: dueMeals,
                // Vaktet që s'kanë ardhur ende (V96b): me të tjerat të shënuara, telefoni tregon tekstin pa numër.
                ...(laterMeals.length > 0 ? { later: { meals: laterMeals, title: t('reminders.notify.close'), body: t('reminders.notify.closeTextNone') } } : {}),
                alt: {
                  title: t('reminders.notify.close'),
                  body: t('reminders.notify.closeTextSome'),
                  ...(planned.length > 0 ? { done: { plan: { title: t('reminders.notify.closeDoneSome'), body: t('comeback.allPlanDoneText') } } } : {}),
                },
              },
            }
          : {}),
        ...(planned.length > 0
          ? {
              actions: [{ id: 'plan' as const, title: t('comeback.allPlan') }],
              done: { plan: { title: t('comeback.allPlanDone', { count: planned.length }), body: t('comeback.allPlanDoneText') } },
            }
          : {}),
      })
    }

    // Uji sipas ritmit (V37): vetëm kur je prapa, një herë në ditë. Një pikë që ka kaluar, ku ishe
    // prapa, e mori rikujtuesin e ditës; pas saj nuk vjen tjetër. Pikat që vijnë planifikohen të gjitha (V247):
    // me app-in të mbyllur telefoni mund ta heshtë të parën, dhe `once` s'e lë të dalë e dyta pas një të treguare.
    const waterTarget = smart?.waterTargets[date]
    // "Në mbrëmje" (V209): pa njoftime vaktesh, "me çdo vakt" vepron si "kur jam prapa".
    const waterMode = smart?.water === 'meals' && smart.closeDay?.only ? 'behind' : (smart?.water ?? 'behind')
    if (smart && waterTarget && waterMode === 'hours' && input.toggles.water !== false && !smart.muted.water && !late) {
      // "Çdo 2 orë" (V81): hesht sapo objektivi i ditës mbyllet. Të gjitha kanë të njëjtin çelës: një gotë e
      // regjistruar e heq atë që është në panel, dhe plani i ri sjell të radhës.
      const total = (smart.logged.water[date] ?? []).reduce((sum, entry) => sum + entry.ml, 0)
      const wake = minutesOf(input.wakeTime)
      const span = (minutesOf(input.sleepTime) - wake + 1440) % 1440 || 1440
      if (total < waterTarget) {
        // Teksti s'ka numra: mjafton të dihet kur gotat e radhës e mbyllin objektivin.
        const range = foodDayRange(date, input.wakeTime)
        const check = { water: { from: range.start.getTime(), until: range.end.getTime(), enoughMl: waterTarget - total } }
        for (let minute = WATER_EVERY_MINUTES; minute <= span - 60; minute += WATER_EVERY_MINUTES) {
          dayItems.push({
            at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, wake + minute),
            // Pa total (V209): njoftimet e mëvonshme të ditës nuk dinë për gotat e shënuara me app-in të mbyllur.
            title: t('reminders.notify.waterEveryTitle'),
            body: t('reminders.notify.waterEvery'),
            kind: 'water',
            key: `water|${date}|`,
            data: { date, ml: GLASS_ML },
            actions: [{ id: 'drank', title: t('reminders.notify.drank') }],
            done: { drank: { title: t('reminders.notify.waterDone'), body: t('reminders.notify.waterEveryDone', { target: litres(waterTarget) }) } },
            check,
          })
        }
      }
    }
    if (smart && waterTarget && waterMode === 'behind' && input.toggles.water !== false && !smart.muted.water && !late) {
      const logs = smart.logged.water[date] ?? []
      const drunkBy = (at: Date) => logs.reduce((sum, entry) => (entry.at <= at.getTime() ? sum + entry.ml : sum), 0)
      const total = logs.reduce((sum, entry) => sum + entry.ml, 0)
      const wake = minutesOf(input.wakeTime)
      const span = (minutesOf(input.sleepTime) - wake + 1440) % 1440 || 1440
      for (const share of WATER_CHECKS) {
        const checkAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, wake + Math.round(span * share))
        const behind = (ml: number) => ml < waterTarget * share - GLASS_ML
        if (checkAt <= input.from) {
          if (behind(drunkBy(checkAt))) break
          continue
        }
        if (!behind(total)) continue
        const range = foodDayRange(date, input.wakeTime)
        dayItems.push({
          at: checkAt,
          title: t('reminders.notify.water', { total: litres(total), target: litres(waterTarget) }),
          body: t('reminders.notify.waterText'),
          kind: 'water',
          key: `water|${date}|`,
          data: { date, ml: GLASS_ML },
          actions: [{ id: 'drank', title: t('reminders.notify.drank') }],
          done: { drank: { title: t('reminders.notify.waterDone'), body: t('reminders.notify.waterDoneText', { total: litres(total + GLASS_ML), target: litres(waterTarget) }) } },
          check: {
            water: { from: range.start.getTime(), until: range.end.getTime(), enoughMl: waterTarget * share - GLASS_ML - total, once: true },
            alt: {
              title: t('reminders.notify.waterEveryTitle'),
              body: t('reminders.notify.waterText'),
              done: { drank: { title: t('reminders.notify.waterDone'), body: t('reminders.notify.waterEveryDone', { target: litres(waterTarget) }) } },
            },
          },
        })
      }
    }

    for (const item of dayItems) item.at = afterQuiet(item.at)
    dayItems.sort((a, b) => a.at.getTime() - b.at.getTime())
    dayItems.forEach((item, index) => {
      if (item.at > input.from) reminders.push({ ...item, id: idBase + index })
    })
  }
  // Kthimi pas ditëve të planit (V258c): njoftimi rri te telefoni edhe kur app-i nuk hapet gjatë gjithë pauzës.
  if (returnDate && !returnPlanned) {
    const day = new Date(`${returnDate}T12:00:00`)
    const when = afterQuiet(at(day, addMinutes(input.wakeTime, 30)))
    const time = input.trainingTimes?.[day.getDay() || 7] ?? input.trainingTime
    if (when > input.from) reminders.push({ id: RETURN_ID, at: when, title: returnTitle, body: t('reminders.notify.workoutAt', { time: fmt.time(at(day, time)) }), kind: 'training' })
  }
  // "Kur app-i nuk hapet" (V176b): çdo hapje e rillogarit planin dhe i shtyn përpara, ndaj vijnë vetëm te kush s'kthehet.
  const next = input.queuedWorkout ?? input.nextWorkout
  if (input.comeback && input.toggles.training && next) {
    const workout = next.dayName ? programDayName(t, next.dayName, next.template ?? null) : t('today.workoutTitle', { day: next.dayNumber })
    COMEBACK_DAYS.forEach((days, index) => {
      const day = new Date(input.from.getFullYear(), input.from.getMonth(), input.from.getDate() + days)
      const date = isoDate(day)
      // Ditën e kthimit nga pauza mjafton njoftimi i saj (V258c).
      if (paused(date) || date === returnDate) return
      const time = input.trainingTimes?.[day.getDay() || 7] ?? input.trainingTime
      reminders.push({
        id: COMEBACK_FIRST_ID + index,
        at: afterQuiet(at(day, time)),
        title: t(`comeback.day${days}`, { workout }),
        body: t(`comeback.day${days}Text`, { workout }),
        kind: 'comeback',
        key: `comeback|${date}|`,
      })
    })
  }
  return reminders.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
}

/**
 * Dita e kthimit nga një pauzë me datë, kur programi vazhdon atë ditë (V258c). Vlen për pauzën që po zgjat, atë që nis
 * nesër dhe atë që sapo mbaroi ("Kthehu tani"), por jo kur e mbylli një stërvitje. Null pa datë kthimi, kur dita ka
 * kaluar, kur ajo ditë s'ka stërvitje ose kur stërvitja e programit është bërë tashmë.
 */
function returnWorkoutDate(input: MissedInput, closed: readonly string[], today: string): string | null {
  const pauses = input.pauses ?? []
  // `to` është dita para kthimit: nga dje e tutje, kthimi nuk ka kaluar.
  const last = pauses.filter((pause) => pause.endedBy === null && pause.to !== null && pause.from <= pause.to && pause.to >= shiftDate(today, -1) && pause.from <= shiftDate(today, 1)).at(-1)
  if (!last) return null
  const back = returnsOn(pauses, last.from)
  // `closed` ka vetëm stërvitjet e programit: një e lirë nuk e vazhdon programin (V233e).
  return back !== null && back >= today && isTrainingDay(input, back) && !closed.includes(back) ? back : null
}

/** Dita e parë e stërvitjes pas `day`, brenda 7 ditëve. */
function nextTrainingDay(day: Date, isTraining: (date: Date) => boolean): Date | null {
  for (let offset = 1; offset <= 7; offset++) {
    const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset)
    if (isTraining(candidate)) return candidate
  }
  return null
}

/**
 * Rruga që hap një njoftim i prekur (V176a): vakti dhe suplementi → fleta e vaktit te Ushqimi; uji → Ushqimi; matja → faqja e
 * matjes; "Mbyll ditën" (V82) → ekrani i ditës së vet; "week|2026-11-16|" → përmbledhja e asaj jave; "month|2026-11|" →
 * raporti i atij muaji (V120); "checkin|2026-11-16|" → story-ja e parë pa përgjigje e gjendjes së ditës (V57). Null për të
 * tjerët, që mbeten te Sot. `today`: dita e ushqimit (V46); një njoftim i një dite tjetër hap ditën e vet.
 */
export function reminderRoute(key: string | null, today: string | null = null): string | null {
  if (!key) return null
  const [kind, date = '', meal = ''] = key.split('|')
  if (kind === 'month') return /^\d{4}-\d{2}$/.test(date) ? `/progresi/muaji/${date}` : null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const day = { date, isToday: date === today }
  if (kind === 'week') return `/progresi/java/${date}`
  if (kind === 'close') return `/ushqimi/mbyll?data=${date}`
  if (kind === 'checkin') return '/?fleta=gjendja'
  if (kind === 'water') return foodDayPath(day)
  if (kind === 'measurement') return '/progresi/matja'
  if ((kind === 'meal' || kind === 'supplements') && /^[a-z0-9_]+$/.test(meal)) return `/ushqimi?${day.isToday ? '' : `data=${date}&`}vakti=${meal}`
  return null
}

/**
 * Njoftimet që duhen hequr nga paneli: ato të një vakti, suplementi ose uji të regjistruar ndërkohë,
 * që plani i ri nuk i ka më (V37), dhe kujtesa e kthimit që e solli app-in në ekran (V176b).
 */
export function staleKeys(smart: SmartInput, reminders: readonly Reminder[], now: Date): string[] {
  const planned = new Set(reminders.map((item) => item.key).filter(Boolean))
  const keys = new Set<string>()
  for (const meal of smart.logged.meals) keys.add(`meal|${meal}`)
  for (const supplement of smart.logged.supplements) keys.add(`supplements|${supplement.split('|').slice(0, 2).join('|')}`)
  for (const [date, logs] of Object.entries(smart.logged.water)) if (logs.some((entry) => entry.ml > 0)) keys.add(`water|${date}|`)
  // "Mbyll ditën": hiqet sapo dita s'ka më vakte të hapura (plani i ri nuk e ka).
  for (const meal of smart.logged.meals) keys.add(`close|${meal.split('|')[0]}|`)
  // App-i u hap: kujtesa e kthimit që ka dalë nuk ka më punë te paneli. Të planifikuarat janë gjithmonë pas sot.
  for (let back = 0; back <= COMEBACK_DAYS.at(-1)!; back++) keys.add(`comeback|${isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back))}|`)
  return [...keys].filter((key) => !planned.has(key))
}
