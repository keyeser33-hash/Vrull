import { GROUP_KEYS } from '@/program/library'
import { isTemplateId, type TemplateId } from '@/program/templates'
import type { Equipment, Prescription, ProgressionRule, RepRange, Technique, Tracking } from '@/program/types'

// Programi si skedar (V236c), pa bazë: `<emri>.vrull.json` me blloqet, ditët, ushtrimet dhe recetat, pa sete, pesha,
// shënime a id të përdoruesit. Lidhjet brenda skedarit janë indekse. Leximi pranon vetëm çfarë pranon edhe baza
// (kufijtë e migrimeve) dhe çfarë lexon motori, fushë për fushë: çdo gjë tjetër te skedari bie.

export const PROGRAM_FILE_FORMAT = 'vrull-program'
export const PROGRAM_FILE_VERSION = 1
/** Një program i vërtetë është disa dhjetëra KB. */
export const PROGRAM_FILE_MAX_BYTES = 2 * 1024 * 1024

export interface FileExercise {
  libraryId: string | null
  name: string
  equipment: Equipment
  tracking: Tracking
  primaryMuscles: string[]
  secondaryMuscles: string[]
}

export interface FileRule {
  slot: number
  block: number | null
  week: number | null
  exercise: number | null
  sets: number | null
  restSeconds: number | null
  prescription: Prescription | null
  technique: Technique | null
  progression: ProgressionRule | null
}

export interface ProgramFile {
  format: typeof PROGRAM_FILE_FORMAT
  version: number
  name: string
  template: TemplateId | null
  progression: ProgressionRule | null
  blocks: { name: string; weeks: number }[]
  days: { name: string }[]
  exercises: FileExercise[]
  slots: { day: number; exercise: number; sets: number; restSeconds: number; superset: number | null }[]
  rules: FileRule[]
}

export type ProgramFileProblem = 'not_json' | 'not_program' | 'newer' | 'broken' | 'too_big'

/** Emri i skedarit: pa shenjat që sistemet e skedarëve s'i pranojnë. */
export function programFileName(name: string): string {
  // oxlint-disable-next-line no-control-regex
  const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60)
  return `${safe || 'programi'}.vrull.json`
}

class Broken extends Error {}

type Json = Record<string, unknown>

function object(value: unknown): Json {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Broken()
  return value as Json
}
function list(value: unknown, most: number, least = 0): unknown[] {
  if (!Array.isArray(value) || value.length < least || value.length > most) throw new Broken()
  return value
}
function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Broken()
  return value
}
function whole(value: unknown, min: number, max: number): number {
  if (!Number.isInteger(value)) throw new Broken()
  return number(value, min, max)
}
function text(value: unknown, most = 120): string {
  if (typeof value !== 'string' || !value.trim()) throw new Broken()
  return value.trim().slice(0, most)
}
function choice<T extends string>(value: unknown, values: readonly T[]): T {
  if (!values.includes(value as T)) throw new Broken()
  return value as T
}
const optional = <T>(value: unknown, read: (value: unknown) => T): T | null => (value === null || value === undefined ? null : read(value))

const EQUIPMENT: readonly Equipment[] = ['barbell', 'ez_bar', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other']
const TRACKING: readonly Tracking[] = ['weight_reps', 'bodyweight_reps', 'timed']
const MUSCLES = new Set(Object.values(GROUP_KEYS).flat())
const muscles = (value: unknown) => list(value ?? [], 40).filter((key): key is string => typeof key === 'string' && MUSCLES.has(key))

function range(value: unknown): RepRange {
  const source = object(value)
  const min = whole(source.min, 1, 200)
  return { min, max: optional(source.max, (max) => whole(max, min, 200)), ...(source.beyond === true && { beyond: true }) }
}

function rirRange(value: unknown) {
  const source = object(value)
  const min = number(source.min, 0, 10)
  return { min, max: number(source.max, min, 10) }
}

function prescription(value: unknown): Prescription {
  const source = object(value)
  switch (choice(source.type, ['rep_ladder', 'timed', 'percent_1rm', 'linear', 'rpe', 'rir'] as const)) {
    case 'rep_ladder': {
      const increase = optional(source.blockIncreaseKg, object)
      return {
        type: 'rep_ladder',
        ladder: list(source.ladder, 52, 1).map(range),
        ...(increase && { blockIncreaseKg: { min: number(increase.min, 0, 100), max: number(increase.max, 0, 100) } }),
      }
    }
    case 'timed':
      return { type: 'timed', seconds: whole(source.seconds, 1, 3600) }
    case 'percent_1rm':
      return {
        type: 'percent_1rm',
        weeks: list(source.weeks, 52, 1).map((entry) => {
          const week = object(entry)
          return { percent: number(week.percent, 1, 150), reps: whole(week.reps, 1, 200), ...(week.amrap === true && { amrap: true }) }
        }),
      }
    case 'linear':
      return {
        type: 'linear',
        startKg: number(source.startKg, 0, 1000),
        incrementKg: number(source.incrementKg, 0, 100),
        reps: whole(source.reps, 1, 200),
        failuresBeforeDeload: whole(source.failuresBeforeDeload, 1, 20),
        deloadPercent: number(source.deloadPercent, 0, 90),
      }
    case 'rpe':
      return { type: 'rpe', reps: range(source.reps), rpe: number(source.rpe, 1, 10) }
    case 'rir':
      return { type: 'rir', reps: range(source.reps), rir: rirRange(source.rir) }
  }
}

function technique(value: unknown): Technique {
  const source = object(value)
  switch (choice(source.type, ['none', 'rest_pause', 'drop_set', 'to_failure'] as const)) {
    case 'rest_pause':
      return { type: 'rest_pause', ...(source.restSeconds !== undefined && { restSeconds: whole(source.restSeconds, 1, 900) }) }
    case 'drop_set':
      return { type: 'drop_set', ...(source.percent !== undefined && { percent: number(source.percent, 1, 100) }) }
    case 'to_failure':
      return { type: 'to_failure' }
    case 'none':
      return { type: 'none' }
  }
}

function rule(value: unknown): ProgressionRule {
  const source = object(value)
  return { minRir: number(source.minRir, 0, 10), incrementKg: number(source.incrementKg, 0.01, 100) }
}

function read(source: Json): ProgramFile {
  const blocks = list(source.blocks, 30, 1).map((entry) => {
    const block = object(entry)
    return { name: text(block.name), weeks: whole(block.weeks, 1, 52) }
  })
  const days = list(source.days, 31, 1).map((entry) => ({ name: text(object(entry).name) }))
  const exercises = list(source.exercises, 300).map((entry): FileExercise => {
    const exercise = object(entry)
    return {
      libraryId: optional(exercise.libraryId, (id) => text(id, 200)),
      name: text(exercise.name),
      equipment: choice(exercise.equipment, EQUIPMENT),
      tracking: choice(exercise.tracking, TRACKING),
      primaryMuscles: muscles(exercise.primaryMuscles),
      secondaryMuscles: muscles(exercise.secondaryMuscles),
    }
  })
  const exercise = (value: unknown) => whole(value, 0, exercises.length - 1)
  const slots = list(source.slots, 500).map((entry) => {
    const slot = object(entry)
    return {
      day: whole(slot.day, 0, days.length - 1),
      exercise: exercise(slot.exercise),
      sets: whole(slot.sets, 1, 20),
      restSeconds: whole(slot.restSeconds, 0, 900),
      superset: optional(slot.superset, (group) => whole(group, 1, 20)),
    }
  })
  // Çelësi (sloti, blloku, java) është unik te baza.
  const seen = new Set<string>()
  const rules = list(source.rules, 20_000).map((entry): FileRule => {
    const row = object(entry)
    const slot = whole(row.slot, 0, slots.length - 1)
    const block = optional(row.block, (index) => whole(index, 0, blocks.length - 1))
    const week = optional(row.week, (number_) => whole(number_, 1, 52))
    const key = `${slot}|${block}|${week}`
    if (seen.has(key)) throw new Broken()
    seen.add(key)
    return {
      slot,
      block,
      week,
      exercise: optional(row.exercise, exercise),
      sets: optional(row.sets, (sets) => whole(sets, 1, 20)),
      restSeconds: optional(row.restSeconds, (seconds) => whole(seconds, 0, 900)),
      prescription: optional(row.prescription, prescription),
      technique: optional(row.technique, technique),
      progression: optional(row.progression, rule),
    }
  })
  return {
    format: PROGRAM_FILE_FORMAT,
    version: PROGRAM_FILE_VERSION,
    name: text(source.name),
    template: isTemplateId(source.template) ? source.template : null,
    progression: optional(source.progression, rule),
    blocks,
    days,
    exercises,
    slots,
    rules,
  }
}

export function parseProgramFile(input: string): { ok: true; file: ProgramFile } | { ok: false; problem: ProgramFileProblem } {
  if (input.length > PROGRAM_FILE_MAX_BYTES) return { ok: false, problem: 'too_big' }
  let value: unknown
  try {
    value = JSON.parse(input.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, problem: 'not_json' }
  }
  if (!value || typeof value !== 'object' || (value as Json).format !== PROGRAM_FILE_FORMAT) return { ok: false, problem: 'not_program' }
  const version = (value as Json).version
  if (typeof version !== 'number') return { ok: false, problem: 'broken' }
  if (version > PROGRAM_FILE_VERSION) return { ok: false, problem: 'newer' }
  try {
    return { ok: true, file: read(value as Json) }
  } catch (error) {
    if (error instanceof Broken) return { ok: false, problem: 'broken' }
    throw error
  }
}
