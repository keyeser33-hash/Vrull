import { APP_NAME } from '@/lib/app-name'
import type { ExportFile } from './export'
import type { LocalDatabase } from './db'
import { nextTimestamp, sameValue, trackChanges, trackRestore } from './field-merge'
import { naturalId } from './natural-id'
import { isNaturalTable, isUniqueTable, naturalRowId, sameUniqueKey } from './natural-keys'
import { withFileHistory, withPhoneHistory } from './restore-settings'
import { PENDING, type LocalRow, type Row, TABLES, USER_TABLES, type UserTableName } from './tables'

// Rikthimi nga një eksport (V114, SPEC §0.3l): vetëm bashkon, nuk fshin. Rreshti që mungon shtohet; rreshti që ekziston
// mbetet ai me `updated_at` më të ri. Një eksport i një llogarie tjetër merr id të reja (`naturalId`), që rreshtat të mos
// përplasen me ato të serverit; një rresht me çelës unik (cilësimet, matja e datës, arritja…) që telefoni e ka tashmë merr
// id-në e rreshtit të telefonit dhe bashkohet me të, dhe një rresht i tabelave natyrore merr id-në natyrore të llogarisë së re.
// Id-të brenda jsonb (`food:<id>` te vaktet e Planit tim, `program_days:<id>` te çelësat) dhe te teksti i stërvitjes së vendimit të ditës rimapohen; fotot e progresit dhe videot e formës të një llogarie
// tjetër nuk rikthehen, se skedarët e tyre janë te dosja e asaj llogarie. Rreshtat e rikthyer presin dërgimin si çdo shkrim lokal.

/** Kufiri i skedarit (V114): mbi këtë madhësi skedari nuk lexohet fare. */
export const RESTORE_MAX_BYTES = 50 * 1024 * 1024

/** Tabelat që nuk rikthehen: i shkruan vetëm serveri ose mentori (kosto e AI-së, kufiri, shënimet), ose janë të grupit. */
export const RESTORE_EXCLUDED = ['food_products', 'ai_usage', 'ai_limits', 'mentor_notes'] as const

/** Rreshtat me skedar te Storage (dosja e llogarisë, kontrolli `*_path_owner`): rikthehen vetëm te e njëjta llogari. */
const OWN_FILES_ONLY: readonly string[] = ['progress_photos', 'form_videos']

const RESTORED_TABLES = TABLES.filter(
  (table): table is UserTableName => (USER_TABLES as readonly string[]).includes(table) && !(RESTORE_EXCLUDED as readonly string[]).includes(table),
)

export type RestoreProblem = 'not_json' | 'other_app' | 'too_new' | 'empty' | 'too_big'

export type ParsedExport = { ok: true; file: ExportFile } | { ok: false; problem: RestoreProblem }

export interface RestorePreview {
  exportedAt: string
  version: string
  workouts: number
  sets: number
  foodDays: number
  measurements: number
}

export interface RestoreResult {
  added: number
  updated: number
  skipped: number
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Krahason dy versione "x.y.z": numrat sipas radhës; pjesa pas vizës ("-beta") nuk numërohet. */
function compareVersions(a: string, b: string): number {
  const parts = (version: string) => version.split('-')[0].split('.').map((part) => Number.parseInt(part, 10) || 0)
  const left = parts(a)
  const right = parts(b)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/** Lexon tekstin e skedarit: skedari i vlefshëm ose problemi, pa shkruar asgjë. */
export function parseExport(text: string, appVersion: string = __APP_VERSION__): ParsedExport {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, problem: 'not_json' }
  }
  if (!isRecord(data)) return { ok: false, problem: 'not_json' }
  if (data.app !== APP_NAME) return { ok: false, problem: 'other_app' }
  if (typeof data.version !== 'string' || typeof data.exported_at !== 'string' || !isRecord(data.tables)) return { ok: false, problem: 'not_json' }
  if (!Object.values(data.tables).every(Array.isArray)) return { ok: false, problem: 'not_json' }
  if (compareVersions(data.version, appVersion) > 0) return { ok: false, problem: 'too_new' }
  const tables = data.tables as Record<string, unknown[]>
  if (!RESTORED_TABLES.some((table) => (tables[table] ?? []).length > 0)) return { ok: false, problem: 'empty' }
  return { ok: true, file: data as unknown as ExportFile }
}

export function restorePreview(file: ExportFile): RestorePreview {
  const rows = (table: UserTableName) => (file.tables[table] ?? []).filter(isRecord)
  const days = new Set(rows('diary_entries').map((row) => row.date))
  return {
    exportedAt: file.exported_at,
    version: file.version,
    workouts: rows('workout_sessions').filter((row) => row.status === 'completed').length,
    sets: rows('set_logs').length,
    foodDays: days.size,
    measurements: rows('body_measurements').length,
  }
}

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi

const later = (a: unknown, b: unknown) => Date.parse(String(a)) > Date.parse(String(b))

/** Rreshti i cilësimeve i telefonit me historikët e skedarit që i mungojnë (V249b, V262f); null kur s'mungon asnjë. */
function withHistory(current: LocalRow, file: Row, now: string, options: { exportedAt: string; sameAccount: boolean }): LocalRow | null {
  const reminders = current.deleted_at === null ? withFileHistory(current, file, options) : null
  if (!reminders) return null
  const next: LocalRow = { ...current, reminders, updated_at: nextTimestamp(now, current.updated_at), _dirty: PENDING }
  delete next._error
  return trackChanges('user_settings', current, next)
}

/**
 * Rreshti i skedarit që fiton mbi atë të telefonit. Te cilësimet historikët që i ka vetëm telefoni nuk humbin (V262f);
 * atëherë rreshti merr datë të re dhe shënon ndryshimet, që versioni i njëjtë i serverit të mos ia heqë.
 */
function fileWins(table: UserTableName, current: LocalRow, row: Row, now: string, sameAccount: boolean): LocalRow {
  const won: LocalRow = { ...row, ...(current.server_updated_at ? { server_updated_at: current.server_updated_at } : {}), _dirty: PENDING }
  if (table !== 'user_settings' || current.deleted_at !== null) return won
  const reminders = withPhoneHistory(row, current, { sameAccount })
  if (sameValue(reminders, row.reminders ?? {})) return { ...won, reminders }
  const next: LocalRow = { ...current, ...won, reminders, updated_at: nextTimestamp(now, row.updated_at) }
  delete next._error
  return trackRestore(table, current, row, next)
}

export async function restoreExport(db: LocalDatabase, file: ExportFile, options: { userId: string; now: () => Date }): Promise<RestoreResult> {
  const { userId } = options
  const sameAccount = file.user_id === userId
  const fileRows = (table: UserTableName) => ((file.tables[table] ?? []) as unknown[]).filter((row): row is Row => isRecord(row) && typeof row.id === 'string' && row.id !== '')

  // Id-të e skedarit: vetëm kolonat `*_id` që tregojnë një prej tyre rimapohen (jo `library_id`, `source_id`, `user_id`).
  const mapping = new Map<string, string>()
  const mapped = (id: string) => mapping.get(id) ?? id
  // Id-të rrinë edhe brenda një teksti ose një çelësi: `program_days:<id>` (V215), `swap_keep` (V243), `light_weeks:…|…`
  // (V234), `gatim:<id>#2` (V240), `daily_choices.workout` ("blloku|java|dita"). Preken vetëm id-të e skedarit.
  const remapText = (text: string) => {
    const colon = text.lastIndexOf(':')
    const last = mapping.get(text.slice(colon + 1))
    return last ? text.slice(0, colon + 1).replace(UUID, mapped) + last : text.replace(UUID, mapped)
  }
  const remap = (value: unknown): unknown => {
    if (typeof value === 'string') return remapText(value)
    if (Array.isArray(value)) return value.map(remap)
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, inner]) => [remapText(key), remap(inner)]))
    return value
  }
  const prepare = (row: Row, table: UserTableName): Row => {
    const next: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(row)) {
      if (key.startsWith('_') || key === 'server_updated_at') continue
      if (key !== 'user_id' && key.endsWith('_id') && typeof value === 'string') next[key] = remapText(value)
      else if (table === 'daily_choices' && key === 'workout' && typeof value === 'string') next[key] = remapText(value)
      else next[key] = isRecord(value) || Array.isArray(value) ? remap(value) : value
    }
    next.id = mapping.get(row.id) ?? row.id
    next.user_id = userId
    next.deleted_at = null
    next.created_at ??= row.updated_at
    next.updated_at ??= options.now().toISOString()
    return next as Row
  }

  let foreign = 0
  const tableRows = (table: UserTableName) => {
    const rows = fileRows(table)
    if (sameAccount || !OWN_FILES_ONLY.includes(table)) return rows
    foreign += rows.length
    return []
  }

  if (!sameAccount) {
    for (const table of RESTORED_TABLES) {
      for (const row of fileRows(table)) if (!mapping.has(row.id)) mapping.set(row.id, await naturalId(['restore', userId, row.id]))
    }
    // Rreshtat me çelës unik: rreshti i gjallë i telefonit me të njëjtin çelës, ose id-ja natyrore e llogarisë së re.
    // Tabelat ndjekin radhën e prindërve, ndaj çelësat e huaj brenda çelësit janë rimapuar tashmë.
    for (const table of RESTORED_TABLES) {
      if (!isUniqueTable(table)) continue
      const live = (await db[table].toArray()).filter((row) => (row.deleted_at ?? null) === null)
      for (const row of fileRows(table)) {
        const candidate = { ...prepare(row, table), deleted_at: null }
        const match = live.find((other) => sameUniqueKey(table, other, candidate))
        const natural = !match && isNaturalTable(table) ? await naturalRowId(table, candidate) : null
        if (match ?? natural) mapping.set(row.id, match?.id ?? natural!)
      }
    }
  }

  const result: RestoreResult = { added: 0, updated: 0, skipped: 0 }
  const prepared = RESTORED_TABLES.map((table) => ({ table, rows: tableRows(table).map((row) => prepare(row, table)) }))
  const invalid = RESTORED_TABLES.reduce((sum, table) => sum + ((file.tables[table] ?? []) as unknown[]).length - fileRows(table).length, 0)
  result.skipped += invalid + foreign

  await db.transaction('rw', RESTORED_TABLES.map((table) => db[table]), async () => {
    for (const { table, rows } of prepared) {
      const existing = new Map((await db[table].bulkGet(rows.map((row) => row.id))).map((row, index) => [rows[index].id, row]))
      const write: LocalRow[] = []
      for (const row of rows) {
        const current = existing.get(row.id)
        if (!current) {
          write.push({ ...row, _dirty: PENDING })
          result.added++
        } else if (later(row.updated_at, current.updated_at)) {
          // Rreshti i skedarit është më i ri (edhe kur lokali është fshirë më herët): kursori i serverit mbetet.
          write.push(fileWins(table, current, row, options.now().toISOString(), sameAccount))
          result.updated++
        } else {
          // Cilësimet e telefonit mbeten; historikët e skedarit që s'i ka shtohen (V249b, V262f).
          const merged = table === 'user_settings' ? withHistory(current, row, options.now().toISOString(), { exportedAt: file.exported_at, sameAccount }) : null
          if (merged) {
            write.push(merged)
            result.updated++
          } else result.skipped++
        }
      }
      if (write.length) await db[table].bulkPut(write)
    }
  })
  return result
}
