import { APP_NAME } from '@/lib/app-name'
import type { ExportFile } from './export'
import type { LocalDatabase } from './db'
import { naturalId } from './natural-id'
import { PENDING, type LocalRow, type Row, TABLES, USER_TABLES, type UserTableName } from './tables'

// Rikthimi nga një eksport (V114, SPEC §0.3l): vetëm bashkon, nuk fshin. Rreshti që mungon shtohet; rreshti që ekziston
// mbetet ai me `updated_at` më të ri. Një eksport i një llogarie tjetër merr id të reja (`naturalId`), që rreshtat të mos
// përplasen me ato të serverit. Rreshtat e rikthyer presin dërgimin si çdo shkrim lokal.

/** Kufiri i skedarit (V114): mbi këtë madhësi skedari nuk lexohet fare. */
export const RESTORE_MAX_BYTES = 50 * 1024 * 1024

/** Tabelat që nuk rikthehen: i shkruan vetëm serveri ose mentori (kosto e AI-së, kufiri, shënimet), ose janë të grupit. */
export const RESTORE_EXCLUDED = ['food_products', 'ai_usage', 'ai_limits', 'mentor_notes'] as const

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
    workouts: rows('workout_sessions').length,
    sets: rows('set_logs').length,
    foodDays: days.size,
    measurements: rows('body_measurements').length,
  }
}

const later = (a: unknown, b: unknown) => Date.parse(String(a)) > Date.parse(String(b))

export async function restoreExport(db: LocalDatabase, file: ExportFile, options: { userId: string; now: () => Date }): Promise<RestoreResult> {
  const { userId } = options
  const sameAccount = file.user_id === userId
  const fileRows = (table: UserTableName) => ((file.tables[table] ?? []) as unknown[]).filter((row): row is Row => isRecord(row) && typeof row.id === 'string' && row.id !== '')

  // Id-të e skedarit: vetëm kolonat `*_id` që tregojnë një prej tyre rimapohen (jo `library_id`, `source_id`, `user_id`).
  const mapping = new Map<string, string>()
  if (!sameAccount) {
    for (const table of RESTORED_TABLES) {
      for (const row of fileRows(table)) if (!mapping.has(row.id)) mapping.set(row.id, await naturalId(['restore', userId, row.id]))
    }
  }

  const prepare = (row: Row): Row => {
    const next: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(row)) {
      if (key.startsWith('_') || key === 'server_updated_at') continue
      next[key] = key !== 'user_id' && key.endsWith('_id') && typeof value === 'string' ? (mapping.get(value) ?? value) : value
    }
    next.id = mapping.get(row.id) ?? row.id
    next.user_id = userId
    next.deleted_at = null
    next.created_at ??= row.updated_at
    next.updated_at ??= options.now().toISOString()
    return next as Row
  }

  const result: RestoreResult = { added: 0, updated: 0, skipped: 0 }
  const prepared = RESTORED_TABLES.map((table) => ({ table, rows: fileRows(table).map(prepare) }))
  const invalid = RESTORED_TABLES.reduce((sum, table) => sum + ((file.tables[table] ?? []) as unknown[]).length - fileRows(table).length, 0)
  result.skipped += invalid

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
          write.push({ ...row, ...(current.server_updated_at ? { server_updated_at: current.server_updated_at } : {}), _dirty: PENDING })
          result.updated++
        } else {
          result.skipped++
        }
      }
      if (write.length) await db[table].bulkPut(write)
    }
  })
  return result
}
