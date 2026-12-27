import type { LocalDatabase } from './db'
import { allChanged, mergeServerRow, nextTimestamp, trackChanges } from './field-merge'
import type { SessionState } from './auth'
import { isUniqueTable, UNIQUE_FOREIGN_KEYS, uniqueKey, type UniqueTable } from './natural-keys'
import { CLEAN, INDEXES, type LocalRow, PENDING, REJECTED, type Row, TABLES, type TableName } from './tables'

// Sinkronizimi (SPEC §3, TH-04, V119). Telefoni është burimi i parë: çdo shkrim ndodh lokalisht
// (store.ts) dhe këtu vetëm merret dhe dërgohet.
//
// 1. Marrja (paralelisht për tabelat): rreshtat me server_updated_at pas kursorit, në faqe keyset
//    (server_updated_at, id). Kursori niset 60 s më herët, që një shkrim i serverit që u
//    regjistrua pak më vonë se ora e tij të mos humbasë; rreshtat e njëjtë nuk rishkruhen.
//    Merret para dërgimit, që një rresht që pret dërgimin të bashkohet me versionin e serverit para se ta mbishkruajë.
// 2. Dërgimi: për çdo tabelë, me radhën e lidhjeve (prindi para fëmijës), rreshtat që presin
//    dërgohen me upsert. Një rresht me `_changed` dërgon vetëm fushat e ndryshuara (kolonat e tjera te serveri
//    nuk preken); rreshtat me të njëjtat kolona shkojnë bashkë, sepse upsert-i i PostgREST u jep kolonave që
//    mungojnë te një rresht vlerën e parazgjedhur. Serveri nuk pranon një version më të vjetër se i tiji
//    (trigger-i sync_touch), dhe rreshti i tij vjen me marrjen e radhës.
// 3. Konflikti (V119 (1), V249a, field-merge.ts): një rresht me `_changed` bëhet versioni i serverit + fushat e veta të
//    ndryshuara, dhe dërgohet përsëri me datën e ndryshimit, jo të sinkronizimit; pa `_changed` (rreshta të shkruar para V119) fiton updated_at më i ri.
// 4. Çelësi unik (V119 (3)): një rresht që serveri e refuzon me 23505 bashkohet me rreshtin e serverit me të njëjtin
//    çelës; rreshtat që e tregonin kalojnë te ai, dhe kopja fshihet nga baza lokale.

export interface Cursor {
  at: string
  id: string
}

export interface Remote {
  /** Kthen rreshtat që serveri pranoi, me server_updated_at. */
  upsert(table: TableName, rows: Row[]): Promise<Row[]>
  /** Rreshtat pas kursorit, në rend (server_updated_at, id). */
  pull(table: TableName, after: Cursor | null, limit: number): Promise<Row[]>
  /** Rreshti i gjallë me këtë çelës unik (null me null), ose null (V119 (3)). */
  findByKey(table: TableName, key: Record<string, unknown>): Promise<Row | null>
}

/** Pa lidhje me serverin: provohet përsëri më vonë, asgjë nuk humbet. */
export class NetworkError extends Error {}

/** Serveri u përgjigj me gabim (p.sh. një rresht që shkel një kontroll të skemës). */
export class RemoteError extends Error {
  readonly code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

/**
 * `offline`: telefoni pa rrjet (e thotë planifikuesi); `unreachable`: ka rrjet, por serveri nuk përgjigjet (p.sh. projekti i
 * ndalur); `signed_out`: sesioni ka mbaruar dhe duhet hyrë përsëri (V163).
 */
export type SyncStatus = 'ok' | 'offline' | 'unreachable' | 'signed_out' | 'error'

export interface SyncResult {
  status: SyncStatus
  at: string
  pushed: number
  pulled: number
  rejected: number
  error?: string
  /** Sinkronizimi i fundit i suksesshëm në këtë telefon, kur ky nuk ishte i tillë. */
  okAt?: string
}

export interface SyncOptions {
  db: LocalDatabase
  remote: Remote
  userId: () => string | null
  /** Sesioni me serverin para çdo sinkronizimi (V163); pa të asnjë kërkesë nuk niset. Mungon te provat pa hyrje. */
  session?: () => Promise<SessionState>
  now?: () => Date
  pageSize?: number
  pullLagMs?: number
  /** Tabelat që sinkronizohen; parazgjedhje të gjitha. Provat e bazës së v1 japin vetëm tabelat e saj. */
  tables?: readonly TableName[]
}

const MIN_UUID = '00000000-0000-0000-0000-000000000000'
const LAST_RESULT_KEY = 'sync:last'
// Përdoruesi për të cilin marrja e plotë ka përfunduar të paktën një herë në këtë telefon.
const PULLED_KEY = 'sync:pulled'
const cursorKey = (table: TableName) => `sync:cursor:${table}`
/**
 * Përdoruesi për të cilin marrja e kësaj tabele ka përfunduar të paktën një herë në këtë telefon (edhe kur
 * serveri s'kishte asnjë rresht, pa kursor). `store.pulled` e lexon: arritjet nuk jepen para saj (SPEC §0.3c).
 */
export const tablePulledKey = (table: TableName) => `sync:pulled:${table}`

const instant = (value: unknown) => Date.parse(String(value))
const UNIQUE_VIOLATION = '23505'

/**
 * Rreshti siç dërgohet: pa fushat lokale dhe pa kursorin që e vendos serveri, gjithmonë i tëri. Bashkimi sipas fushës
 * (V119) bëhet te marrja para dërgimit, ndaj rreshti lokal mban tashmë fushat e serverit; një upsert vetëm me fushat e
 * ndryshuara do të binte te NOT NULL (Postgres e kontrollon rreshtin e propozuar të INSERT-it para konfliktit).
 */
function toRemote(row: LocalRow): Row {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (key.startsWith('_') || key === 'server_updated_at') continue
    out[key] = value
  }
  return out as Row
}

/** Rreshtat sipas kolonave që dërgojnë, në radhën e tyre. */
function bySentColumns(rows: LocalRow[]) {
  const groups = new Map<string, LocalRow[]>()
  for (const row of rows) {
    const signature = Object.keys(toRemote(row)).sort().join(',')
    groups.set(signature, [...(groups.get(signature) ?? []), row])
  }
  return [...groups.values()]
}

/** Ekzekuton punët me të shumtën `limit` njëkohësisht; gabimi i parë ndal pjesën tjetër. */
async function inPool<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>) {
  const results: R[] = []
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index])
    }
  })
  await Promise.all(workers)
  return results
}

function chunks<T>(items: T[], size: number) {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export function createSync(options: SyncOptions) {
  const { db, remote } = options
  const now = () => (options.now ?? (() => new Date()))()
  const pageSize = options.pageSize ?? 200
  const lagMs = options.pullLagMs ?? 60_000
  const tables = options.tables ?? TABLES
  let inflight: Promise<SyncResult> | null = null

  /** Vendos versionin e serverit vetëm kur rreshti lokal nuk ka ndryshuar që nga dërgimi. */
  async function acceptPushed(table: TableName, sent: Map<string, LocalRow>, accepted: Row[]) {
    await db.transaction('rw', db[table], async () => {
      for (const row of accepted) {
        const local = await db[table].get(row.id)
        if (local && local.updated_at === sent.get(row.id)?.updated_at) {
          await db[table].put({ ...row, _dirty: CLEAN })
        }
      }
    })
  }

  async function reject(table: TableName, row: LocalRow, message: string) {
    await db.transaction('rw', db[table], async () => {
      const local = await db[table].get(row.id)
      if (local && local.updated_at === row.updated_at) {
        await db[table].put({ ...local, _dirty: REJECTED, _error: message })
      }
    })
  }

  /**
   * V119 (3): kopja lokale e një rreshti që serveri e ka me një id tjetër (23505). Fushat e kopjes kalojnë te rreshti i serverit
   * (si te `merge`; një rresht pa `_changed` me të gjitha fushat), rreshtat që e tregonin kalojnë te id-ja e serverit, dhe kopja
   * fshihet nga baza lokale (serveri s'e ka). Kthen rreshtin e bashkuar, ose null kur serveri s'ka rresht tjetër me atë çelës.
   */
  async function joinServerRow(table: UniqueTable, row: LocalRow): Promise<LocalRow | null> {
    const key = uniqueKey(table, row)
    const found = key ? await remote.findByKey(table, key) : null
    if (!found || found.id === row.id) return null
    const children = UNIQUE_FOREIGN_KEYS[table]
    const at = now().toISOString()
    return db.transaction('rw', [db[table], ...children.map((child) => db[child.table])], async () => {
      const copy = await db[table].get(row.id)
      if (!copy) return null
      const mine = copy._changed ? copy : allChanged(copy)
      const current = await db[table].get(found.id)
      let joined: LocalRow
      if (current && current._dirty !== CLEAN) {
        // Rreshti i serverit ka edhe ndryshimet e veta në këtë telefon: fushat e kopjes shtohen mbi to.
        const onTop = mergeServerRow(mine, current, table)
        if (onTop._dirty === CLEAN) joined = current
        else if (current._changed) {
          const times = Object.fromEntries(current._changed.map((field) => [field, current._at?.[field] ?? current.updated_at]))
          joined = { ...onTop, _changed: [...new Set([...current._changed, ...(onTop._changed ?? [])])], _base: { ...onTop._base, ...current._base }, _at: { ...current._at, ...times, ...onTop._at } }
        } else joined = { ...onTop, _changed: undefined, _base: undefined, _at: undefined }
      } else {
        joined = mergeServerRow(mine, found, table)
      }
      for (const { table: child, column } of children) {
        const pointing = INDEXES[child].includes(column)
          ? await db[child].where(column).equals(row.id).toArray()
          : await db[child].filter((candidate) => candidate[column] === row.id).toArray()
        for (const candidate of pointing) {
          const moved: LocalRow = { ...candidate, [column]: found.id, updated_at: nextTimestamp(at, candidate.updated_at), _dirty: PENDING }
          delete moved._error
          await db[child].put(trackChanges(child, candidate, moved))
        }
      }
      await db[table].delete(row.id)
      await db[table].put(joined)
      return joined
    })
  }

  /** Dërgon një nga një; një rresht i refuzuar shënohet dhe nuk ndal të tjerët. */
  async function pushOneByOne(table: TableName, rows: LocalRow[], rejectedIds: Set<string>) {
    let pushed = 0
    let rejected = 0
    for (const row of rows) {
      try {
        const accepted = await remote.upsert(table, [toRemote(row)])
        await acceptPushed(table, new Map([[row.id, row]]), accepted)
        pushed += 1
      } catch (error) {
        if (!(error instanceof RemoteError)) throw error
        // V119 (3): i njëjti çelës me një id tjetër te serveri; rreshti i bashkuar dërgohet menjëherë (me id-në e serverit).
        const joined = error.code === UNIQUE_VIOLATION && isUniqueTable(table) ? await joinServerRow(table, row) : null
        if (joined?._dirty === CLEAN) {
          pushed += 1
          continue
        }
        if (joined) {
          const retried = await pushOneByOne(table, [joined], rejectedIds)
          pushed += retried.pushed
          rejected += retried.rejected
          continue
        }
        await reject(table, row, error.message)
        rejectedIds.add(row.id)
        rejected += 1
      }
    }
    return { pushed, rejected }
  }

  async function push(table: TableName) {
    let pushed = 0
    let rejected = 0
    const rejectedNow = new Set<string>()
    const pending = await db[table].where('_dirty').equals(PENDING).toArray()
    for (const chunk of chunks(pending, pageSize)) {
      for (const group of bySentColumns(chunk)) {
        try {
          const accepted = await remote.upsert(table, group.map(toRemote))
          await acceptPushed(table, new Map(group.map((row) => [row.id, row])), accepted)
          pushed += group.length
        } catch (error) {
          if (!(error instanceof RemoteError)) throw error
          const result = await pushOneByOne(table, group, rejectedNow)
          pushed += result.pushed
          rejected += result.rejected
        }
      }
    }
    // Të refuzuarit e mëparshëm provohen përsëri, një nga një (p.sh. pasi u shfaq prindi i tyre).
    const previouslyRejected = (await db[table].where('_dirty').equals(REJECTED).toArray()).filter(
      (row) => !rejectedNow.has(row.id),
    )
    const retried = await pushOneByOne(table, previouslyRejected, rejectedNow)
    return { pushed: pushed + retried.pushed, rejected: rejected + retried.rejected }
  }

  async function merge(table: TableName, rows: Row[]) {
    let applied = 0
    await db.transaction('rw', db[table], async () => {
      for (const row of rows) {
        const local = await db[table].get(row.id)
        if (local && local._dirty === CLEAN && local.server_updated_at === row.server_updated_at) continue
        if (local && local._dirty !== CLEAN) {
          // V119 (1): versioni i serverit + fushat e ndryshuara të telefonit; pret përsëri dërgimin.
          if (local._changed) {
            // Marrja fillon pak para kursorit dhe e sjell përsëri të njëjtin version: s'ka çfarë të bashkohet.
            if (local.server_updated_at && local.server_updated_at === row.server_updated_at) continue
            await db[table].put(mergeServerRow(local, row, table))
            applied += 1
            continue
          }
          // Rreshtat pa `_changed` (para V119): fiton i gjithë rreshti më i ri.
          if (instant(local.updated_at) > instant(row.updated_at)) continue
        }
        await db[table].put({ ...row, _dirty: CLEAN })
        applied += 1
      }
    })
    return applied
  }

  async function pull(table: TableName) {
    const [savedEntry, pulledFor] = await Promise.all([db._meta.get(cursorKey(table)), db._meta.get(tablePulledKey(table))])
    const saved = savedEntry?.value as Cursor | undefined
    let after: Cursor | null = saved
      ? { at: new Date(instant(saved.at) - lagMs).toISOString(), id: MIN_UUID }
      : null
    let latest = saved
    let pulled = 0
    for (;;) {
      const rows = await remote.pull(table, after, pageSize)
      pulled += await merge(table, rows)
      if (rows.length > 0) {
        const last = rows[rows.length - 1]
        after = { at: String(last.server_updated_at), id: last.id }
        if (!latest || instant(after.at) >= instant(latest.at)) latest = after
      }
      if (rows.length < pageSize) break
    }
    if (latest && latest !== saved) await db._meta.put({ key: cursorKey(table), value: latest })
    if (pulledFor?.value !== options.userId()) await db._meta.put({ key: tablePulledKey(table), value: options.userId() })
    return pulled
  }

  /** Ruan rezultatin e fundit bashkë me kohën e fundit të suksesshme (V163). */
  async function save(result: SyncResult): Promise<SyncResult> {
    const before = (await db._meta.get(LAST_RESULT_KEY))?.value as SyncResult | undefined
    const okAt = before?.status === 'ok' ? before.at : before?.okAt
    const value = result.status !== 'ok' && okAt ? { ...result, okAt } : result
    await db._meta.put({ key: LAST_RESULT_KEY, value })
    return value
  }

  async function runOnce(): Promise<SyncResult> {
    const result: SyncResult = { status: 'ok', at: now().toISOString(), pushed: 0, pulled: 0, rejected: 0 }
    if (!options.userId()) return { ...result, status: 'signed_out' }
    const session = options.session ? await options.session() : 'live'
    if (session !== 'live') return save({ ...result, status: session === 'unreachable' ? 'unreachable' : 'signed_out' })
    // Dalja gjatë kontrollit: rreshtat nuk i përkasin më askujt të hyrë.
    if (!options.userId()) return { ...result, status: 'signed_out' }
    try {
      // Marrja nuk ka varësi mes tabelave: kërkesat shkojnë paralelisht, 5 njëkohësisht.
      const pulled = await inPool(tables, 5, pull)
      result.pulled = pulled.reduce((sum, count) => sum + count, 0)
      for (const table of tables) {
        const { pushed, rejected } = await push(table)
        result.pushed += pushed
        result.rejected += rejected
      }
      await db._meta.put({ key: PULLED_KEY, value: options.userId() })
      if (result.rejected > 0) {
        result.status = 'error'
        result.error = `${result.rejected} ndryshime u refuzuan nga serveri`
      }
    } catch (error) {
      result.status = error instanceof NetworkError ? 'unreachable' : 'error'
      result.error = error instanceof Error ? error.message : String(error)
    }
    return save(result)
  }

  return {
    /** Një sinkronizim i plotë; thirrjet gjatë një sinkronizimi marrin të njëjtin rezultat. */
    run(): Promise<SyncResult> {
      inflight ??= runOnce().finally(() => {
        inflight = null
      })
      return inflight
    },
    /** Për kë janë marrë të dhënat të paktën një herë (null kur kurrë). */
    async pulledFor(): Promise<string | null> {
      return ((await db._meta.get(PULLED_KEY))?.value as string | undefined) ?? null
    },
    /** Të dhënat e telefonit janë të plota për këtë përdorues pa server (rikthimi nga një kopje, V166). */
    async markPulled(userId: string): Promise<void> {
      await db._meta.bulkPut([{ key: PULLED_KEY, value: userId }, ...tables.map((table) => ({ key: tablePulledKey(table), value: userId }))])
    },
    async lastResult(): Promise<SyncResult | undefined> {
      return (await db._meta.get(LAST_RESULT_KEY))?.value as SyncResult | undefined
    },
  }
}

export type SyncEngine = ReturnType<typeof createSync>
