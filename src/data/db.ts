import Dexie, { type Table } from 'dexie'
import { installTableCache } from './table-cache'
import { INDEXES, type LocalRow, TABLES, type TableName } from './tables'

// Gjendja e sinkronizimit dhe të dhëna të vogla të app-it (kursorët, përdoruesi aktiv).
export interface MetaEntry {
  key: string
  value: unknown
}

/** Skedari i një fotoje progresi, vetëm në telefon; `uploaded` 1 kur është në bucket. */
export interface PhotoFile {
  id: string
  data: ArrayBuffer
  type: string
  uploaded: 0 | 1
  storagePath: string
}

/**
 * Skedari i një videoje forme, vetëm në telefon (V2-E1-13). `uploaded` 1 kur është (ose mund të jetë)
 * në bucket; `removed` 1 për një video të fshirë që pret heqjen nga bucket-i (pa `data`).
 */
export interface VideoFile {
  id: string
  data: ArrayBuffer | null
  type: string
  uploaded: 0 | 1
  removed: 0 | 1
  storagePath: string
}

/**
 * Lista e Vrullit në telefon (V2-E3-27): një rresht `head` (versioni, numri, kokët e dekodimit) dhe copat `rest:0`, `rest:1`…
 * me rreshtat e ngjeshur të pjesës që nuk hyn në nisje. Vetëm në telefon; nuk sinkronizohet kurrë me Supabase.
 */
export interface CatalogRecord {
  id: string
  version?: number
  count?: number
  header?: Record<string, unknown>
  rows?: unknown[][]
}

/**
 * Temperatura maksimale e një dite ushqimi (V127): vetëm në telefon, nuk sinkronizohet. Ruhet sipas datës që ditët e kaluara
 * të mbajnë objektivin e ujit që kishin; mbahen vetëm 30 ditët e fundit.
 */
export interface WeatherDay {
  date: string
  maxC: number
  lat: number
  lon: number
  /** Kur u lexua (ISO). */
  readAt: string
}

/**
 * Të dhënat e Health Connect për një ditë ushqimi (V126): vetëm në telefon, nuk sinkronizohen dhe nuk hyjnë te eksporti.
 * Fushat mungojnë kur leja ose të dhëna s'ka.
 */
export interface HealthDay {
  date: string
  steps?: number
  sleepMinutes?: number
  restingHeartRate?: number
  /** Kur u lexua (ISO), që leximi të mos përsëritet pa nevojë. */
  readAt: string
  /** Lejet e leximit me të cilat u lexua rreshti (`steps,sleep,restingHeartRate`, ato të dhëna); kur ndryshojnë, dita rilexohet. */
  grants?: string
}

/** Përmbledhja e zemrës së një seance, nga mostrat e orës (V131); mostrat vetë nuk ruhen këtu. Vetëm në telefon. */
export interface SessionHr {
  sessionId: string
  avg: number
  max: number
  count: number
  /** Mostra e parë dhe e fundit (ms, epokë). */
  from: number
  to: number
}

/**
 * Një rresht i Listës së Vrullit që Admini publikoi pas skedarëve (V134): ushqimi i dekoduar me versionin e listës ku
 * u publikua; `deleted` = Admini e hoqi nga lista. Vetëm në telefon, jashtë sinkronizimit dhe eksportit.
 */
export interface CatalogUpdate {
  id: string
  listVersion: number
  deleted: boolean
  /** `CatalogFood` i dekoduar (src/catalog/updates.ts); `unknown` këtu, që baza të mos varet nga katalogu. */
  food: Record<string, unknown>
}

/** Fotoja e një pjate të publikuar (V136), e shkarkuar nga kova `food-photos` për t'u parë pa internet. */
export interface CatalogPhoto {
  path: string
  foodId: string
  blob: Blob
}

/** Një këngë e "Muzikës sime" (V137): skedari mbetet në telefon; këtu vetëm lidhja dhe etiketat. */
export interface MusicTrack {
  /** Lidhja `content://` me leje të qëndrueshme. */
  uri: string
  title: string
  artist: string | null
  durationMs: number | null
  /** Radha në listë (0, 1, 2…). */
  order: number
  addedAt: string
  /** true kur skedari nuk gjendet më (u fshi ose u zhvendos). */
  missing: boolean
}

export type LocalDatabase = Dexie & { [T in TableName]: Table<LocalRow, string> } & {
  _meta: Table<MetaEntry, string>
  _health_days: Table<HealthDay, string>
  _weather_days: Table<WeatherDay, string>
  _session_hr: Table<SessionHr, string>
  _catalog_updates: Table<CatalogUpdate, string>
  _catalog_photos: Table<CatalogPhoto, string>
  _music_tracks: Table<MusicTrack, string>
  _catalog: Table<CatalogRecord, string>
  _photo_files: Table<PhotoFile, string>
  _video_files: Table<VideoFile, string>
}

// Tabelat e sinkronizuara që erdhën pas versionit 1, me versionin ku hynë.
const ADDED_LATER: Partial<Record<TableName, number>> = { week_weights: 3, form_videos: 4, ai_usage: 5, water_logs: 6, weekly_checks: 7, ai_limits: 8, achievements: 9, daily_states: 10, daily_choices: 10, mentor_notes: 11, learn_events: 12, food_products: 14, cardio_logs: 15, habits: 16, habit_logs: 16, cycle_logs: 16 }

const tableSchema = (table: TableName) => ['id', '_dirty', ...INDEXES[table]].join(', ')

export function createDatabase(name = 'training-hub'): LocalDatabase {
  const db = new Dexie(name) as LocalDatabase
  const schema: Record<string, string> = { _meta: 'key' }
  for (const table of TABLES.filter((candidate) => !ADDED_LATER[candidate])) schema[table] = tableSchema(table)
  db.version(1).stores(schema)
  // Versioni 2: skedarët e fotove të progresit, vetëm në telefon (rreshtat sinkronizohen te progress_photos).
  db.version(2).stores({ _photo_files: 'id, uploaded' })
  // Versioni 3: peshat e javës (V23).
  db.version(3).stores({ week_weights: tableSchema('week_weights') })
  // Versioni 4: videot e formës (V2-E1-13): rreshtat sinkronizohen, skedarët mbeten në telefon.
  db.version(4).stores({ form_videos: tableSchema('form_videos'), _video_files: 'id, uploaded, removed' })
  // Versioni 5: kostoja e AI-së (V2-E1-11), vetëm për lexim: rreshtat vijnë nga serveri.
  db.version(5).stores({ ai_usage: tableSchema('ai_usage') })
  // Versioni 6: uji (V36).
  db.version(6).stores({ water_logs: tableSchema('water_logs') })
  // Versioni 7: kontrolli javor (V33).
  db.version(7).stores({ weekly_checks: tableSchema('weekly_checks') })
  // Versioni 8: kufiri i AI-së për person (V42), vetëm për lexim.
  db.version(8).stores({ ai_limits: tableSchema('ai_limits') })
  // Versioni 9: arritjet (V43).
  db.version(9).stores({ achievements: tableSchema('achievements') })
  // Versioni 10: gjendja e ditës dhe vendimi i sugjerimit (V50).
  db.version(10).stores({ daily_states: tableSchema('daily_states'), daily_choices: tableSchema('daily_choices') })
  // Versioni 11: shënimet e mentorit (Paneli në Claude), vetëm për lexim: rreshtat vijnë nga serveri.
  db.version(11).stores({ mentor_notes: tableSchema('mentor_notes') })
  // Versioni 12: Mëso (V56): faktet e para dhe kuizet e së dielës.
  db.version(12).stores({ learn_events: tableSchema('learn_events') })
  // Versioni 13: Lista e Vrullit në telefon (V2-E3-27), vetëm në telefon.
  db.version(13).stores({ _catalog: 'id' })
  // Versioni 14: produktet e grupit (V59, V2-E3-27): barkodi, emri dhe makrot e produkteve të skanuara, të përbashkëta për grupin.
  db.version(14).stores({ food_products: tableSchema('food_products') })
  // Versioni 15: kardio (V112).
  db.version(15).stores({ cardio_logs: tableSchema('cardio_logs') })
  // Versioni 16: zakonet (V122) dhe cikli (V124).
  db.version(16).stores({ habits: tableSchema('habits'), habit_logs: tableSchema('habit_logs'), cycle_logs: tableSchema('cycle_logs') })
  // Versioni 17: ditët e Health Connect (V126), vetëm në telefon.
  db.version(17).stores({ _health_days: 'date' })
  // Versioni 18: temperatura e ditës për ujin sipas motit (V127), vetëm në telefon.
  db.version(18).stores({ _weather_days: 'date' })
  // Versioni 19: përmbledhja e zemrës së seancës nga ora (V131), vetëm në telefon.
  db.version(19).stores({ _session_hr: 'sessionId' })
  // Versioni 20: përditësimet e Listës nga Admini dhe fotot e pjatave (V134, V136), "Muzika ime" (V137); vetëm në telefon.
  db.version(20).stores({ _catalog_updates: 'id', _catalog_photos: 'path, foodId', _music_tracks: 'uri, order' })
  installTableCache(db)
  return db
}
