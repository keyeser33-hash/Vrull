import { removedIds } from './removed-programs'
import { keysOf, groupsOf, nameStatus, takenNames } from '@/program/exercise-catalog'
import { loadLibrary } from '@/program/library'
import { trackingLock } from '@/program/own-exercise'
import type { Tracking } from '@/program/types'
import { localDate } from '@/lib/calendar'
import type { NewExercise } from './exercises'
import { templateOf } from './program-template'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Ushtrimet e mia (V254): ndryshimi dhe heqja nga biblioteka. Heqja nuk e fshin rreshtin, që historiku ta mbajë emrin:
// ID-ja ruhet te `user_settings.reminders` (çelësi `removed_exercises`) si ID → dita. Nuk është "Mos e propozo" (V243),
// që vlen për ushtrimet e bibliotekës dhe i lë te lista.

const KEY = 'removed_exercises'

function parse(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

/** ID-ja e ushtrimit → dita kur u hoq. */
export async function removedExercises(store: LocalStore): Promise<Record<string, string>> {
  return parse(((await settingsRow(store))?.reminders as Record<string, unknown> | null | undefined)?.[KEY])
}

export async function setExerciseRemoved(store: LocalStore, exerciseId: string, removed: boolean) {
  const row = await settingsRow(store)
  if (!row) throw new Error('Mungojnë cilësimet.')
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => {
    const map = { ...parse(current[KEY]) }
    if (removed) map[exerciseId] ??= localDate(store.now())
    else delete map[exerciseId]
    return { [KEY]: map }
  })
}

export interface ExerciseUse {
  /** Setet e regjistruara. */
  sets: number
  /** Programet që e kanë, me ditët (emrat si ruhen). */
  programs: { id: string; name: string; template: string | null; days: string[] }[]
}

export async function exerciseUse(store: LocalStore, exerciseId: string): Promise<ExerciseUse> {
  const [logs, allPrograms, days, slots, rules, [settings]] = await Promise.all([
    store.where('set_logs', 'exercise_id', exerciseId),
    store.all('programs'),
    store.all('program_days'),
    store.all('program_slots'),
    store.all('slot_prescriptions'),
    store.all('user_settings'),
  ])
  const removed = removedIds(settings)
  const programs = allPrograms.filter((program) => !removed.has(program.id))
  const ruled = new Set(rules.filter((row) => row.exercise_id === exerciseId).map((row) => String(row.slot_id)))
  const dayIds = new Set(slots.filter((slot) => slot.exercise_id === exerciseId || ruled.has(slot.id)).map((slot) => String(slot.day_id)))
  const used = days.filter((day) => dayIds.has(day.id)).sort((a, b) => Number(a.position) - Number(b.position))
  return {
    sets: logs.length,
    programs: programs.flatMap((program) => {
      const own = used.filter((day) => day.program_id === program.id)
      return own.length ? [{ id: program.id, name: String(program.name), template: templateOf(program), days: own.map((day) => String(day.name)) }] : []
    }),
  }
}

/** Grupet janë të njëjta: çelësat e saktë të muskujve (p.sh. nga importi i PDF-së) mbeten siç janë. */
const sameGroups = (keys: string[], groups: string[]) => [...groupsOf(keys)].sort().join() === [...groups].sort().join()

export async function updateExercise(store: LocalStore, exerciseId: string, input: NewExercise) {
  const [row, rows, library, use] = await Promise.all([store.get('exercises', exerciseId), store.all('exercises'), loadLibrary(), exerciseUse(store, exerciseId)])
  if (!row || row.library_id) throw new Error('Ndryshohen vetëm ushtrimet e tua.')
  const status = nameStatus(
    input.name,
    takenNames(
      library,
      rows.filter((other) => other.id !== exerciseId).map((other) => ({ name: String(other.name) })),
    ),
  )
  if (status !== 'new') throw new Error(`Emri: ${status}`)
  if (input.primaryGroups.length === 0) throw new Error('Mungon muskuli primary')
  if (trackingLock(row.tracking as Tracking, input.tracking, { sets: use.sets, planned: use.programs.length > 0 })) throw new Error('Mënyra e matjes nuk ndryshohet.')
  const oldPrimary = (row.primary_muscles as string[] | undefined) ?? []
  const oldSecondary = (row.secondary_muscles as string[] | undefined) ?? []
  const kept = sameGroups(oldPrimary, input.primaryGroups) && sameGroups(oldSecondary, input.secondaryGroups)
  const primary = kept ? oldPrimary : keysOf(input.primaryGroups)
  await store.put('exercises', {
    id: exerciseId,
    name: input.name.trim().replace(/\s+/g, ' '),
    equipment: input.equipment,
    tracking: input.tracking,
    primary_muscles: primary,
    secondary_muscles: kept ? oldSecondary : keysOf(input.secondaryGroups).filter((key) => !primary.includes(key)),
    video_url: input.videoUrl,
  })
}
