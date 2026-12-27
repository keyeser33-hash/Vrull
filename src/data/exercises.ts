import { removedExercises } from './own-exercises'
import { templateOf } from './program-template'
import {
  buildCatalog,
  type CatalogItem,
  type CatalogRow,
  keysOf,
  libraryGroupsOf,
  nameStatus,
  normalName,
  takenNames,
} from '@/program/exercise-catalog'
import { type LibraryExercise, libraryTracking, loadLibrary } from '@/program/library'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import type { Equipment, Tracking } from '@/program/types'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { activeProgram, exerciseFromLibrary } from './training'

// Biblioteka, faqja e ushtrimit dhe "Krijo ushtrim" mbi bazën lokale (V2-E1-09). Biblioteka e
// free-exercise-db ngarkohet vetëm kur hapet një nga këto ekrane (library.json, ~100 kB).

/** Emrat e ushtrimeve të programeve të gatshme: nuk janë "të tuat" edhe pa ID në bibliotekë. */
const PROGRAM_NAMES = new Set(SHORTCUT_TO_SIZE.exercises.map((exercise) => normalName(exercise.name)))

async function catalogRows(store: LocalStore): Promise<CatalogRow[]> {
  return (await store.all('exercises')).map((row) => ({
    id: row.id,
    name: String(row.name),
    libraryId: (row.library_id as string | null | undefined) ?? null,
    equipment: row.equipment as Equipment,
    primary: (row.primary_muscles as string[] | undefined) ?? [],
    secondary: (row.secondary_muscles as string[] | undefined) ?? [],
  }))
}

export interface ExerciseCatalog {
  items: CatalogItem[]
  /** Sa ushtrime ka biblioteka e free-exercise-db (pa ato të telefonit). */
  libraryCount: number
  /** Emrat që një ushtrim i ri nuk mund t'i marrë. */
  taken: Set<string>
}

/** ID-të e ushtrimeve të programit aktiv, me ato që hyjnë vetëm në disa blloqe ose javë. */
async function activeExerciseIds(store: LocalStore): Promise<Set<string>> {
  const programId = (await settingsRow(store))?.active_program_id as string | undefined
  if (!programId) return new Set()
  const [slots, rules] = await Promise.all([store.where('program_slots', 'program_id', programId), store.where('slot_prescriptions', 'program_id', programId)])
  return new Set([...slots, ...rules].flatMap((row) => (row.exercise_id ? [String(row.exercise_id)] : [])))
}

export async function exerciseCatalog(store: LocalStore): Promise<ExerciseCatalog> {
  const [library, rows, active, removed] = await Promise.all([loadLibrary(), catalogRows(store), activeExerciseIds(store), removedExercises(store)])
  const items = buildCatalog(library, rows, PROGRAM_NAMES, active).map((item) => (item.own && item.key in removed ? { ...item, removed: true } : item))
  return { items, libraryCount: library.length, taken: takenNames(library, rows) }
}

/** Një ushtrim i zgjedhshëm: çka i duhet editorit (`LibraryExercise`) dhe rreshti i katalogut për kërkimin. */
export interface ExerciseChoice extends LibraryExercise {
  item: CatalogItem
}

/**
 * Zgjedhja e ushtrimit te editori dhe te seanca (LibraryPicker): e njëjta listë si Biblioteka (V216), me ushtrimet e tua
 * të parat. Ushtrimi në telefon mban emrin e tij dhe `exerciseId`, që `exerciseFromLibrary` të marrë pikërisht atë rresht.
 */
export async function exerciseChoices(store: LocalStore): Promise<ExerciseChoice[]> {
  const [library, { items }] = await Promise.all([loadLibrary(), exerciseCatalog(store)])
  const byId = new Map(library.map((entry) => [entry.id, entry]))
  return [...items]
    .sort((a, b) => Number(b.own) - Number(a.own))
    .map((item) => {
      const entry = item.libraryId ? byId.get(item.libraryId) : undefined
      return {
        id: entry?.id ?? item.key,
        exerciseId: item.exerciseId ?? undefined,
        name: item.name,
        equipment: item.equipment,
        primary: entry?.primary ?? libraryGroupsOf(item.primary),
        secondary: entry?.secondary ?? libraryGroupsOf(item.secondary),
        item,
      }
    })
}

export interface ExerciseDetail extends CatalogItem {
  tracking: Tracking
  videoUrl: string | null
  /** Shënimi i përdoruesit (V182). */
  note: string | null
  /** Setet e ushtrimit te programi aktiv ("4 sete te Shortcut to Size"), kur është aty. */
  programSets: { programName: string; template: string | null; sets: number } | null
}

/** Ushtrimi sipas ID-së në telefon ose ID-së së bibliotekës; null kur nuk gjendet. */
export async function exerciseDetail(store: LocalStore, key: string): Promise<ExerciseDetail | null> {
  const { items } = await exerciseCatalog(store)
  const item =
    items.find((candidate) => candidate.key === key) ??
    items.find((candidate) => candidate.exerciseId !== null && candidate.libraryId === key) ??
    null
  if (!item) return null
  const row = item.exerciseId ? await store.get('exercises', item.exerciseId) : undefined
  const tracking = (row?.tracking as Tracking | undefined) ?? libraryTracking({ id: item.libraryId ?? undefined, equipment: item.equipment })
  let programSets: ExerciseDetail['programSets'] = null
  if (item.exerciseId) {
    const program = await activeProgram(store)
    const sets = program?.engine.slots.filter((slot) => slot.exerciseId === item.exerciseId).map((slot) => slot.sets) ?? []
    if (program && sets.length) programSets = { programName: String(program.row.name), template: templateOf(program.row), sets: Math.max(...sets) }
  }
  return { ...item, tracking, videoUrl: (row?.video_url as string | null | undefined) ?? null, note: (row?.notes as string | null | undefined) || null, programSets }
}

/** Rreshti në telefon i ushtrimit (p.sh. për t'i shtuar videon); ushtrimi i bibliotekës e merr një herë. */
export async function exerciseRowFor(store: LocalStore, item: Pick<CatalogItem, 'exerciseId' | 'libraryId'>): Promise<string> {
  if (item.exerciseId) return item.exerciseId
  const entry = (await loadLibrary()).find((candidate) => candidate.id === item.libraryId)
  if (!entry) throw new Error('Ushtrimi nuk është në bibliotekë.')
  return exerciseFromLibrary(store, entry)
}

export interface NewExercise {
  name: string
  equipment: Equipment
  tracking: Tracking
  /** Grupet e ekranit (muscles.ts): kryesorët numërohen 1 set, ndihmësit 0,5. */
  primaryGroups: string[]
  secondaryGroups: string[]
  videoUrl: string | null
}

/**
 * "Krijo ushtrim": ushtrimi i përdoruesit, me çelësat e grupeve të zgjedhura (si ushtrimet e
 * bibliotekës që dinë vetëm grupin). Emri është unik kundrejt bibliotekës dhe telefonit.
 */
export async function createExercise(store: LocalStore, input: NewExercise): Promise<string> {
  const { taken } = await exerciseCatalog(store)
  const status = nameStatus(input.name, taken)
  if (status !== 'new') throw new Error(`Emri: ${status}`)
  if (input.primaryGroups.length === 0) throw new Error('Mungon muskuli primary')
  const primary = keysOf(input.primaryGroups)
  const row = await store.put('exercises', {
    name: input.name.trim().replace(/\s+/g, ' '),
    library_id: null,
    equipment: input.equipment,
    tracking: input.tracking,
    primary_muscles: primary,
    secondary_muscles: keysOf(input.secondaryGroups).filter((key) => !primary.includes(key)),
    video_url: input.videoUrl,
  })
  return row.id
}
