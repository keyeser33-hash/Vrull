import { APP_NAME } from '@/lib/app-name'
import type { LocalDatabase } from './db'
import { type Row, USER_TABLES, type UserTableName } from './tables'

// "Eksporto të dhënat" (SPEC §8): një skedar JSON me të gjitha tabelat, pa fotot. Plani falas
// i Supabase nuk ka kopje ditore automatike, ndaj ky është rrjeti i sigurisë.

export interface ExportFile {
  app: typeof APP_NAME
  version: string
  exported_at: string
  user_id: string | null
  tables: Record<UserTableName, Row[]>
}

export async function buildExport(
  db: LocalDatabase,
  options: { version: string; userId: string | null; now?: () => Date },
): Promise<ExportFile> {
  const tables = {} as Record<UserTableName, Row[]>
  for (const table of USER_TABLES) {
    // Tabela lexohet njëherësh: `filter` i Dexie-s ecën rresht për rresht me kursor (V195).
    const rows = (await db[table].toArray()).filter((row) => row.deleted_at === null)
    tables[table] = rows.map(
      (row) => Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith('_'))) as Row,
    )
  }
  return {
    app: APP_NAME,
    version: options.version,
    exported_at: (options.now ?? (() => new Date()))().toISOString(),
    user_id: options.userId,
    tables,
  }
}

export function exportFileName(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${APP_NAME.toLowerCase()}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}
