import { toKg, type WeightUnit } from '@/lib/weight-unit'
import { parseCsv } from './csv'

// Leximi i eksporteve CSV të Hevy dhe Strong (V236b), pa UI dhe pa bazë. Format e njohura (kreu i rreshtit të parë):
// - Hevy: title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,
//   weight_kg|weight_lbs,reps,distance_km|distance_miles,duration_seconds,rpe; data "8 Jun 2026, 20:13" ose ISO;
//   set_type: normal, warmup, failure, dropset.
// - Strong (i vjetri): Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,
//   Workout Notes,RPE; data "2024-03-04 18:05:32", zgjatja "1h 5m"; Set Order: numri, W, D, F, ose rreshta "Rest Timer".
// - Strong (me `;`): …,Set Order,Weight,Weight Unit,Reps,RPE,Distance,Distance Unit,Seconds,Notes,Workout Notes,
//   Workout Duration.
// - Strong (i riu): "Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";…;
//   "Distance (meters)";"Seconds";"Notes";"Workout Notes".
// Burimet (kërkimi i kodit në GitHub, 27.12.2026): brensch/lift fuzz/seeds/import, ayut0-dev/workout-tracker fixtures,
// DeanPhillipsOKC/repbunny-code e2e/fixtures/imports, anzrtone/analog import/fixtures/strong-semicolon.csv,
// mtanzim/vis-strong-go server/fixtures, medmdime/PRSET dhe AdamHikl/mizyun fixtures e Hevy, cubetes/coaich
// scripts/import_strong.py; repstack.pages.dev/tools/strong-csv-template.

export type ImportSource = 'hevy' | 'strong'
export type ImportedKind = 'normal' | 'warmup' | 'drop' | 'failure'

export interface ImportedSet {
  kind: ImportedKind
  weightKg: number | null
  reps: number | null
  seconds: number | null
  rpe: number | null
  note: string | null
}

export interface ImportedWorkout {
  /** Çelësi nga përmbajtja: fillimi dhe titulli. */
  key: string
  startedAt: Date
  endedAt: Date
  title: string
  notes: string | null
  exercises: { name: string; sets: ImportedSet[] }[]
}

export interface ParsedWorkouts {
  ok: true
  source: ImportSource
  workouts: ImportedWorkout[]
  /** Rreshtat pa përsëritje e pa kohë, ose pa datë: nuk hyjnë. */
  skipped: number
  /** Rreshtat me mbi 200 përsëritje dhe pa kohë: baza nuk i mban. */
  tooManyReps: number
  /** Skedari nuk e thotë njësinë e peshës (Strong i vjetër): peshat janë ende numrat e skedarit. */
  unitUnknown: boolean
}

export type ParseProblem = 'unknown' | 'empty'

/** Rreshtat e shumtë që një importim pranon: mbi këtë, skedari nuk është i një personi. */
export const MAX_ROWS = 60_000
const MAX_WORKOUT_MS = 24 * 3_600_000
const MILE_KM = 1.609344
const MAX_REPS = 200
const MAX_SECONDS = 3600

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Data dhe ora si i shkruajnë dy app-et, me orën e telefonit kur skedari s'thotë zonën. Null kur s'lexohet. */
export function parseDate(text: string): Date | null {
  const value = text.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(value)
  if (iso) {
    const [, year, month, day, hour = '12', minute = '0', second = '0', zone] = iso
    if (zone) return valid(new Date(value.replace(' ', 'T')))
    return local(+year, +month - 1, +day, +hour, +minute, +second)
  }
  const named = /^(?:(\d{1,2}) ([A-Za-z]{3,})|([A-Za-z]{3,}) (\d{1,2}),?) (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/.exec(value)
  if (!named) return null
  const [, dayFirst, monthAfter, monthFirst, dayAfter, year, hour, minute, second = '0', half] = named
  const month = MONTHS.indexOf((monthAfter ?? monthFirst).slice(0, 3).toLowerCase())
  if (month < 0) return null
  const hours = half ? (+hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : +hour
  return local(+year, month, +(dayFirst ?? dayAfter), hours, +minute, +second)
}

const valid = (date: Date) => (Number.isNaN(date.getTime()) ? null : date)

function local(year: number, month: number, day: number, hour: number, minute: number, second: number): Date | null {
  const date = new Date(year, month, day, hour, minute, second)
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day && hour < 24 && minute < 60 ? date : null
}

/** "1h 5m", "48m", "46s", ose sekonda (`Duration (sec)`); në milisekonda. */
export function parseDuration(text: string): number {
  const value = text.trim()
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 1000
  const clock = /^(\d+):(\d{2}):(\d{2})$/.exec(value)
  if (clock) return (+clock[1] * 3600 + +clock[2] * 60 + +clock[3]) * 1000
  const part = (unit: string) => Number(new RegExp(`(\\d+)\\s*${unit}(?![a-z])`).exec(value)?.[1] ?? 0)
  return (part('h') * 3600 + part('(?:m|min)') * 60 + part('s')) * 1000
}

/** Numri me pikë ose me presje dhjetore; null kur bosh ose jo numër. */
function number(text: string | undefined): number | null {
  const value = (text ?? '').trim()
  if (!value) return null
  const parsed = Number(value.includes('.') ? value : value.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

const clean = (text: string | undefined, most = 2000) => (text ?? '').trim().slice(0, most) || null
const positive = (value: number | null) => (value !== null && value > 0 ? value : null)

/**
 * Kufijtë e bazës (`set_logs`): pesha e padurueshme ose negative nuk hyn; koha mbi një orë pritet te kufiri dhe e
 * vërteta shkon te shënimi (`extra`); mbi 200 përsëritje s'ka vlerë të saktë për t'u ruajtur. Te ushtrimet
 * "(Assisted)" kilogramët janë ndihmë, jo peshë e ngritur (Strong i shkruan edhe negativë): vetëm te shënimi.
 */
function setValues(exercise: string, weight: number | null, reps: number | null, seconds: number | null, rpe: number | null) {
  const whole = reps === null ? null : Math.round(reps)
  const time = positive(seconds)
  const assisted = /\(assisted\)\s*$/i.test(exercise)
  const extra: string[] = []
  if (assisted && weight !== null && weight !== 0) extra.push(`−${Math.round(Math.abs(weight) * 100) / 100} kg`)
  if (time !== null && time > MAX_SECONDS) extra.push(`${Math.round(time / 60)} min`)
  return {
    values: {
      weightKg: !assisted && weight !== null && weight >= 0 && weight < 10_000 ? Math.round(weight * 100) / 100 : null,
      reps: whole !== null && whole > 0 && whole <= MAX_REPS ? whole : null,
      seconds: time === null ? null : Math.min(Math.round(time), MAX_SECONDS),
      rpe: rpe !== null && rpe >= 1 && rpe <= 10 ? Math.round(rpe * 10) / 10 : null,
    },
    extra,
    tooManyReps: whole !== null && whole > MAX_REPS && time === null,
  }
}

const joined = (parts: (string | null)[]) => parts.filter(Boolean).join(' · ') || null

interface Line {
  startedAt: Date
  endedAt: Date
  title: string
  workoutNote: string | null
  exercise: string
  set: ImportedSet | null
  tooManyReps: boolean
  exerciseNote: string | null
}

const normalHeader = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** Gjen kolonën me njërin nga emrat; -1 kur mungon. */
const column = (header: string[], ...names: string[]) => header.findIndex((entry) => names.includes(entry))

function hevyLines(header: string[], rows: string[][]): { lines: (Line | null)[]; unitUnknown: boolean } {
  const at = {
    title: column(header, 'title'),
    start: column(header, 'start_time'),
    end: column(header, 'end_time'),
    description: column(header, 'description'),
    exercise: column(header, 'exercise_title'),
    exerciseNote: column(header, 'exercise_notes'),
    type: column(header, 'set_type'),
    kg: column(header, 'weight_kg'),
    lbs: column(header, 'weight_lbs'),
    reps: column(header, 'reps'),
    km: column(header, 'distance_km'),
    miles: column(header, 'distance_miles'),
    meters: column(header, 'distance_meters'),
    seconds: column(header, 'duration_seconds'),
    rpe: column(header, 'rpe'),
  }
  const kinds: Record<string, ImportedKind> = { warmup: 'warmup', dropset: 'drop', failure: 'failure' }
  const lines = rows.map((row): Line | null => {
    const startedAt = parseDate(row[at.start] ?? '')
    const exercise = (row[at.exercise] ?? '').trim()
    if (!startedAt || !exercise) return null
    const pounds = number(row[at.lbs])
    const kg = number(row[at.kg]) ?? (pounds === null ? null : toKg(pounds, 'lb'))
    const km = number(row[at.km]) ?? scaled(number(row[at.miles]), MILE_KM) ?? scaled(number(row[at.meters]), 0.001)
    const { values, extra, tooManyReps } = setValues(exercise, kg, number(row[at.reps]), number(row[at.seconds]), number(row[at.rpe]))
    return {
      startedAt,
      endedAt: parseDate(row[at.end] ?? '') ?? startedAt,
      title: (row[at.title] ?? '').trim(),
      workoutNote: clean(row[at.description]),
      exercise,
      exerciseNote: clean(row[at.exerciseNote]),
      set: hasEffort(values) ? { ...values, kind: kinds[(row[at.type] ?? '').trim().toLowerCase()] ?? 'normal', note: joined([distanceNote(km), ...extra]) } : null,
      tooManyReps,
    }
  })
  return { lines, unitUnknown: false }
}

const scaled = (value: number | null, factor: number) => (value === null ? null : value * factor)
const hasEffort = (set: { reps: number | null; seconds: number | null }) => set.reps !== null || set.seconds !== null
const distanceNote = (km: number | null) => (km !== null && km > 0 ? `${Math.round(km * 1000) / 1000} km` : null)

function strongLines(header: string[], rows: string[][], unit: WeightUnit | null): { lines: (Line | null | 'other')[]; unitUnknown: boolean } {
  const at = {
    date: column(header, 'date'),
    title: column(header, 'workout name'),
    duration: column(header, 'duration', 'duration (sec)', 'workout duration'),
    exercise: column(header, 'exercise name'),
    order: column(header, 'set order'),
    weight: column(header, 'weight', 'weight (kg)', 'weight (lbs)', 'weight (lb)'),
    weightUnit: column(header, 'weight unit'),
    reps: column(header, 'reps'),
    distance: column(header, 'distance', 'distance (meters)'),
    distanceUnit: column(header, 'distance unit'),
    seconds: column(header, 'seconds'),
    notes: column(header, 'notes'),
    workoutNotes: column(header, 'workout notes'),
    rpe: column(header, 'rpe'),
  }
  const weightHeader = header[at.weight] ?? ''
  const headerUnit: WeightUnit | null = weightHeader.includes('(kg)') ? 'kg' : weightHeader.includes('(lb') ? 'lb' : null
  const unitUnknown = at.weight >= 0 && !headerUnit && at.weightUnit < 0
  const meters = header[at.distance] === 'distance (meters)'
  const lines = rows.map((row): Line | null | 'other' => {
    const order = (row[at.order] ?? '').trim().toLowerCase()
    if (order === 'rest timer') return 'other'
    const startedAt = parseDate(row[at.date] ?? '')
    const exercise = (row[at.exercise] ?? '').trim()
    if (!startedAt || !exercise) return null
    const rowUnit = (row[at.weightUnit] ?? '').trim().toLowerCase()
    const own: WeightUnit = headerUnit ?? (rowUnit.startsWith('lb') ? 'lb' : rowUnit ? 'kg' : (unit ?? 'kg'))
    const weight = number(row[at.weight])
    const distance = number(row[at.distance])
    const distanceUnit = (row[at.distanceUnit] ?? '').trim().toLowerCase()
    // Distanca pa njësi e Strong-ut të vjetër merret si numri i vet, pa emër njësie.
    const km = distance === null ? null : meters || distanceUnit === 'm' ? distance / 1000 : distanceUnit.startsWith('mi') ? distance * MILE_KM : distanceUnit === 'km' ? distance : null
    const { values, extra, tooManyReps } = setValues(exercise, weight === null ? null : toKg(weight, own), number(row[at.reps]), number(row[at.seconds]), number(row[at.rpe]))
    const kind: ImportedKind = order === 'w' ? 'warmup' : order === 'd' ? 'drop' : order === 'f' ? 'failure' : 'normal'
    const note = clean(row[at.notes])
    return {
      startedAt,
      endedAt: new Date(startedAt.getTime() + Math.min(parseDuration(row[at.duration] ?? ''), MAX_WORKOUT_MS)),
      title: (row[at.title] ?? '').trim(),
      workoutNote: clean(row[at.workoutNotes]),
      exercise,
      exerciseNote: null,
      // Rreshtat "Note" të Strong-ut mbajnë vetëm shënimin.
      set: order !== 'note' && hasEffort(values) ? { ...values, kind, note: joined([note, distanceNote(km), ...extra]) } : null,
      tooManyReps,
      ...(order === 'note' ? { exerciseNote: note } : {}),
    }
  })
  return { lines, unitUnknown }
}

/**
 * Lexon tekstin e një eksporti. `unit`: njësia e peshave kur skedari nuk e thotë (Strong i vjetër). Seancat dalin nga
 * më e vjetra, ushtrimet me radhën e tyre të parë.
 */
export function parseWorkoutCsv(text: string, unit: WeightUnit | null = null): ParsedWorkouts | { ok: false; problem: ParseProblem } {
  const [first, ...rows] = parseCsv(text)
  if (!first) return { ok: false, problem: 'empty' }
  if (rows.length > MAX_ROWS) return { ok: false, problem: 'unknown' }
  const header = first.map(normalHeader)
  const source: ImportSource | null =
    header.includes('exercise_title') && header.includes('start_time')
      ? 'hevy'
      : header.includes('exercise name') && header.includes('date') && header.includes('set order')
        ? 'strong'
        : null
  if (!source) return { ok: false, problem: 'unknown' }
  const read = source === 'hevy' ? hevyLines(header, rows) : strongLines(header, rows, unit)

  const workouts = new Map<string, ImportedWorkout>()
  const exerciseNotes = new Map<ImportedWorkout['exercises'][number], Set<string>>()
  let skipped = 0
  let tooManyReps = 0
  for (const line of read.lines) {
    if (line === 'other') continue
    if (!line) {
      skipped++
      continue
    }
    const key = `${line.startedAt.toISOString()}|${line.title.toLowerCase()}`
    let workout = workouts.get(key)
    if (!workout) {
      const length = line.endedAt.getTime() - line.startedAt.getTime()
      const endedAt = length >= 0 && length <= MAX_WORKOUT_MS ? line.endedAt : line.startedAt
      workout = { key, startedAt: line.startedAt, endedAt, title: line.title, notes: line.workoutNote, exercises: [] }
      workouts.set(key, workout)
    }
    if (!line.set && line.tooManyReps) tooManyReps++
    else if (!line.set && line.exerciseNote === null) skipped++
    if (!line.set && line.exerciseNote === null) continue
    let exercise = workout.exercises.find((entry) => entry.name === line.exercise)
    if (!exercise) {
      exercise = { name: line.exercise, sets: [] }
      workout.exercises.push(exercise)
    }
    if (line.exerciseNote) {
      const seen = exerciseNotes.get(exercise) ?? new Set<string>()
      exerciseNotes.set(exercise, seen.add(line.exerciseNote))
    }
    if (line.set) exercise.sets.push(line.set)
  }
  // Shënimet e ushtrimit (Hevy i përsërit te çdo rresht) rrinë një herë te seti i parë i tij.
  for (const [exercise, notes] of exerciseNotes) {
    const [first] = exercise.sets
    if (first) first.note = [...notes, first.note].filter(Boolean).join(' · ')
  }
  for (const workout of workouts.values()) workout.exercises = workout.exercises.filter((exercise) => exercise.sets.length > 0)
  const list = [...workouts.values()].filter((workout) => workout.exercises.length > 0).sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
  if (list.length === 0) return { ok: false, problem: 'empty' }
  return { ok: true, source, workouts: list, skipped, tooManyReps, unitUnknown: read.unitUnknown }
}
