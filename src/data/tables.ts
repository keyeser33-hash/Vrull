// Tabelat e sinkronizuara (SPEC §15), në radhën e lidhjeve: prindi para fëmijës. Sinkronizimi i
// dërgon me këtë radhë, që një rresht të mos arrijë në Supabase para rreshtit ku tregon.
export const TABLES = [
  'exercises',
  'programs',
  'program_blocks',
  'program_days',
  'program_slots',
  'slot_prescriptions',
  'program_state',
  'workout_sessions',
  'set_logs',
  'one_rm_overrides',
  'body_measurements',
  'progress_photos',
  'foods',
  'recipes',
  'recipe_items',
  'meal_templates',
  'diary_entries',
  'nutrition_targets',
  'supplements',
  'supplement_logs',
  'user_settings',
  'week_weights',
  'form_videos',
  // Kostoja e AI-së (V2-E1-11): e shkruan vetëm funksioni program-import; telefoni vetëm e merr.
  'ai_usage',
  // Uji (V36, V2-E2-07).
  'water_logs',
  // Kontrolli javor (V33, V2-E2-04).
  'weekly_checks',
  // Kufiri i AI-së për person (V42, V2-E2-17): e shkruan vetëm funksioni ai-admin; telefoni vetëm e merr.
  'ai_limits',
  // Arritjet (V43, V2-E2-21): një rresht për arritje të fituar, me id nga çelësi (`achievementId`).
  'achievements',
  // Gjendja e ditës (V50, V2-E3-03): check-in-i i mëngjesit dhe vendimi i sugjerimit, një rresht për ditë ushqimi.
  'daily_states',
  // Vendimi i sugjerimit të gatishmërisë (V50): "lighter", "tomorrow" ose "normal", me stërvitjen dhe llojet e ditëve.
  'daily_choices',
  // Shënimet e mentorit (Paneli në Claude, P8): i shkruan vetëm mentori në Claude; telefoni vetëm i merr.
  'mentor_notes',
  // Mëso (V56, §0.3e): faktet e para (dita, vendi, fakti) dhe kuizet e së dielës, me id nga çelësi natyror.
  'learn_events',
  // Kardio (V112, §0.3k): ecja, vrapimi, biçikleta…, me datën e ditës së ushqimit.
  'cardio_logs',
  // Zakonet (V122, §0.3m): zakoni dhe shenja e ditës, me id natyrore për `habit_id`, `date`.
  'habits',
  'habit_logs',
  // Cikli (V124, §0.3m): privat, me id natyrore për `user_id`, `start_date`; kurrë te miqtë, raporti, AI-ja ose mentori.
  'cycle_logs',
  // Produktet e grupit (V59, §0.3h, V2-E3-27): barkodi, emri dhe makrot e produkteve që skanon dikush; të përbashkëta për të gjithë
  // përdoruesit e kyçur (pa pronar te leximi, `added_by` nuk lexohet). Shtohet vetëm; sinkronizimi e dërgon me `insert` dhe e merr
  // me kolona të emërtuara (`remote-supabase.ts`). Nuk hyn te eksporti i të dhënave të përdoruesit.
  'food_products',
] as const

export type TableName = (typeof TABLES)[number]

/** Tabelat e përbashkëta të grupit: nuk janë të dhëna të përdoruesit (pa user_id te serveri), nuk hyjnë te eksporti. */
export const SHARED_TABLES = ['food_products'] as const satisfies readonly TableName[]
export type SharedTableName = (typeof SHARED_TABLES)[number]
export type UserTableName = Exclude<TableName, SharedTableName>
export const USER_TABLES: readonly UserTableName[] = TABLES.filter((table): table is UserTableName => !(SHARED_TABLES as readonly TableName[]).includes(table))

// Gjendja lokale e një rreshti: 0 i sinkronizuar, 1 pret dërgimin, 2 i refuzuar nga serveri
// (provohet përsëri një nga një, që të mos bllokojë rreshtat e tjerë).
export const CLEAN = 0
export const PENDING = 1
export const REJECTED = 2
export type DirtyState = typeof CLEAN | typeof PENDING | typeof REJECTED

// Kolonat e përbashkëta të çdo tabele (migrimi schema_v1).
export interface SyncColumns {
  id: string
  user_id: string
  created_at: string
  updated_at: string
  deleted_at: string | null
  server_updated_at?: string | null
}

// Fushat që jetojnë vetëm në telefon dhe nuk dërgohen kurrë.
export interface LocalColumns {
  _dirty: DirtyState
  _error?: string
  /** Fushat që ndryshoi telefoni sa kohë rreshti pret dërgimin (V119; `reminders.plan_base` për çelësat jsonb), `field-merge.ts`. */
  _changed?: string[]
  /** Vlera e secilës fushë të `_changed` para ndryshimit të parë (e fundit e njohur e serverit). */
  _base?: Record<string, unknown>
  /** Kur u ndryshua për herë të fundit secila fushë e `_changed` (V249a). */
  _at?: Record<string, string>
}

export type Row = SyncColumns & Record<string, unknown>
export type LocalRow = Row & LocalColumns

// Indekset e Dexie përveç çelësit kryesor dhe _dirty. Të shtohen këtu sipas nevojës së ekraneve;
// çdo ndryshim kërkon një version të ri te db.ts.
export const INDEXES: Record<TableName, string[]> = {
  exercises: ['library_id'],
  programs: [],
  program_blocks: ['program_id'],
  program_days: ['program_id'],
  program_slots: ['program_id', 'day_id'],
  slot_prescriptions: ['program_id', 'slot_id'],
  program_state: ['program_id'],
  workout_sessions: ['date', 'program_id'],
  set_logs: ['session_id', 'exercise_id'],
  one_rm_overrides: ['exercise_id'],
  body_measurements: ['date'],
  progress_photos: ['date'],
  foods: ['[source+source_id]'],
  recipes: [],
  recipe_items: ['recipe_id'],
  meal_templates: [],
  diary_entries: ['date'],
  nutrition_targets: ['date'],
  supplements: [],
  supplement_logs: ['date', 'supplement_id'],
  water_logs: ['date'],
  weekly_checks: ['week_start'],
  user_settings: [],
  week_weights: ['program_id'],
  form_videos: ['exercise_id', 'session_id'],
  ai_usage: ['month'],
  ai_limits: [],
  achievements: [],
  daily_states: ['date'],
  daily_choices: ['date'],
  mentor_notes: ['kind', 'session_id'],
  learn_events: ['kind'],
  cardio_logs: ['date'],
  habits: [],
  habit_logs: ['date', 'habit_id'],
  cycle_logs: ['start_date'],
  food_products: ['barcode'],
}
