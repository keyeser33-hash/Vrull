import { templateOf } from './program-template'
import { keyLoad, lastWorked, loadLevel, muscleLoad, recoveryAt, workSetsOfWeek } from '@/body/body-map'
import { nextStart, READY_HORIZON_HOURS, recoveryStops, weekDaysUpTo } from '@/body/body-scrub'
import { type BodyTimeline, bodyTimeline } from '@/body/body-time'
import { baseline, type MeasurementRow, type ShapeComparison, shapeComparison, type ShapeScales, shapeScales } from '@/body/body-shape'
import { DEEP_ENTRIES, programRoles } from '@/body/layers'
import { MUSCLE_INFO } from '@/body/muscle-info'
import { localDate, localDay } from '@/lib/calendar'
import { planSession } from '@/program/engine'
import { upcomingDates } from '@/program/week-plan'
import { previousValues, weightAverageBefore } from '@/progress/measure-form'
import { leanMassAt, type TapeProfile } from '@/progress/tape'
import { METRICS } from '@/progress/metrics'
import { type MuscleGroup, MUSCLE_GROUPS } from '@/program/muscles'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import type { HistorySet } from '@/program/loads'
import type { RecoveryStatus } from '@/program/recovery'
import { daySessions } from './session-days'
import { readMissedInput } from './missed-day'
import { trainedOn } from './programme'
import { readSchedule, trainingTimeOn } from './schedule-settings'
import type { LocalStore } from './store'
import { readTargetsProfile } from './targets-profile'
import { activeProgram, trainingHistory, trainingSnapshot } from './training'

// Trupi (SPEC §11, TH-19): për çdo grup muskujsh, setet e javës, niveli i hartës dhe rikuperimi.

export interface BodyGroup {
  group: MuscleGroup
  latin: string
  load: number
  level: 0 | 1 | 2 | 3
  recovery: RecoveryStatus
  hours: number | null
  /** Setet e javës për çdo çelës të grupit, me radhën e grupit, nga ushtrimet që i dinë çelësat. */
  parts: { key: string; load: number }[]
  /** Setet e grupit nga ushtrimet e bibliotekës, që dinë vetëm grupin: nuk ndahen sipas pjesëve. */
  unsplit: number
  /** Ushtrimet e javës së tanishme të programit që e punojnë grupin: kryesorët, pastaj vetëm ndihmësit (karta e muskulit, V53). */
  program: string[]
}

// Ushtrimet e Shortcut to Size kanë çelësat e saktë (Shtojca E); ato të shtuara nga biblioteka i
// marrin nga grupi i free-exercise-db (Shtojca D), p.sh. "shoulders" jep të tria kokat e deltoidit.
const PROGRAM_NAMES = new Set(SHORTCUT_TO_SIZE.exercises.map((exercise) => exercise.name.toLowerCase()))

type ExerciseRow = Awaited<ReturnType<LocalStore['all']>>[number]
const keysOf = (row: Record<string, unknown> | undefined, field: string) => (row?.[field] as string[] | undefined) ?? []

/** Ushtrimet e javës së tanishme të programit aktiv, me radhën e ditëve dhe të sloteve; bosh pa program. */
async function programWeek(store: LocalStore, exercises: ExerciseRow[]) {
  const loaded = await activeProgram(store)
  if (!loaded) return []
  const byId = new Map(exercises.map((row) => [row.id, row]))
  return [...loaded.engine.days]
    .sort((a, b) => a.position - b.position)
    .flatMap((day) => planSession(loaded.engine, { ...loaded.pointer, dayId: day.id, completed: false }).slots)
    .map((slot) => byId.get(slot.exerciseId))
    .filter((row) => row !== undefined)
    .map((row) => ({ name: String(row.name), primary: keysOf(row, 'primary_muscles'), secondary: keysOf(row, 'secondary_muscles') }))
}

/** Gjithçka që lexohet një herë: gjendja e grupeve llogaritet pastaj për çdo ndalesë të rrëshqitësit. */
async function bodySource(store: LocalStore) {
  const [history, exercises] = await Promise.all([trainingHistory(store), store.all('exercises')])
  const week = await programWeek(store, exercises)
  const primary = Object.fromEntries(exercises.map((row) => [row.id, keysOf(row, 'primary_muscles')]))
  const secondary = Object.fromEntries(exercises.map((row) => [row.id, keysOf(row, 'secondary_muscles')]))
  const groupOnly = new Set(exercises.filter((row) => !PROGRAM_NAMES.has(String(row.name).toLowerCase())).map((row) => row.id))
  return { history, primary, secondary, groupOnly, week, last: lastWorked(MUSCLE_GROUPS, history.worked) }
}

/** Grupet me setet e `sets` (brenda javës së `now`) dhe rikuperimin tani. */
function composeGroups(source: Awaited<ReturnType<typeof bodySource>>, sets: HistorySet[], now: Date): BodyGroup[] {
  const { primary, secondary, groupOnly, week } = source
  const load = muscleLoad(sets, primary, secondary, MUSCLE_GROUPS, now)
  const byKey = keyLoad(sets.filter((set) => !groupOnly.has(set.exerciseId)), primary, secondary, now)
  const unsplit = muscleLoad(sets.filter((set) => groupOnly.has(set.exerciseId)), primary, secondary, MUSCLE_GROUPS, now)
  return MUSCLE_GROUPS.map((group) => ({
    group,
    latin: MUSCLE_INFO[group.id]?.latin ?? '',
    load: load.get(group.id) ?? 0,
    level: loadLevel(load.get(group.id) ?? 0),
    ...recoveryOf(source, group, now),
    parts: group.keys.map((key) => ({ key, load: byKey.get(key) ?? 0 })),
    unsplit: unsplit.get(group.id) ?? 0,
    program: Object.values(programRoles(group.keys, week)).flat(),
  }))
}

function recoveryOf(source: Awaited<ReturnType<typeof bodySource>>, group: MuscleGroup, at: Date): Pick<BodyGroup, 'recovery' | 'hours'> {
  const { status, hours } = recoveryAt(source.last.get(group.id) ?? null, at)
  return { recovery: status, hours }
}

export async function bodyView(store: LocalStore, now: Date): Promise<BodyGroup[]> {
  const source = await bodySource(store)
  return composeGroups(source, source.history.sets, now)
}

export interface BodyScrubView {
  /** Gjendja tani. */
  groups: BodyGroup[]
  /** Java që mbushet (V230b): nga e hëna deri sot; e fundit ka të njëjtat numra si `groups`. */
  week: { date: string; groups: BodyGroup[] }[]
  /** Gati për nesër (V230a): nga "Tani" te ora e stërvitjes së radhës, me rikuperimin në çdo ndalesë. */
  ready: {
    stops: { at: Date; groups: BodyGroup[] }[]
    /** Grupet që stërvitja e radhës i punon kryesorë, me radhën e ushtrimeve; bosh pa program. */
    workout: string[]
  }
}

/**
 * Ndalesat e rrëshqitësit. Pas një pauze të gjatë (V261g) dita ku programi vazhdon mbetet ndalesa e fundit, por
 * ndërmjet saj dhe "Tani" rrinë vetëm 72 orët e zakonshme, jo një ndalesë çdo 6 orë për javë të tëra.
 */
function readyStops(now: Date, end: Date | null): Date[] {
  if (!end || end.getTime() - now.getTime() <= READY_HORIZON_HOURS * 3_600_000) return recoveryStops(now, end)
  return [...recoveryStops(now, null), end]
}

/** Stërvitja e radhës: ora e saj (nga datat e Programit) dhe grupet kryesore; null pa program ose pa datë. */
async function nextWorkout(store: LocalStore, now: Date) {
  const [snapshot, sessions, missed, schedule] = await Promise.all([trainingSnapshot(store), daySessions(store), readMissedInput(store), readSchedule(store)])
  if (!snapshot || snapshot.completed) return { at: null, workout: [] as string[] }
  const today = localDate(now)
  const pauses = missed.pauses
  const dates = upcomingDates({ count: 2, trainingDays: [...missed.trainingDays], today: now, trainedToday: trainedOn(sessions, today, missed.reopened), dayTypes: missed.dayTypes, pauses })
  const at = nextStart(
    dates.map((date) => new Date(`${localDate(date)}T${trainingTimeOn(schedule, localDate(date))}:00`)),
    now,
  )
  const keys = snapshot.plan.slots.flatMap((slot) => snapshot.exercises[slot.exerciseId]?.primary ?? [])
  const workout = [...new Set(keys.map((key) => MUSCLE_GROUPS.find((group) => group.keys.includes(key))?.id).filter((id) => id !== undefined))]
  return { at, workout }
}

export async function bodyScrubView(store: LocalStore, now: Date): Promise<BodyScrubView> {
  const [source, next] = await Promise.all([bodySource(store), nextWorkout(store, now)])
  // Çdo ndalesë e javës lexon vetëm setet e javës: me vite të importuara, gjithë historia do të lexohej njëzet herë.
  const sets = workSetsOfWeek(source.history.sets, now)
  const groups = composeGroups(source, sets, now)
  const days = weekDaysUpTo(now)
  const week = days.map((date, index) => ({
    date,
    groups: index === days.length - 1 ? groups : composeGroups(source, sets.filter((set) => localDay(set.loggedAt) <= date), now),
  }))
  // Vetëm rikuperimi është i çastit të ndalesës; "para …" (`hours`) mbetet nga tani, që lista dhe karta të mos thonë orë të së ardhmes.
  const groupsAt = (at: Date) => groups.map((entry) => ({ ...entry, recovery: recoveryOf(source, entry.group, at).recovery }))
  const stops = readyStops(now, next.at).map((at, index) => ({ at, groups: index === 0 ? groups : groupsAt(at) }))
  return { groups, week, ready: { stops, workout: next.workout } }
}

export interface LayerEntry {
  /** Id-ja e zgjedhjes te `DEEP_ENTRIES` (body/layers.ts). */
  id: string
  /** Setet e kësaj jave për muskulin e thellë (kryesori 1, ndihmësi 0,5), si pjesët e grupit. */
  load: number
  /** Ushtrimet e javës së tanishme të programit ku punon: kryesor, pastaj vetëm ndihmës. */
  roles: { primary: string[]; secondary: string[] }
}

/** Shtresat (V2-E1-14, TH-19): për çdo muskul të thellë, setet e javës dhe ku punon te programi. */
export async function layersView(store: LocalStore, now: Date): Promise<LayerEntry[]> {
  const [history, exercises] = await Promise.all([trainingHistory(store), store.all('exercises')])
  const primary = Object.fromEntries(exercises.map((row) => [row.id, keysOf(row, 'primary_muscles')]))
  const secondary = Object.fromEntries(exercises.map((row) => [row.id, keysOf(row, 'secondary_muscles')]))
  // Si te pjesët e grupit: vetëm ushtrimet që i dinë çelësat (jo ato të bibliotekës me grupin).
  const groupOnly = new Set(exercises.filter((row) => !PROGRAM_NAMES.has(String(row.name).toLowerCase())).map((row) => row.id))
  const sets = history.sets.filter((set) => !groupOnly.has(set.exerciseId))
  const load = muscleLoad(sets, primary, secondary, DEEP_ENTRIES.map((entry) => ({ id: entry.id, name: entry.id, keys: entry.keys })), now)
  const week = await programWeek(store, exercises)
  return DEEP_ENTRIES.map((entry) => ({ id: entry.id, load: load.get(entry.id) ?? 0, roles: programRoles(entry.keys, week) }))
}

export interface ShapeView {
  comparison: ShapeComparison | null
  /** Data e matjes që mban emrin e programit aktiv ("Java 0"); null kur asnjë matje s'i përket nisjes së tij. */
  start: string | null
  /** Emri i bllokut të parë të programit ("Java 0"); null pa program. */
  startLabel: string | null
  startTemplate: string | null
  /** Shkalla e modelit "Sot" për çdo zonë. */
  scales: ShapeScales
  /** Pesha e fundit e matur (kg), për modelin bazë të gjendjes bosh; null pa peshë. */
  weightKg: number | null
  /** A ka të paktën një perimetër të matur (pa peshën). */
  hasCircumference: boolean
  bodyFat: BodyFatView
}

export interface BodyFatView {
  points: { date: string; value: number }[]
  /** Masa pa yndyrë (kg) për vlerën e fundit; null pa peshë afër asaj dite. */
  leanKg: number | null
}

/** Vija e yndyrës dhe masa pa yndyrë (V239). */
export async function bodyFatView(store: LocalStore): Promise<BodyFatView> {
  return bodyFatOf(await measurementRows(store))
}

function bodyFatOf(rows: MeasurementRow[]): BodyFatView {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date))
  const of = (key: 'body_fat_pct' | 'weight_kg') => sorted.flatMap((row) => (typeof row.values[key] === 'number' ? [{ date: row.date, value: row.values[key] as number }] : []))
  const points = of('body_fat_pct')
  const last = points.at(-1)
  return { points, leanKg: last ? leanMassAt(of('weight_kg').map((point) => ({ date: point.date, weightKg: point.value })), last) : null }
}

/** Baza e matjeve: dita kur nisi programi aktiv dhe blloku i tij i parë. */
function baseOf(loaded: Awaited<ReturnType<typeof activeProgram>>) {
  const startedAt = loaded?.state.started_at as string | null | undefined
  const first = loaded ? [...loaded.engine.blocks].sort((a, b) => a.position - b.position)[0] : undefined
  return { start: startedAt ? localDay(startedAt) : null, startLabel: first?.name ?? null, startTemplate: templateOf(loaded?.row) }
}

/**
 * Matja që mban emrin e programit (V262a): një ndalesë (datë me centimetra te një zonë me dy matje), jo më larg se
 * 7 ditë nga nisja; e fundit deri atë ditë, ose e para pas saj. Krahasimi dhe ndalesat nisin gjithnjë me matjen e parë;
 * programi vetëm i jep emër njërës.
 */
function namedDate(timeline: BodyTimeline | null, start: string | null): string | null {
  if (!start || !timeline) return null
  const near = timeline.stops
    .filter((stop) => stop.kind === 'measured' && Math.abs(Date.parse(stop.date) - Date.parse(start)) <= 7 * 86_400_000)
    .map((stop) => ({ date: stop.date, value: 0 }))
  return baseline(near, start)?.date ?? null
}

/** Trupi sipas matjeve (V12, V2-E1-14): perimetrat nga matja e parë te e fundit. */
export async function shapeView(store: LocalStore): Promise<ShapeView> {
  const [measurements, loaded] = await Promise.all([measurementRows(store), activeProgram(store)])
  const { start: startedOn, startLabel, startTemplate } = baseOf(loaded)
  // Dita e sotme i duhet vetëm parashikimit, që këtu nuk numërohet.
  const start = namedDate(bodyTimeline(measurements, null, ''), startedOn)
  const comparison = shapeComparison(measurements, null)
  const weights = measurements.filter((row) => row.values.weight_kg !== null && row.values.weight_kg !== undefined).sort((a, b) => a.date.localeCompare(b.date))
  const hasCircumference = measurements.some((row) => METRICS.some((metric) => metric.key !== 'weight_kg' && row.values[metric.key] !== null && row.values[metric.key] !== undefined))
  return { comparison, start, startLabel, startTemplate, scales: shapeScales(comparison), weightKg: weights.at(-1)?.values.weight_kg ?? null, hasCircumference, bodyFat: bodyFatOf(measurements) }
}

/** Të gjitha matjet, një rresht për datë, me vlerat si numra (null kur mungojnë). */
async function measurementRows(store: LocalStore): Promise<MeasurementRow[]> {
  const rows = await store.all('body_measurements')
  return rows.map((row) => ({
    date: String(row.date),
    values: Object.fromEntries(METRICS.map((metric) => [metric.key, row[metric.key] === null || row[metric.key] === undefined ? null : Number(row[metric.key])])),
  }))
}

export interface TimeView {
  /** Null pa asnjë perimetër me dy matje. */
  timeline: BodyTimeline | null
  start: string | null
  startLabel: string | null
  startTemplate: string | null
}

/** Makina e kohës (V52, V230c): një ndalesë për çdo datë me matje dhe parashikimi. */
export async function timeView(store: LocalStore, now: Date): Promise<TimeView> {
  const [measurements, loaded] = await Promise.all([measurementRows(store), activeProgram(store)])
  const { start, startLabel, startTemplate } = baseOf(loaded)
  const timeline = bodyTimeline(measurements, null, localDate(now))
  return { timeline, start: namedDate(timeline, start), startLabel, startTemplate }
}

export interface MeasureContext {
  /** Data e formës; ekrani pret kontekstin e datës së re para se ta mbushë. */
  date: string
  /** Matja e ruajtur në këtë datë (ndryshohet), ose null për një matje të re. */
  saved: MeasurementRow['values'] | null
  /** Vlera e fundit e çdo matjeje para datës. */
  previous: ReturnType<typeof previousValues>
  /** Mesatarja 7-ditore e peshës para datës. */
  average: number | null
  /** Gjinia dhe gjatësia e profilit, për vlerësimin me shirit (V239). */
  tape: TapeProfile
}

/** Çfarë i duhet formës "Shto matjen" për një datë (bordi "Trupi · Shto matjen"). */
export async function measureContext(store: LocalStore, date: string): Promise<MeasureContext> {
  const [rows, { sex, heightCm }] = await Promise.all([measurementRows(store), readTargetsProfile(store)])
  return { date, saved: rows.find((row) => row.date === date)?.values ?? null, previous: previousValues(rows, date), average: weightAverageBefore(rows, date), tape: { sex, heightCm } }
}

