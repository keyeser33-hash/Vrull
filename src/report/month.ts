import { liftChanges, liftData } from '@/data/exercise-goals'
import { currentFoodDate, dayTargets } from '@/data/nutrition'
import { muscleMaps } from '@/data/muscle-weeks'
import { liftCandidates } from '@/data/progress'
import type { LocalStore } from '@/data/store'
import type { LocalRow } from '@/data/tables'
import { waterDay } from '@/data/water'
import { localDate, shiftDate } from '@/lib/calendar'
import { isLoggedDay } from '@/nutrition/weekly-check'
import { e1rm, type HistorySet } from '@/program/loads'
import { durationMinutes, recordsAtTheTime, sessionRecords } from '@/progress/history'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { mainLifts } from '@/progress/main-lifts'
import { type MuscleAverage, muscleAverages, weekMarks } from '@/progress/muscle-weeks'
import { METRICS, type MetricKey } from '@/progress/metrics'
import { average, mondayOf } from '@/progress/weekly-goals'

// Raporti mujor (V120, SPEC §0.3m), pa UI: çfarë ndodhi në një muaj kalendarik, nga baza lokale. Muaji numërohet
// deri te dita e fundit, ose deri sot (dita e ushqimit, V46) kur vazhdon; një muaj që s'ka ardhur nuk ka raport.
// Çdo pjesë është null kur s'ka të dhëna, që faqja dhe PDF-ja të mos tregojnë zero bosh. Raporti merr vetëm
// stërvitjen, trupin (pesha dhe perimetrat), ushqimin, ujin, kardion, zakonet dhe gatishmërinë: fotot e trupit
// dhe cikli nuk lexohen kurrë këtu (V124), që PDF-ja e ndarë të mos i nxjerrë nga telefoni.

export interface MonthTraining {
  /** Seancat e mbyllura. */
  sessions: number
  /** Setet e punës, pa ngrohjet. */
  workSets: number
  minutes: number
  /** Pesha × përsëritjet e seteve të punës, në kg. */
  volumeKg: number
  /** Rekordet e e1RM-së (një për ushtrim dhe seancë, si te Historiku). */
  records: number
  /**
   * e1RM i ushtrimeve kryesore të muajit (e njëjta listë si te Progresi, V218c), të plotësuara deri në tri me ato me më
   * shumë sete pune. Ndryshimi është i njëjti krahasim si te Progresi (V218b) me fund muajin; pa të, `startKg` është
   * null dhe `endKg` është 1RM-ja e fundit e muajit.
   */
  lifts: { exerciseId: string; name: string; sets: number; startKg: number | null; endKg: number }[]
  /** Sete në javë për muskul (V244), nga më e madhja. */
  muscles: MuscleAverage[]
}

export interface WeekWeight {
  monday: string
  averageKg: number
}

export interface MonthBody {
  /** Mesatarja e javës së parë dhe të fundit me peshë; `last` null kur muaji ka vetëm një javë me peshë. */
  weight: { first: WeekWeight; last: WeekWeight | null } | null
  /** Matjet që ndryshuan: vlera e fundit para muajit (ose e para e muajit) dhe e fundit e muajit. */
  measurements: { key: MetricKey; from: number; to: number }[]
}

export interface MonthFood {
  /** Ditët e shënuara: ≥ 50% e objektivit, si kontrolli javor; pa objektiv, çdo ditë me ushqim. */
  loggedDays: number
  averageKcal: number | null
  averageProteinG: number | null
  /** Mesatarja e objektivave të po atyre ditëve; null pa objektiva. */
  targetKcal: number | null
  targetProteinG: number | null
  /** Ditët me ujin e plotë (100% e objektivit të ditës), nga ditët me ujë të shënuar. */
  waterDays: number
  waterLoggedDays: number
}

export interface MonthReport {
  /** "2026-11". */
  month: string
  first: string
  last: string
  /** Dita e fundit që hyn: e fundit e muajit, ose sot kur muaji vazhdon. */
  until: string
  /** Ditët e muajit deri te `until`. */
  days: number
  /** Muaji vazhdon (është ai i sotëm). */
  current: boolean
  training: MonthTraining | null
  body: MonthBody | null
  food: MonthFood | null
  /** Minutat e shënuara dhe sa herë. */
  cardio: { minutes: number; sessions: number } | null
  /** Sa herë u kryen zakonet nga sa ishin planifikuar (ditët e javës së secilit). */
  habits: { done: number; planned: number } | null
  /** Gatishmëria mesatare (0–100) e ditëve me check-in. */
  readiness: { average: number; days: number } | null
}

/** Sa ushtrime tregon raporti kur programi s'ka kaq kryesore. */
const MIN_LIFTS = 3

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/
const pad = (value: number) => String(value).padStart(2, '0')
const round2 = (value: number) => Math.round(value * 100) / 100
const dateOf = (row: LocalRow, column = 'date') => String(row[column] ?? '').slice(0, 10)
const isoWeekday = (date: string) => new Date(`${date}T12:00:00`).getDay() || 7

/** "2026-11" është një muaj; "2026-13" ose "nentor" jo. */
export const isReportMonth = (text: string) => MONTH.test(text)

/** Muaji `delta` muaj më vonë (negative: më parë). */
export function shiftMonth(month: string, delta: number): string {
  const [year, index] = month.split('-').map(Number)
  const total = year * 12 + (index - 1) + delta
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`
}

/** Muaji që hap Progresi › Muaji (V120): i kaluari nga data 1 deri 7 (dita e ushqimit), pastaj i tanishmi. */
export function defaultReportMonth(today: string): string {
  const month = today.slice(0, 7)
  return Number(today.slice(8, 10)) <= 7 ? shiftMonth(month, -1) : month
}

/** Dita e parë dhe e fundit e muajit. */
export function monthBounds(month: string): { first: string; last: string } {
  const [year, index] = month.split('-').map(Number)
  return { first: `${month}-01`, last: `${month}-${pad(new Date(year, index, 0).getDate())}` }
}

const inRange = (date: string, from: string, to: string) => date >= from && date <= to

/** Seancat e mbyllura të muajit, për rreshtin te Progresi ("Nëntori: 14 stërvitje"). */
export async function monthWorkouts(store: LocalStore, month: string): Promise<number> {
  const { first, last } = monthBounds(month)
  return (await store.all('workout_sessions')).filter((row) => row.status === 'completed' && inRange(dateOf(row), first, last)).length
}

/** Raporti i muajit `month` ("YYYY-MM"); null për një muaj që s'është i vlefshëm ose s'ka ardhur. */
export async function monthReport(store: LocalStore, month: string, { now }: { now: Date }): Promise<MonthReport | null> {
  if (!isReportMonth(month)) return null
  const today = await currentFoodDate(store, now)
  if (month > today.slice(0, 7)) return null
  const { first, last } = monthBounds(month)
  const current = month === today.slice(0, 7)
  const until = current ? today : last
  const [training, body, food, cardio, habits, readiness] = await Promise.all([
    monthTraining(store, first, until, today),
    monthBody(store, first, until),
    monthFood(store, first, until),
    monthCardio(store, first, until),
    monthHabits(store, first, until),
    monthReadiness(store, first, until),
  ])
  return { month, first, last, until, days: Number(until.slice(8, 10)), current, training, body, food, cardio, habits, readiness }
}

const setE1rm = (set: HistorySet) => (set.isWarmup ? null : e1rm(set.weightKg, set.reps, set.rir))

async function monthTraining(store: LocalStore, first: string, until: string, today: string): Promise<MonthTraining | null> {
  const sessions = (await store.all('workout_sessions'))
    .filter((row) => row.status === 'completed' && inRange(dateOf(row), first, until))
    .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || String(a.ended_at ?? '').localeCompare(String(b.ended_at ?? '')))
  if (sessions.length === 0) return null
  const [data, exercises] = await Promise.all([liftData(store), store.all('exercises')])
  const { history } = data
  const changes = liftChanges(data, until)
  const order = new Map(sessions.map((row, index) => [row.id, index]))
  const work = history.sets.filter((set) => order.has(set.sessionId) && !set.isWarmup)
  const records = recordsAtTheTime(history.sets)

  // Për çdo ushtrim: setet e punës dhe e1RM-ja më e mirë e çdo seance, me radhën e seancave.
  const byExercise = new Map<string, { sets: number; best: Map<number, number> }>()
  for (const set of work) {
    const entry = byExercise.get(set.exerciseId) ?? { sets: 0, best: new Map<number, number>() }
    entry.sets += 1
    const value = setE1rm(set)
    const index = order.get(set.sessionId)!
    if (value !== null) entry.best.set(index, Math.max(entry.best.get(index) ?? 0, value))
    byExercise.set(set.exerciseId, entry)
  }
  const names = new Map(exercises.map((row) => [row.id, String(row.name ?? '')]))
  const measured = [...byExercise].filter(([, entry]) => entry.best.size > 0)
  const inMonth = new Set(measured.map(([exerciseId]) => exerciseId))
  const main = mainLifts(liftCandidates(exercises.filter((row) => inMonth.has(row.id)), history.sets), until)
  const rest = measured
    .filter(([exerciseId]) => !main.includes(exerciseId))
    .sort(([a, x], [b, y]) => y.sets - x.sets || (names.get(a) ?? '').localeCompare(names.get(b) ?? ''))
    .slice(0, Math.max(0, MIN_LIFTS - main.length))
    .map(([exerciseId]) => exerciseId)
  const lifts = [...main, ...rest]
    .map((exerciseId) => {
      const entry = byExercise.get(exerciseId)!
      // Seanca e fundit që numërohet (jo e lehtësuar), si te Forca; pa asnjë, e fundit e muajit.
      const indices = [...entry.best.keys()].sort((a, b) => a - b)
      const counted = indices.filter((index) => data.counted.has(sessions[index].id))
      // Një krahasim që mbaron para muajit nuk thotë asgjë për të.
      const found = changes.get(exerciseId)
      const pair = found && found.to.date >= first ? found : null
      return {
        exerciseId,
        name: names.get(exerciseId) ?? '',
        sets: entry.sets,
        startKg: pair?.from.value ?? null,
        endKg: pair?.to.value ?? round2(entry.best.get((counted.length > 0 ? counted : indices).at(-1)!)!),
      }
    })

  const muscles = muscleAverages({
    sets: history.sets,
    ...muscleMaps(exercises),
    groups: MUSCLE_GROUPS,
    from: first,
    to: until,
    today,
    marks: weekMarks(),
  })

  return {
    muscles,
    sessions: sessions.length,
    workSets: work.length,
    minutes: sessions.reduce((total, row) => total + (durationMinutes((row.started_at as string | null) ?? null, (row.ended_at as string | null) ?? null) ?? 0), 0),
    volumeKg: Math.round(work.reduce((total, set) => total + (set.weightKg ?? 0) * (set.reps ?? 0), 0)),
    records: sessions.reduce((total, row) => total + sessionRecords(history.sets, row.id, records).length, 0),
    lifts,
  }
}

async function monthBody(store: LocalStore, first: string, until: string): Promise<MonthBody | null> {
  const rows = (await store.all('body_measurements')).sort((a, b) => dateOf(a).localeCompare(dateOf(b)))
  const has = (row: LocalRow, key: MetricKey) => row[key] !== null && row[key] !== undefined

  // Pesha: mesatarja e çdo jave (nga e hëna) me matjet brenda muajit.
  const weeks = new Map<string, number[]>()
  for (const row of rows) {
    const date = dateOf(row)
    if (!has(row, 'weight_kg') || !inRange(date, first, until)) continue
    const monday = mondayOf(date)
    weeks.set(monday, [...(weeks.get(monday) ?? []), Number(row.weight_kg)])
  }
  const mondays = [...weeks.keys()].sort()
  const week = (monday: string): WeekWeight => ({ monday, averageKg: round2(average(weeks.get(monday)!)!) })
  const weight = mondays.length > 0 ? { first: week(mondays[0]), last: mondays.length > 1 ? week(mondays[mondays.length - 1]) : null } : null

  // Perimetrat dhe yndyra: e fundit e muajit kundrejt së fundit para tij, ose së parës së muajit.
  const measurements: MonthBody['measurements'] = []
  for (const metric of METRICS) {
    if (metric.key === 'weight_kg') continue
    const values = rows.filter((row) => has(row, metric.key)).map((row) => ({ date: dateOf(row), value: Number(row[metric.key]) }))
    const inside = values.filter((entry) => inRange(entry.date, first, until))
    if (inside.length === 0) continue
    const before = values.filter((entry) => entry.date < first).at(-1)
    const from = before ?? (inside.length > 1 ? inside[0] : null)
    const to = inside[inside.length - 1]
    if (from && from.value !== to.value) measurements.push({ key: metric.key, from: from.value, to: to.value })
  }
  return weight || measurements.length > 0 ? { weight, measurements } : null
}

async function monthFood(store: LocalStore, first: string, until: string): Promise<MonthFood | null> {
  const [diary, water] = await Promise.all([store.all('diary_entries'), store.all('water_logs')])
  const eaten = new Map<string, { kcal: number; proteinG: number }>()
  for (const row of diary) {
    const date = dateOf(row)
    if (!inRange(date, first, until)) continue
    const day = eaten.get(date) ?? { kcal: 0, proteinG: 0 }
    day.kcal += Number(row.kcal ?? 0)
    day.proteinG += Number(row.protein_g ?? 0)
    eaten.set(date, day)
  }
  const waterDates = [...new Set(water.filter((row) => inRange(dateOf(row), first, until) && Number(row.ml ?? 0) > 0).map((row) => dateOf(row)))]
  if (eaten.size === 0 && waterDates.length === 0) return null

  const days = await Promise.all(
    [...eaten.entries()].map(async ([date, day]) => {
      const targets = await dayTargets(store, date)
      return { ...day, targetKcal: targets?.kcal ?? null, targetProteinG: targets?.proteinG ?? null }
    }),
  )
  const logged = days.filter((day) => (day.targetKcal === null ? day.kcal > 0 : isLoggedDay(day)))
  const rounded = (values: number[]) => {
    const value = average(values)
    return value === null ? null : Math.round(value)
  }
  const waterFull = await Promise.all(
    waterDates.map(async (date) => {
      const day = await waterDay(store, date)
      return day.targetMl !== null && day.targetMl > 0 && day.totalMl >= day.targetMl - 1e-9
    }),
  )
  return {
    loggedDays: logged.length,
    averageKcal: rounded(logged.map((day) => day.kcal)),
    averageProteinG: rounded(logged.map((day) => day.proteinG)),
    targetKcal: rounded(logged.flatMap((day) => (day.targetKcal === null ? [] : [day.targetKcal]))),
    targetProteinG: rounded(logged.flatMap((day) => (day.targetProteinG === null ? [] : [day.targetProteinG]))),
    waterDays: waterFull.filter(Boolean).length,
    waterLoggedDays: waterDates.length,
  }
}

async function monthCardio(store: LocalStore, first: string, until: string): Promise<MonthReport['cardio']> {
  const rows = (await store.all('cardio_logs')).filter((row) => inRange(dateOf(row), first, until))
  return rows.length > 0 ? { minutes: rows.reduce((total, row) => total + Number(row.minutes ?? 0), 0), sessions: rows.length } : null
}

async function monthHabits(store: LocalStore, first: string, until: string): Promise<MonthReport['habits']> {
  const [habits, logs] = await Promise.all([store.all('habits'), store.all('habit_logs')])
  if (habits.length === 0) return null
  const doneOn = new Set(logs.filter((row) => row.done !== false && inRange(dateOf(row), first, until)).map((row) => `${row.habit_id}|${dateOf(row)}`))
  let planned = 0
  let done = 0
  for (const habit of habits) {
    const days = new Set(Array.isArray(habit.days) ? habit.days.map(Number) : [])
    // Zakoni numërohet nga dita kur u krijua (ose nga shenja e parë, nëse është më e hershme: pas mesnate dita e
    // ushqimit është ende e djeshme, V46) deri në ditën para arkivimit.
    const created = habit.created_at ? localDate(new Date(String(habit.created_at))) : first
    const firstMark = logs.filter((row) => row.habit_id === habit.id).map((row) => dateOf(row)).reduce((min, date) => (date < min ? date : min), created)
    const from = firstMark < created ? firstMark : created
    const archived = habit.archived_at ? localDate(new Date(String(habit.archived_at))) : null
    for (let date = from > first ? from : first; date <= until; date = shiftDate(date, 1)) {
      if (archived !== null && date >= archived) break
      if (!days.has(isoWeekday(date))) continue
      planned += 1
      if (doneOn.has(`${habit.id}|${date}`)) done += 1
    }
  }
  return planned > 0 ? { done, planned } : null
}

async function monthReadiness(store: LocalStore, first: string, until: string): Promise<MonthReport['readiness']> {
  const values = (await store.all('daily_states')).filter((row) => inRange(dateOf(row), first, until) && typeof row.readiness === 'number').map((row) => Number(row.readiness))
  const value = average(values)
  return value === null ? null : { average: Math.round(value), days: values.length }
}
