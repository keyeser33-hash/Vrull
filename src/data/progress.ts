import { muscleLoad } from '@/body/body-map'
import { type MuscleGroup, MUSCLE_GROUPS } from '@/program/muscles'
import { dayWeight, type DayWeight } from '@/nutrition/targets'
import { change, METRICS, type Metric, type MetricKey, movingAverage, type Point } from '@/progress/metrics'
import { type LiftCandidate, mainLifts, type StrengthAverage, strengthAverage } from '@/progress/main-lifts'
import { trainedGroups } from '@/progress/muscle-weeks'
import { e1rmSeries, type StrengthRow, strengthSummary } from '@/progress/strength'
import type { HistorySet } from '@/program/loads'
import type { Equipment, Tracking } from '@/program/types'
import { type RecordRow, recordBoard } from '@/progress/record-board'
import { localDate } from '@/lib/calendar'
import { dayOfSet } from '@/program/history-index'
import { type LiftData, liftChanges, liftData } from './exercise-goals'
import { dayTargets } from './nutrition'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { trainingHistory } from './training'

// Matjet e trupit (SPEC §8, TH-12): një rresht për datë te `body_measurements`. Pesha shfaqet me
// mesataren 7-ditore; çdo matje tjetër me vlerën e fundit dhe ndryshimin në 4 javë.

export type MeasurementValues = Partial<Record<MetricKey, number | null>>

export async function saveMeasurement(store: LocalStore, date: string, values: MeasurementValues) {
  const [existing] = await store.where('body_measurements', 'date', date)
  await store.put('body_measurements', { id: existing?.id, date, ...values })
}

/**
 * "Fshi matjen" (V222): pesha dhe perimetrat e asaj date; fotot mbeten. Kthen "Zhbëj". Lexuesit marrin vetë matjen e
 * fundit që mbetet.
 */
export async function deleteMeasurement(store: LocalStore, date: string): Promise<() => Promise<void>> {
  const rows = await store.where('body_measurements', 'date', date)
  const marked = rows.map((row) => ({ table: 'body_measurements' as const, id: row.id }))
  await store.setDeleted(marked, true)
  return () => store.setDeleted(marked, false)
}

/** Vlerat e një matjeje sipas datës, nga e vjetra te e reja. */
export async function metricHistory(store: LocalStore, key: MetricKey): Promise<Point[]> {
  const rows = await store.all('body_measurements')
  return rows
    .filter((row) => row[key] !== null && row[key] !== undefined)
    .map((row) => ({ date: String(row.date), value: Number(row[key]) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export interface ProgressStart {
  /** Asgjë për grafikë: pa set, pa foto, pa perimetër dhe me të shumtën një peshë (e hapave të parë). */
  empty: boolean
  /** Pesha e fundit, për gjendjen bosh ("80,0 kg sot"), dhe data e saj. */
  weightKg: number | null
  weightDate: string | null
}

/** Gjendja bosh e Progresit (bordi "Gjendje · Bosh"): grafikët nisin me setin e parë. */
export async function progressStart(store: LocalStore): Promise<ProgressStart> {
  const [logged, sessions, photos, measurements] = await Promise.all([
    store.all('set_logs'),
    store.all('workout_sessions'),
    store.all('progress_photos'),
    store.all('body_measurements'),
  ])
  // Një set pa seancë (seanca u fshi, seti erdhi më vonë nga një telefon tjetër) nuk numërohet (V222).
  const known = new Set(sessions.map((row) => row.id))
  const sets = logged.filter((row) => known.has(String(row.session_id)))
  const has = (row: Record<string, unknown>, key: MetricKey) => row[key] !== null && row[key] !== undefined
  const weights = measurements.filter((row) => has(row, 'weight_kg')).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const otherMetrics = measurements.some((row) => METRICS.some((metric) => metric.key !== 'weight_kg' && has(row, metric.key)))
  const latest = weights.at(-1)
  return {
    empty: sets.length === 0 && photos.length === 0 && !otherMetrics && weights.length <= 1,
    weightKg: latest ? Number(latest.weight_kg) : null,
    weightDate: latest ? String(latest.date).slice(0, 10) : null,
  }
}

export interface MetricSummary {
  metric: Metric
  latest: Point | null
  change: { from: Point; delta: number } | null
}

/**
 * Pesha e tanishme, e njëjta te Progresi, Objektivat dhe pesha e synuar (V221c): dritarja 7-ditore që mbyllet
 * sot (ose te matja e fundit, kur ajo mban një datë më të vonë). `averaged`: ka të paktën 3 matje.
 */
export async function currentWeight(store: LocalStore): Promise<DayWeight | null> {
  const points = await metricHistory(store, 'weight_kg')
  const today = localDate(store.now())
  const last = points.at(-1)?.date ?? today
  return dayWeight(
    points.map((point) => ({ date: point.date, weightKg: point.value })),
    last > today ? last : today,
  )
}

export interface ProgressView {
  weight: { points: Point[]; averages: Point[]; latest: Point | null; averaged: boolean; change: { from: Point; delta: number } | null }
  metrics: MetricSummary[]
}

export async function progressView(store: LocalStore): Promise<ProgressView> {
  const histories = await Promise.all(METRICS.map(async (metric) => ({ metric, points: await metricHistory(store, metric.key) })))
  const [weight, ...others] = histories
  const averages = movingAverage(weight.points)
  const now = await currentWeight(store)
  const latest = now ? { date: now.date, value: now.kg } : null
  // Ndryshimi krahason të njëjtin lloj numri: mesatare me mesatare, matje me matje.
  const before = change(now?.averaged ? averages : weight.points, 28)
  return {
    weight: {
      points: weight.points,
      averages,
      latest,
      averaged: now?.averaged ?? false,
      change: latest && before ? { from: before.from, delta: Math.round((latest.value - before.from.value) * 100) / 100 } : null,
    },
    metrics: others.map(({ metric, points }) => ({ metric, latest: points.at(-1) ?? null, change: change(points, 28) })),
  }
}

export interface ComplianceDay {
  date: string
  kcal: number
  /** Objektivi i ruajtur i ditës; null kur dita nuk ka objektiva. */
  target: number | null
}

export interface VolumeRow {
  group: MuscleGroup
  thisWeek: number
  lastWeek: number
}

export interface TrainingProgress {
  strength: StrengthRow[]
  /** Ushtrimet kryesore (V218c), me radhën e lëvizjeve. */
  main: string[]
  /** Ndryshimi i tyre në 28 ditë (V218b); null me më pak se dy. */
  average: StrengthAverage | null
  /** Grupet me sete në 12 javët e fundit (rreshti hap historinë e tij, V244); kryesori 1, ndihmësi 0,5, si te Trupi (V221a). */
  volume: VolumeRow[]
  compliance: ComplianceDay[]
}

/** Ushtrimet si kandidatë për listën kryesore, me ditët që dhanë një e1RM. */
export function liftCandidates(exercises: readonly LocalRow[], sets: HistorySet[]): LiftCandidate[] {
  // Radha e ushtrimeve brenda çdo seance, nga setet e punës (sipas kohës).
  const orders = new Map<string, string[]>()
  const places = new Map<string, Map<string, number>>()
  for (const set of sets) {
    if (set.isWarmup) continue
    const order = orders.get(set.sessionId) ?? []
    orders.set(set.sessionId, order)
    if (!order.includes(set.exerciseId)) order.push(set.exerciseId)
    const days = places.get(set.exerciseId) ?? new Map<string, number>()
    places.set(set.exerciseId, days)
    const date = dayOfSet(set)
    days.set(date, Math.min(days.get(date) ?? Infinity, order.indexOf(set.exerciseId)))
  }
  return exercises.map((row) => ({
    exerciseId: row.id,
    name: String(row.name ?? ''),
    primary: (row.primary_muscles as string[] | undefined) ?? [],
    equipment: row.equipment as Equipment,
    tracking: (row.tracking as Tracking | undefined) ?? 'weight_reps',
    dates: e1rmSeries(sets, row.id).map((point) => point.date),
    places: places.get(row.id),
  }))
}

/**
 * Setet nga lexohet 1RM-ja te Forca: pa stërvitjet e lehtësuara (V50), pa të parën pas një pushimi (90% e peshës) dhe pa
 * ushtrimet e përshtatura të një dite (V181), që numri të mos bjerë nga një ditë e lehtë (si te ritmi, V187b). Një ushtrim
 * që s'ka asnjë set tjetër i mban të gjitha.
 */
function strengthSets({ history: { sets }, dates, counted, lighter, adapted }: LiftData): HistorySet[] {
  const light = new Set([...lighter, ...[...dates.keys()].filter((id) => !counted.has(id))])
  const kept = sets.filter((set) => !light.has(set.sessionId) && !adapted.get(set.sessionId)?.has(set.exerciseId))
  const found = new Set(kept.map((set) => set.exerciseId))
  return [...kept, ...sets.filter((set) => !found.has(set.exerciseId))]
}

/** Forca, volumi javor dhe përputhja me objektivat e ushqimit në 7 ditët e fundit (TH-13). */
export async function trainingProgress(store: LocalStore, now: Date): Promise<TrainingProgress> {
  const [lifts, exercises, entries, targets] = await Promise.all([
    liftData(store),
    store.all('exercises'),
    store.all('diary_entries'),
    store.all('nutrition_targets'),
  ])
  const { history } = lifts
  const names = Object.fromEntries(exercises.map((row) => [row.id, String(row.name)]))
  const primary = Object.fromEntries(exercises.map((row) => [row.id, (row.primary_muscles as string[] | undefined) ?? []]))
  const secondary = Object.fromEntries(exercises.map((row) => [row.id, (row.secondary_muscles as string[] | undefined) ?? []]))
  const load = (at: Date) => muscleLoad(history.sets, primary, secondary, MUSCLE_GROUPS, at)
  const thisWeek = load(now)
  const lastWeek = load(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12))
  const days = Array.from({ length: 7 }, (_, index) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index)))
  const today = localDate(now)
  const strength = strengthSummary(strengthSets(lifts), names, liftChanges(lifts, today))
  const main = mainLifts(liftCandidates(exercises, history.sets), today)
  const trained = trainedGroups({ sets: history.sets, primary, secondary, groups: MUSCLE_GROUPS, today })
  return {
    strength,
    main,
    average: strengthAverage(strength, main, today),
    volume: MUSCLE_GROUPS.map((group) => ({ group, thisWeek: thisWeek.get(group.id) ?? 0, lastWeek: lastWeek.get(group.id) ?? 0 })).filter((row) => trained.has(row.group.id)),
    compliance: await Promise.all(
      days.map(async (date) => ({
        date,
        // Pa rrumbullakim: përqindja llogaritet si te Qëllimet e javës (V221b).
        kcal: entries.filter((row) => row.date === date).reduce((total, row) => total + Number(row.kcal ?? 0), 0),
        // Me llojin e ditës që tregon Ushqimi: një stërvitje pas objektivave të ruajtura e ndryshon (V231c).
        target: targets.some((row) => row.date === date) ? ((await dayTargets(store, date))?.kcal ?? null) : null,
      })),
    ),
  }
}

/** Rekordet personale të çdo ushtrimi me peshë (V153), për faqen /progresi/rekordet. */
export async function personalRecordBoard(store: LocalStore): Promise<RecordRow[]> {
  const [history, exercises] = await Promise.all([trainingHistory(store), store.all('exercises')])
  const names = Object.fromEntries(exercises.map((row) => [row.id, String(row.name)]))
  return recordBoard(history.sets, names)
}
