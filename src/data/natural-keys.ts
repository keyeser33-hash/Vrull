import { naturalId } from './natural-id'
import type { TableName } from './tables'

// Rreshtat me çelës unik te serveri (SPEC V119 (2), (3)). Një rresht i ri merr id nga çelësi (`naturalRowId`), që dy telefona
// që e krijojnë pa internet të shkruajnë të njëjtin rresht. Një rresht më i vjetër me id të rastit që serveri e refuzon me
// 23505 bashkohet me rreshtin e serverit me të njëjtin çelës (sync.ts), dhe rreshtat që e tregonin (FOREIGN_KEYS) kalojnë te ai.
// `natural-keys.test.ts` i krahason të dyja hartat me migrimet.

export type NaturalTable =
  | 'body_measurements'
  | 'supplement_logs'
  | 'exercises'
  | 'program_state'
  | 'slot_prescriptions'
  | 'habit_logs'

interface NaturalKey {
  /** Kolonat e indeksit unik, në radhën e tij. */
  columns: readonly string[]
  /** Kolonat që mund të jenë null brenda çelësit (coalesce te indeksi); çdo tjetër pa vlerë: rreshti s'ka çelës. */
  nullable?: readonly string[]
  /** Kushti i indeksit të pjesshëm përtej `deleted_at is null` (p.sh. `kind = 'fact'`); hyn te kërkimi. */
  when?: Readonly<Record<string, string>>
}

export const NATURAL_KEYS: Record<NaturalTable, NaturalKey> = {
  // Matjet: një për datë.
  body_measurements: { columns: ['user_id', 'date'] },
  // Suplementi i marrë: një për suplement, datë dhe vakt.
  supplement_logs: { columns: ['supplement_id', 'date', 'timing'] },
  // Ushtrimi i bibliotekës: një për library_id; ushtrimet e përdoruesit (pa library_id) nuk kanë çelës.
  exercises: { columns: ['user_id', 'library_id'] },
  // Treguesi i programit: një për program.
  program_state: { columns: ['program_id'] },
  // Receta e slotit: një për fushëveprim (sloti, blloku ose i gjithë programi, java ose çdo javë).
  slot_prescriptions: { columns: ['slot_id', 'block_id', 'week'], nullable: ['block_id', 'week'] },
  // Shenja e zakonit (V122): një për zakon dhe ditë.
  habit_logs: { columns: ['habit_id', 'date'] },
}

/** Rreshtat që tregojnë një rresht të këtyre tabelave (çelësat e huaj të migrimeve). */
export const FOREIGN_KEYS: Record<NaturalTable, readonly { table: TableName; column: string }[]> = {
  body_measurements: [],
  supplement_logs: [],
  exercises: [
    { table: 'program_slots', column: 'exercise_id' },
    { table: 'slot_prescriptions', column: 'exercise_id' },
    { table: 'set_logs', column: 'exercise_id' },
    { table: 'one_rm_overrides', column: 'exercise_id' },
    { table: 'form_videos', column: 'exercise_id' },
    { table: 'week_weights', column: 'exercise_id' },
  ],
  program_state: [],
  slot_prescriptions: [],
  habit_logs: [],
}

export const isNaturalTable = (table: TableName): table is NaturalTable => table in NATURAL_KEYS

/** Vlerat e çelësit të rreshtit (null për një kolonë të lejuar bosh), ose null kur tabela ose rreshti s'ka çelës. */
export function naturalKey(table: TableName, row: Record<string, unknown>): Record<string, unknown> | null {
  if (!isNaturalTable(table)) return null
  const { columns, nullable = [] } = NATURAL_KEYS[table]
  const key: Record<string, unknown> = {}
  for (const column of columns) {
    const value = row[column] ?? null
    if (value === null && !nullable.includes(column)) return null
    key[column] = value
  }
  return key
}

/** Id nga çelësi për një rresht të ri; null kur rreshti s'ka çelës (merr id të rastit). `row` ka edhe `user_id`. */
export async function naturalRowId(table: TableName, row: Record<string, unknown>): Promise<string | null> {
  const key = naturalKey(table, row)
  if (!key) return null
  return naturalId([table, ...Object.values(key).map((value) => (value === null ? '' : String(value)))])
}

/** I njëjti çelës (rreshta të gjallë; null me null, si coalesce te indeksi). */
export function sameNaturalKey(table: TableName, a: Record<string, unknown>, b: Record<string, unknown>) {
  const first = naturalKey(table, a)
  const second = naturalKey(table, b)
  return first !== null && second !== null && Object.keys(first).every((column) => String(first[column]) === String(second[column]))
}

/**
 * Tabelat e tjera me indeks unik te serveri (rishikimi i Valës 4). Rreshtat e tyre të rinj marrin id të rastit, por një rresht
 * që serveri e refuzon me 23505 (dy telefona pa internet: arritja e njëjtë, gjendja e mëngjesit, cilësimet; ose rikthimi nga
 * një llogari tjetër) bashkohet me rreshtin e serverit si te tabelat natyrore, në vend që të mbetet i refuzuar përgjithmonë.
 * `learn_events` ka dy indekse, sipas `kind`.
 * `cycle_logs` (V124) është këtu, jo te `NATURAL_KEYS`: një id nga `user_id` dhe data do të ishte orakull, sepse miqtë i
 * njohin `user_id`-të (`friend_cards`) dhe një `insert` me id-në e llogaritur do të merrte 23505 për çdo datë fillimi.
 */
export type UniqueTable =
  | NaturalTable
  | 'cycle_logs'
  | 'user_settings'
  | 'nutrition_targets'
  | 'week_weights'
  | 'daily_states'
  | 'daily_choices'
  | 'achievements'
  | 'learn_events'
  | 'foods'

export const UNIQUE_KEYS: Record<UniqueTable, readonly NaturalKey[]> = {
  body_measurements: [NATURAL_KEYS.body_measurements],
  supplement_logs: [NATURAL_KEYS.supplement_logs],
  exercises: [NATURAL_KEYS.exercises],
  program_state: [NATURAL_KEYS.program_state],
  slot_prescriptions: [NATURAL_KEYS.slot_prescriptions],
  habit_logs: [NATURAL_KEYS.habit_logs],
  // Cikli: një i gjallë për datë fillimi; ndryshimi i datës ndryshon rreshtin në vend (id e rastit).
  cycle_logs: [{ columns: ['user_id', 'start_date'] }],
  user_settings: [{ columns: ['user_id'] }],
  nutrition_targets: [{ columns: ['user_id', 'date'] }],
  // block_id pa vlerë: indeksi s'ka coalesce, ndaj rreshti s'zë çelësin.
  week_weights: [{ columns: ['slot_id', 'run', 'block_id', 'week'] }],
  daily_states: [{ columns: ['user_id', 'date'] }],
  daily_choices: [{ columns: ['user_id', 'date'] }],
  achievements: [{ columns: ['user_id', 'key'] }],
  learn_events: [
    { columns: ['user_id', 'date', 'place'], when: { kind: 'fact' } },
    { columns: ['user_id', 'date'], when: { kind: 'quiz' } },
  ],
  // Ushqimet e importuara nga një burim (pa source_id: të përdoruesit, pa çelës).
  foods: [{ columns: ['user_id', 'source', 'source_id'] }],
}

/** Rreshtat që tregojnë një rresht të tabelave me indeks unik. */
export const UNIQUE_FOREIGN_KEYS: Record<UniqueTable, readonly { table: TableName; column: string }[]> = {
  ...FOREIGN_KEYS,
  cycle_logs: [],
  user_settings: [],
  nutrition_targets: [],
  week_weights: [],
  daily_states: [],
  daily_choices: [],
  achievements: [],
  learn_events: [],
  foods: [
    { table: 'recipe_items', column: 'food_id' },
    { table: 'diary_entries', column: 'food_id' },
  ],
}

export const isUniqueTable = (table: TableName): table is UniqueTable => table in UNIQUE_KEYS

/**
 * Çelësi unik i rreshtit për kërkimin te serveri (kolonat e indeksit dhe kushti i tij), ose null kur tabela ose rreshti
 * s'ka çelës (rreshti i fshirë nuk e zë).
 */
export function uniqueKey(table: TableName, row: Record<string, unknown>): Record<string, unknown> | null {
  if (!isUniqueTable(table) || (row.deleted_at ?? null) !== null) return null
  for (const { columns, nullable = [], when = {} } of UNIQUE_KEYS[table]) {
    if (!Object.entries(when).every(([column, value]) => row[column] === value)) continue
    const key: Record<string, unknown> = { ...when }
    let complete = true
    for (const column of columns) {
      const value = row[column] ?? null
      if (value === null && !nullable.includes(column)) complete = false
      key[column] = value
    }
    return complete ? key : null
  }
  return null
}

/** I njëjti çelës unik (rreshta të gjallë; null me null, si coalesce te indeksi). */
export function sameUniqueKey(table: TableName, a: Record<string, unknown>, b: Record<string, unknown>) {
  const first = uniqueKey(table, a)
  const second = uniqueKey(table, b)
  if (first === null || second === null) return false
  const columns = Object.keys(first)
  return columns.length === Object.keys(second).length && columns.every((column) => column in second && String(first[column]) === String(second[column]))
}
