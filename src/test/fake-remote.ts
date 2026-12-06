// Supabase në memorie për testet e sinkronizimit. Imiton atë që bën skema e vërtetë:
// - trigger-i sync_touch: një version më i vjetër nuk mbishkruan (injorohet pa gabim), created_at nuk ndryshon,
//   server_updated_at vendoset në çdo shkrim (në formatin e Postgres-it, +00:00);
// - upsert-i i PostgREST: një rresht që ekziston ndryshon vetëm te kolonat e kërkesës; kolonat e kërkesës janë
//   bashkimi i kolonave të të gjitha rreshtave, dhe një kolonë që mungon te një rresht merr vlerën e parazgjedhur (null);
// - INSERT … ON CONFLICT: Postgres kontrollon NOT NULL te rreshti i propozuar para konfliktit, ndaj një UPDATE që
//   dërgon vetëm disa kolona dështon me 23502 kur mungon një kolonë e detyrueshme; këtu çdo kolonë me vlerë te rreshti
//   i serverit që mungon te kërkesa trajtohet si e detyrueshme (shumica e kolonave të tabelave janë NOT NULL);
// - indekset unike të tabelave me çelës natyror (`natural-keys.ts`, vetëm rreshtat e gjallë): 23505;
// - një upsert me një rresht të pavlefshëm dështon i tëri (transaksion);
// - pull me kursor keyset (server_updated_at, id), në rend rritës.
import type { LocalDatabase } from '@/data/db'
import { naturalKey, sameNaturalKey } from '@/data/natural-keys'
import { createSync, NetworkError, RemoteError, type Cursor, type Remote } from '@/data/sync'
import type { Row, TableName } from '@/data/tables'

export interface FakeRemote extends Remote {
  offline: boolean
  /** Kthen mesazhin e gabimit kur rreshti duhet refuzuar (si një check constraint). */
  rejectWhen: ((table: TableName, row: Row) => string | null) | null
  /** Kur vendoset, çdo shkrim merr këtë server_updated_at (shumë rreshta me të njëjtën kohë). */
  fixedTimestamp: string | null
  calls: { op: 'upsert' | 'pull' | 'find'; table: TableName; rows: number }[]
  rows(table: TableName): Row[]
  /** Një ndryshim nga një pajisje tjetër, direkt në server. */
  serverWrite(table: TableName, row: Row): Row
}

const at = (cursor: Cursor) => Date.parse(cursor.at)
const compare = (a: Cursor, b: Cursor) => at(a) - at(b) || a.id.localeCompare(b.id)

export function createFakeRemote(): FakeRemote {
  const tables = new Map<TableName, Map<string, Row>>()
  let clock = Date.parse('2026-12-01T00:00:00.000Z')
  const table = (name: TableName) => {
    if (!tables.has(name)) tables.set(name, new Map())
    return tables.get(name)!
  }

  function timestamp(remote: FakeRemote) {
    if (remote.fixedTimestamp) return remote.fixedTimestamp
    clock += 1
    return new Date(clock).toISOString().replace('Z', '+00:00')
  }

  /** Një shkrim i plotë nga një pajisje tjetër (`serverWrite`): rreshti zëvendësohet i tëri. */
  function write(remote: FakeRemote, name: TableName, row: Row): Row | null {
    const existing = table(name).get(row.id)
    if (existing && Date.parse(row.updated_at) < Date.parse(existing.updated_at)) return null
    const stored = {
      ...row,
      created_at: existing?.created_at ?? row.created_at,
      server_updated_at: timestamp(remote),
    }
    table(name).set(row.id, stored)
    return structuredClone(stored)
  }

  /** Rreshti i gjallë me të njëjtin çelës unik dhe id tjetër, në tabelën e dhënë. */
  function duplicateOf(name: TableName, rows: Map<string, Row>, row: Row) {
    if (row.deleted_at !== null && row.deleted_at !== undefined) return undefined
    if (!naturalKey(name, row)) return undefined
    return [...rows.values()].find((other) => other.id !== row.id && (other.deleted_at ?? null) === null && sameNaturalKey(name, other, row))
  }

  const remote: FakeRemote = {
    offline: false,
    rejectWhen: null,
    fixedTimestamp: null,
    calls: [],

    async upsert(name, rows) {
      if (remote.offline) throw new NetworkError('Pa internet')
      remote.calls.push({ op: 'upsert', table: name, rows: rows.length })
      for (const row of rows) {
        const message = remote.rejectWhen?.(name, row)
        if (message) throw new RemoteError(message, '23514')
      }
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
      const staged = new Map(table(name))
      const written: Row[] = []
      for (const sent of rows.map((row) => structuredClone(row))) {
        const existing = staged.get(sent.id)
        // sync_touch: një UPDATE me updated_at më të vjetër nuk ndodh, pa gabim; rreshti nuk kthehet.
        if (existing && Date.parse(sent.updated_at) < Date.parse(existing.updated_at)) continue
        const missing = existing
          ? Object.keys(existing).find((column) => column !== 'server_updated_at' && !columns.includes(column) && existing[column] !== null)
          : undefined
        if (missing) throw new RemoteError(`null value in column "${missing}" of relation "${name}" violates not-null constraint`, '23502')
        const values = existing ? Object.fromEntries(columns.map((column) => [column, column in sent ? sent[column] : null])) : sent
        const stored = { ...existing, ...values, created_at: existing?.created_at ?? sent.created_at, server_updated_at: timestamp(remote) } as Row
        staged.set(sent.id, stored)
        written.push(stored)
      }
      for (const row of written) {
        if (duplicateOf(name, staged, row)) throw new RemoteError(`duplicate key value violates unique constraint "${name}_unique"`, '23505')
      }
      tables.set(name, staged)
      return written.map((row) => structuredClone(row))
    },

    async findByKey(name, key) {
      if (remote.offline) throw new NetworkError('Pa internet')
      remote.calls.push({ op: 'find', table: name, rows: 0 })
      const found = [...table(name).values()].find(
        (row) => (row.deleted_at ?? null) === null && Object.entries(key).every(([column, value]) => String(row[column] ?? null) === String(value ?? null)),
      )
      return found ? structuredClone(found) : null
    },

    async pull(name, after, limit) {
      if (remote.offline) throw new NetworkError('Pa internet')
      remote.calls.push({ op: 'pull', table: name, rows: 0 })
      const rows = [...table(name).values()]
        .map((row) => ({ row, cursor: { at: row.server_updated_at as string, id: row.id } }))
        .filter(({ cursor }) => !after || compare(cursor, after) > 0)
        .sort((a, b) => compare(a.cursor, b.cursor))
        .slice(0, limit)
        .map(({ row }) => structuredClone(row))
      remote.calls[remote.calls.length - 1].rows = rows.length
      return rows
    },

    rows: (name) => [...table(name).values()].map((row) => structuredClone(row)),

    serverWrite(name, row) {
      const stored = write(remote, name, row)
      if (!stored) throw new Error('serverWrite: version më i vjetër')
      return stored
    },
  }
  return remote
}

/** Një bucket privat i Supabase Storage në memorie (p.sh. form-videos). */
export interface FakeStorage {
  offline: boolean
  calls: { op: 'upload' | 'download' | 'remove'; path: string }[]
  /** Objektet e bucket-it, pa RLS (pamja e administratorit). */
  objects(): string[]
  upload(path: string, data: ArrayBuffer, type: string): Promise<void>
  download(path: string): Promise<ArrayBuffer>
  remove(path: string): Promise<void>
}

/**
 * Imiton politikat e `storage.objects` të migrimeve: përdoruesi i hyrë (userId) lexon, shkruan dhe
 * fshin vetëm te dosja e tij (<user_id>/...). Një objekt i tjetrit nuk gjendet, si me RLS; fshirja e
 * një objekti që mungon nuk është gabim (si `remove` i Supabase). Me `remote`, interneti bie bashkë
 * me Supabase-in e rremë.
 */
export function createFakeStorage(options: { userId: () => string | null; remote?: FakeRemote }): FakeStorage {
  const files = new Map<string, { data: ArrayBuffer; type: string }>()
  const own = (path: string) => {
    const userId = options.userId()
    return Boolean(userId) && path.split('/')[0] === userId
  }
  const storage: FakeStorage = {
    offline: false,
    calls: [],
    objects: () => [...files.keys()].sort(),
    async upload(path, data, type) {
      if (storage.offline || options.remote?.offline) throw new NetworkError('Pa internet')
      storage.calls.push({ op: 'upload', path })
      if (!own(path)) throw new RemoteError('new row violates row-level security policy', '42501')
      files.set(path, { data: data.slice(0), type })
    },
    async download(path) {
      if (storage.offline || options.remote?.offline) throw new NetworkError('Pa internet')
      storage.calls.push({ op: 'download', path })
      const file = own(path) ? files.get(path) : undefined
      if (!file) throw new RemoteError('Object not found', '404')
      return file.data.slice(0)
    },
    async remove(path) {
      if (storage.offline || options.remote?.offline) throw new NetworkError('Pa internet')
      storage.calls.push({ op: 'remove', path })
      if (own(path)) files.delete(path)
    },
  }
  return storage
}

/**
 * Marrja e parë e një telefoni nga një server i rremë bosh, si pas hyrjes: pa të arritjet nuk jepen
 * (`store.pulled`, SPEC §0.3c). Thirret pas pastrimit të tabelave, se `_meta` pastrohet me to.
 */
export async function pullOnce(db: LocalDatabase, userId: string) {
  await createSync({ db, remote: createFakeRemote(), userId: () => userId }).run()
}
