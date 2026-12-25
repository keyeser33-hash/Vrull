import { en as domainEn, sq as domainSq } from '@/i18n/areas/domain'
import { en as programmeEn, sq as programmeSq } from '@/i18n/areas/programme'
import { GROUP_KEYS, type LibraryExercise, muscleKeys } from './library'
import { MUSCLE_GROUPS } from './muscles'
import type { Equipment } from './types'

// Biblioteka e ekranit (V2-E1-09, bordi "Biblioteka"): ushtrimet e free-exercise-db bashkë me ato që
// janë në telefon (Shortcut to Size, ato të shtuara nga biblioteka dhe ato që krijoi përdoruesi).
// Funksione të pastra; leximi i bazës është te data/exercises.ts.

/** Ushtrimi në telefon (tabela `exercises`), me çelësat e muskujve të Shtojcës D. */
export interface CatalogRow {
  id: string
  name: string
  libraryId: string | null
  equipment: Equipment
  primary: string[]
  secondary: string[]
}

export interface CatalogItem {
  /** Çelësi i rrugës: ID-ja në telefon kur ushtrimi është aty, përndryshe ID-ja e bibliotekës. */
  key: string
  exerciseId: string | null
  /** ID-ja te free-exercise-db (për foton), edhe kur ushtrimi në telefon e ka gjetur me emër. */
  libraryId: string | null
  name: string
  /** Emri te biblioteka, kur ushtrimi në telefon quhet ndryshe ("Squat" / "Barbell Squat"); kërkohet edhe me të. */
  alias: string | null
  /** Te programi aktiv. */
  active: boolean
  equipment: Equipment
  primary: string[]
  secondary: string[]
  /** I krijuar nga përdoruesi ("I yti"): as nga biblioteka, as nga një program i gatshëm. */
  own: boolean
}

/** Emri pa dallim shkronjash dhe hapësirash të tepërta: "Bench  press " = "bench press". */
export const normalName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

const byName = (a: CatalogItem, b: CatalogItem) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

/**
 * Biblioteka dhe ushtrimet në telefon si një listë A–Z. Ushtrimi në telefon zë vendin e atij të
 * bibliotekës me të njëjtën ID ose me të njëjtin emër (historia mbetet bashkë, si te editori).
 * `programNames`: emrat e ushtrimeve të programeve të gatshme, që nuk janë "të tuat".
 */
export function buildCatalog(library: LibraryExercise[], rows: CatalogRow[], programNames: Set<string>, activeIds: ReadonlySet<string> = new Set()): CatalogItem[] {
  const byId = new Map(library.map((entry) => [entry.id, entry]))
  const byLibraryName = new Map(library.map((entry) => [normalName(entry.name), entry]))
  const merged = new Set<string>()
  const items: CatalogItem[] = rows.map((row) => {
    const entry = (row.libraryId ? byId.get(row.libraryId) : undefined) ?? byLibraryName.get(normalName(row.name))
    if (entry) merged.add(entry.id)
    return {
      key: row.id,
      exerciseId: row.id,
      libraryId: entry?.id ?? row.libraryId,
      name: row.name,
      alias: entry && normalName(entry.name) !== normalName(row.name) ? entry.name : null,
      active: activeIds.has(row.id),
      equipment: row.equipment,
      primary: row.primary,
      secondary: row.secondary,
      own: !row.libraryId && !entry && !programNames.has(normalName(row.name)),
    }
  })
  for (const entry of library) {
    if (merged.has(entry.id)) continue
    const primary = muscleKeys(entry.primary)
    items.push({
      key: entry.id,
      exerciseId: null,
      libraryId: entry.id,
      name: entry.name,
      alias: null,
      active: false,
      equipment: entry.equipment,
      primary,
      secondary: muscleKeys(entry.secondary).filter((key) => !primary.includes(key)),
      own: false,
    })
  }
  return items.sort(byName)
}

/** Zonat e filtrit "Muskujt" te biblioteka, mbi grupet e ekranit (muscles.ts). */
export const LIBRARY_AREAS = [
  { id: 'chest', groups: ['gjoksi'] },
  { id: 'back', groups: ['shpina', 'mesi'] },
  { id: 'shoulders', groups: ['shpatullat', 'trapezi'] },
  { id: 'legs', groups: ['kuadricepsi', 'kofshet-e-pasme', 'vithet', 'aduktoret', 'pulpat'] },
  { id: 'arms', groups: ['bicepsi', 'tricepsi', 'parakrahet'] },
  { id: 'abs', groups: ['barku'] },
] as const

export type LibraryArea = (typeof LIBRARY_AREAS)[number]['id']

/** Filtri "Pajisja": shufra përfshin shufrën EZ. */
export const EQUIPMENT_FILTERS = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'band', 'kettlebell', 'other'] as const
export type EquipmentFilter = (typeof EQUIPMENT_FILTERS)[number]

const EQUIPMENT_OF: Record<EquipmentFilter, Equipment[]> = {
  barbell: ['barbell', 'ez_bar'],
  dumbbell: ['dumbbell'],
  cable: ['cable'],
  machine: ['machine'],
  bodyweight: ['bodyweight'],
  band: ['band'],
  kettlebell: ['kettlebell'],
  other: ['other'],
}

export interface CatalogFilter {
  query?: string
  area?: LibraryArea | null
  equipment?: EquipmentFilter | null
}

/** Shkronjat e vogla pa shenja (ë, ç, vizat, kllapat): "Bent-Over" = "bent over". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Shkurtimet e palestrës (V216); fjala e shkurtër nuk kërkohet vetë ("rdl" nuk është "hurdle"). */
const SHORTCUTS: Record<string, string[]> = {
  rdl: ['romanian deadlift'],
  // Dy emrat e saktë dalin si "emri i saktë", pra në krye.
  ohp: ['barbell shoulder press', 'standing military press', 'overhead press', 'shoulder press', 'military press'],
  bb: ['barbell'],
  db: ['dumbbell'],
}

/** Trajtat e tjera të emrave të zonave, përveç emrit te filtri ("Këmbët"): kërkimi i gjen edhe me to. */
const AREA_FORMS: Record<LibraryArea, string> = {
  chest: 'gjoks gjoksi',
  back: 'shpine shpina',
  shoulders: 'shpatulla',
  legs: 'kembe kemba',
  arms: 'krahe krahu',
  abs: 'bark core',
}

/** Zonat e muskujve kryesorë, me emrat e tyre në të dyja gjuhët. */
const areaWords = (groups: string[]) =>
  LIBRARY_AREAS.filter((area) => groups.some((group) => (area.groups as readonly string[]).includes(group))).flatMap((area) => [
    fold(programmeSq[`programme.area.${area.id}`]),
    fold(programmeEn[`programme.area.${area.id}`]),
    AREA_FORMS[area.id],
  ])

const indexed = new WeakMap<CatalogItem, { names: string[]; muscles: string; text: string }>()

/** Emrat dhe muskujt kryesorë (shqip dhe anglisht) të ushtrimit, të palosur një herë për kërkimin. */
function searchable(item: CatalogItem) {
  let entry = indexed.get(item)
  if (!entry) {
    const names = [item.name, item.alias].filter((name): name is string => name !== null).map(fold)
    const groups = groupsOf(item.primary)
    const muscles = groups.flatMap((group) => [domainSq[`muscle.${group}` as 'muscle.gjoksi'], domainEn[`muscle.${group}` as 'muscle.gjoksi']]).map((muscle) => fold(String(muscle)))
    entry = { names, muscles: ` ${muscles.join(' ')}`, text: [...names, ...muscles, ...areaWords(groups)].join(' | ') }
    indexed.set(item, entry)
  }
  return entry
}

/**
 * Ushtrimet sipas kërkimit, zonës (muskujt kryesorë) dhe pajisjes. Me kërkim (çdo fjalë te emri, emri i bibliotekës ose
 * muskuli, në çdo radhë) renditja është: emri i saktë, ato të programit aktiv dhe të tuat, ato që nisin me kërkimin, ato
 * që i kanë fjalët njëra pas tjetrës, të tjerat; me disa fjalë, në fund ato që plotësohen vetëm nga emri i zonës. Brenda secilës, radha e listës. Pa kërkim, radha e listës.
 */
export function filterCatalog(items: CatalogItem[], { query = '', area = null, equipment = null }: CatalogFilter): CatalogItem[] {
  const words = fold(query).split(' ').filter(Boolean)
  // "db press" → ["dumbbell press"]; "ohp" jep disa variante.
  const variants = words.reduce<string[]>((all, word) => all.flatMap((head) => (SHORTCUTS[word] ?? [word]).map((next) => (head ? `${head} ${next}` : next))), [''])
  const terms = variants.map((variant) => variant.split(' ').filter(Boolean))
  const areaKeys = area ? new Set(keysOf([...(LIBRARY_AREAS.find((entry) => entry.id === area)?.groups ?? [])])) : null
  const kinds = equipment ? EQUIPMENT_OF[equipment] : null
  const found: { item: CatalogItem; rank: number }[] = []
  for (const item of items) {
    if (kinds && !kinds.includes(item.equipment)) continue
    if (areaKeys && !item.primary.some((key) => areaKeys.has(key))) continue
    if (!words.length) {
      found.push({ item, rank: 0 })
      continue
    }
    const { names, muscles, text } = searchable(item)
    // Në një kërkim me disa fjalë shumësi anglisht gjen edhe njëjësin ("leg raises" = "Leg Raise"), jo "press".
    const singular = (word: string) => (words.length > 1 && word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word)
    if (!terms.some((term) => term.every((word) => text.includes(singular(word))))) continue
    // Me disa fjalë, ato që plotësohen vetëm nga zona ("leg" te "Legs") vijnë pas atyre me fjalët te emri ose muskuli.
    // Te muskuli vlen fillimi i fjalës: "arm" nuk është te "forearms". Një fjalë e vetme kërkon zonën: renditja e zakonshme.
    const direct = (word: string) => names.some((name) => name.includes(word)) || muscles.includes(` ${word}`)
    if (words.length > 1 && !terms.some((term) => term.every((word) => direct(singular(word))))) {
      found.push({ item, rank: item.active || item.own ? 4 : 5 })
      continue
    }
    const exact = variants.some((variant) => names.includes(variant))
    const starts = () => variants.some((variant) => names.some((name) => name.startsWith(variant)))
    // Disa fjalë njëra pas tjetrës te emri ("Hanging Leg Raise") para atyre të shpërndara ("One-Leg Calf Raise").
    const phrase = () => words.length > 1 && terms.some((term) => names.some((name) => name.includes(term.map(singular).join(' '))))
    found.push({ item, rank: exact ? 0 : item.active || item.own ? 1 : starts() ? 2 : phrase() ? 2.5 : 3 })
  }
  return found.sort((a, b) => a.rank - b.rank).map((entry) => entry.item)
}

/** Emrat që një ushtrim i ri nuk mund t'i marrë: çdo emër i bibliotekës dhe i telefonit. */
export function takenNames(library: Pick<LibraryExercise, 'name'>[], rows: Pick<CatalogRow, 'name'>[]): Set<string> {
  return new Set([...library, ...rows].map((entry) => normalName(entry.name)))
}

export function nameStatus(name: string, taken: Set<string>): 'empty' | 'taken' | 'new' {
  const normal = normalName(name)
  if (!normal) return 'empty'
  return taken.has(normal) ? 'taken' : 'new'
}

/** Grupet e ekranit (MUSCLE_GROUPS) që prekin çelësat, me radhën e grupeve. */
export function groupsOf(keys: string[]): string[] {
  return MUSCLE_GROUPS.filter((group) => group.keys.some((key) => keys.includes(key))).map((group) => group.id)
}

/** Çelësat e grupeve të zgjedhura, me radhën e grupeve dhe pa përsëritje. */
export function keysOf(groupIds: string[]): string[] {
  return [...new Set(MUSCLE_GROUPS.filter((group) => groupIds.includes(group.id)).flatMap((group) => group.keys))]
}

/** Grupet e free-exercise-db që çelësat i mbulojnë plotësisht (p.sh. për pushimin 60 s te barku). */
export function libraryGroupsOf(keys: string[]): string[] {
  return Object.entries(GROUP_KEYS)
    .filter(([, groupKeys]) => groupKeys.every((key) => keys.includes(key)))
    .map(([group]) => group)
}

/**
 * Sa i jep një set volumit javor të çdo grupi (SPEC §11): kryesori 1, ndihmësi 0,5, një herë për
 * grup; një grup që është edhe kryesor mbetet 1.
 */
export function volumeShare(primary: string[], secondary: string[]): { group: string; sets: number }[] {
  const helpers = secondary.filter((group) => !primary.includes(group))
  return [...primary.map((group) => ({ group, sets: 1 })), ...helpers.map((group) => ({ group, sets: 0.5 }))]
}
