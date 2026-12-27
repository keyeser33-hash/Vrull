import type { LocalDatabase, WeatherDay } from './db'
import { nextTimestamp, sameValue, trackChanges } from './field-merge'
import { naturalRowId } from './natural-keys'
import { tablePulledKey } from './sync'
import { tableCache } from './table-cache'
import { type LocalRow, PENDING, type TableName } from './tables'

// Çdo veprim i app-it shkruan këtu, në telefon, dhe përfundon menjëherë. Sinkronizimi
// (sync.ts) i dërgon më vonë rreshtat që presin, kur ka internet.

type Values = Record<string, unknown> & { id?: string }

/** Tabela e vlerave vetëm të këtij telefoni (`readDevice`, `writeDevice`), pa sinkronizim. */
export const DEVICE_TABLE = '_meta'
/** Tabela lokale e temperaturave (`_weather_days`, V127): njoftimi i shkrimit, që leximet e ujit rillogariten. */
export const WEATHER_TABLE = '_weather_days'
/** Sa ditë temperature mbahen. */
export const WEATHER_DAYS_KEPT = 30
/** Çfarë ndryshoi një shkrim: një tabelë që sinkronizohet, vlerat e telefonit, ose temperaturat. */
export type StoreChange = TableName | typeof DEVICE_TABLE | typeof WEATHER_TABLE

// Vlerat e telefonit rrinë te `_meta` me këtë parashtesë, larg kursorëve të sinkronizimit.
const DEVICE_PREFIX = 'device:'

type JsonObject = Record<string, unknown>
/** Çelësat e rinj, ose si dalin nga ata që ka rreshti në atë çast. */
export type KeyPatch = JsonObject | ((current: JsonObject) => JsonObject)

export interface LocalStore {
  /**
   * Shton ose ndryshon (pjesërisht) një rresht dhe e shënon për dërgim, me fushat që ndryshuan (`_changed`, V119).
   * `revive`: një rresht i fshirë me këtë id kthehet (për id-të nga një çelës natyror, p.sh. `weekWeightId`); pa të,
   * një rresht i fshirë mbetet i fshirë. Pa id, një rresht i tabelave me çelës unik te serveri (`natural-keys.ts`) merr
   * id nga çelësi: ndryshon rreshtin me të njëjtin çelës, ose ringjall si rresht të ri atë të fshirë.
   */
  put(table: TableName, values: Values, options?: { revive?: boolean }): Promise<LocalRow>
  /**
   * Shumë rreshta të rinj në një transaksion, me një njoftim të vetëm (p.sh. një program i plotë). Rreshtat me të njëjtin çelës
   * natyror bëhen një (vlera e parë jo-null e çdo fushe); një çelës që ekziston ndryshohet ose ringjallet, si te `put`.
   * `replacing`: rreshta të së njëjtës tabelë që fshihen (butë) në të njëjtin transaksion, para shtimit.
   * `revive`: id-të e dhëna mund të ekzistojnë (importi, V236b): rreshti i fshirë kthehet si i ri, i gjalli ndryshohet.
   */
  insertMany(table: TableName, rows: Values[], options?: { replacing?: readonly string[]; revive?: boolean }): Promise<LocalRow[]>
  /** `insertMany` për disa tabela në një transaksion të vetëm: ose shkruhen të gjitha, ose asnjëra. */
  insertTables(groups: { table: TableName; rows: Values[] }[], options?: { revive?: boolean }): Promise<void>
  /**
   * Ndryshon (pjesërisht) disa rreshta që ekzistojnë, në një transaksion dhe me një njoftim të vetëm: një radhë e re lexohet
   * e tëra ose aspak, kurrë me dy rreshta në të njëjtin vend. Një id që mungon ose është fshirë kapërcehet.
   */
  updateMany(table: TableName, rows: (Values & { id: string })[]): Promise<void>
  /**
   * Fshirje e butë: rreshti mbetet me deleted_at, që fshirja të arrijë edhe në Supabase. `scrub`: vlerat që zëvendësojnë
   * fushat e rreshtit në të njëjtin shkrim (p.sh. datat e ciklit, V124), që serveri të mos mbajë vlerën e vërtetë të një
   * rreshti të fshirë; kolonat që vendos store-i nuk preken.
   */
  remove(table: TableName, id: string, options?: { scrub?: Values }): Promise<void>
  /**
   * Fshin ose kthen bashkë rreshta nga një a disa tabela (V222d): një transaksion 'rw' i vetëm, që mbyllja e app-it ose një
   * gabim në mes të mos lërë gjysmën, dhe një njoftim për tabelë pasi të jetë shkruar. Një id që mungon kapërcehet.
   */
  setDeleted(rows: readonly { table: TableName; id: string }[], deleted: boolean): Promise<void>
  /**
   * Ndryshon vetëm disa çelësa të një kolone jsonb (p.sh. `user_settings.reminders`): leximi dhe shkrimi janë në një
   * transaksion, që një shkrim tjetër ndërkohë të mos humbë. `undefined` e heq çelësin; pa ndryshim, ose pa rreshtin,
   * nuk shkruhet asgjë.
   */
  patchKeys(table: TableName, id: string, column: string, patch: KeyPatch): Promise<void>
  /** Rreshti, ose undefined kur nuk ekziston ose është fshirë; `deleted: true` e kthen edhe të fshirin. */
  get(table: TableName, id: string, options?: { deleted?: boolean }): Promise<LocalRow | undefined>
  all(table: TableName): Promise<LocalRow[]>
  where(table: TableName, index: string, value: unknown): Promise<LocalRow[]>
  /** Ora e store-it (në teste, ora e provës): kohët e stërvitjes vijnë nga e njëjta orë si rreshtat. */
  now(): Date
  /** Përdoruesi i hyrë (p.sh. për dosjen e tij te Storage); null pa hyrje. */
  userId(): string | null
  /** Një vlerë vetëm e këtij telefoni (p.sh. "Seanca e parë më e lehtë", V43); undefined kur mungon. */
  readDevice(key: string): Promise<unknown>
  /** Ruan një vlerë vetëm të këtij telefoni, pa sinkronizim; dëgjuesit marrin `DEVICE_TABLE`. */
  writeDevice(key: string, value: unknown): Promise<void>
  /** Temperatura e ruajtur për një ditë ushqimi (V127), ose undefined; vetëm në telefon. */
  weatherDay(date: string): Promise<WeatherDay | undefined>
  /** Ruan temperaturën e një dite dhe mban vetëm 30 ditët e fundit; dëgjuesit marrin `WEATHER_TABLE`. */
  saveWeatherDay(row: WeatherDay): Promise<void>
  /** Thirret pas çdo shkrimi; kthen funksionin që e ndal. */
  subscribe(listener: (table: StoreChange) => void): () => void
  /** Ky telefon e ka marrë tabelën nga serveri të paktën një herë për përdoruesin e hyrë (sync.ts). */
  pulled(table: TableName): Promise<boolean>
}

export interface StoreOptions {
  userId: () => string | null
  now?: () => Date
  uuid?: () => string
}

// Fushat që i vendos vetëm store-i (ose serveri), jo thirrësi.
const PROTECTED = ['user_id', 'created_at', 'updated_at', 'deleted_at', 'server_updated_at', '_dirty', '_error', '_changed', '_base', '_at']
// Kolonat që mbeten kur një rresht i fshirë ringjallet si rresht i ri.
const KEPT_ON_REBIRTH = new Set(['id', 'user_id', 'created_at', 'updated_at', 'deleted_at', 'server_updated_at'])

const visible = (row: LocalRow | undefined) => (row && row.deleted_at === null ? row : undefined)

const ownValues = (values: Values) => Object.fromEntries(Object.entries(values).filter(([key]) => !PROTECTED.includes(key)))

interface Compose {
  id: string
  userId: string
  timestamp: string
  /** Id-ja erdhi nga çelësi natyror (jo nga thirrësi). */
  natural: boolean
  revive: boolean
}

/** Rreshti pas shkrimit, me `_changed` dhe `_base` (field-merge.ts). */
function compose(table: TableName, existing: LocalRow | undefined, changes: Record<string, unknown>, options: Compose): LocalRow {
  let next: LocalRow
  if (existing && options.natural && existing.deleted_at !== null) {
    // Rreshti i fshirë me të njëjtin çelës ringjallet si rresht i ri: fushat e tij të vjetra bëhen null (edhe te serveri).
    const cleared = Object.fromEntries(Object.keys(existing).filter((key) => !key.startsWith('_') && !KEPT_ON_REBIRTH.has(key)).map((key) => [key, null]))
    next = { ...existing, ...cleared, ...changes, id: existing.id, deleted_at: null, updated_at: nextTimestamp(options.timestamp, existing.updated_at), _dirty: PENDING }
  } else if (existing) {
    next = {
      ...existing,
      ...changes,
      id: existing.id,
      ...(options.revive ? { deleted_at: null } : {}),
      updated_at: nextTimestamp(options.timestamp, existing.updated_at),
      _dirty: PENDING,
    }
  } else {
    next = { ...changes, id: options.id, user_id: options.userId, created_at: options.timestamp, updated_at: options.timestamp, deleted_at: null, _dirty: PENDING }
  }
  delete next._error
  return trackChanges(table, existing, next)
}

export function createLocalStore(db: LocalDatabase, options: StoreOptions): LocalStore {
  const clock = options.now ?? (() => new Date())
  const now = () => clock().toISOString()
  const uuid = options.uuid ?? (() => crypto.randomUUID())
  const cache = tableCache(db)
  const listeners = new Set<(table: StoreChange) => void>()
  const notify = (table: StoreChange) => listeners.forEach((listener) => listener(table))

  function requireUser() {
    const userId = options.userId()
    if (!userId) throw new Error('Pa përdorues: hyr në llogari para se të ruash të dhëna.')
    return userId
  }

  /** Id-të e `insertMany`, para transaksionit (Dexie e mbyll kur pret një premtim të huaj). */
  const prepareRows = (table: TableName, values: Values[], revive: boolean) =>
    Promise.all(
      values.map(async (row) => {
        const changes = ownValues(row)
        const natural = row.id ? null : await naturalRowId(table, { ...changes, user_id: requireUser() })
        return { changes, id: row.id ?? natural ?? uuid(), natural: natural !== null || (revive && row.id !== undefined) }
      }),
    )

  /** Shkrimi i `insertMany`, brenda një transaksioni që e mban `table`. */
  async function writeRows(table: TableName, prepared: Awaited<ReturnType<typeof prepareRows>>, replacing: readonly string[], userId: string, timestamp: string) {
    // Një id nga çelësi që ekziston (edhe i fshirë, ose më lart te e njëjta listë) ndryshohet, jo shtohet përsëri.
    const entries: { row: LocalRow; existed: boolean }[] = []
    const byNaturalId = new Map<string, number>()
    const result: LocalRow[] = []
    const replaced = (await db[table].bulkGet([...replacing])).flatMap((existing) =>
      existing ? [compose(table, existing, { deleted_at: timestamp }, { id: existing.id, userId, timestamp, natural: false, revive: false })] : [],
    )
    await db[table].bulkPut(replaced)
    for (const { changes, id, natural } of prepared) {
      const index = natural ? byNaturalId.get(id) : undefined
      const earlier = index === undefined ? undefined : entries[index]
      const stored = natural && !earlier ? await db[table].get(id) : undefined
      // Dy rreshta të listës me të njëjtin çelës janë një rresht i ndarë në pjesë (p.sh. rregullat e Shortcut to Size): vlera e
      // parë jo-null e çdo fushe mbetet, si te motori (`resolveRow`).
      const own = earlier ? Object.fromEntries(Object.entries(changes).filter(([key]) => earlier.row[key] === null || earlier.row[key] === undefined)) : changes
      const row = compose(table, earlier?.row ?? stored, own, { id, userId, timestamp, natural, revive: false })
      if (earlier) earlier.row = row
      else {
        entries.push({ row, existed: stored !== undefined })
        if (natural) byNaturalId.set(id, entries.length - 1)
      }
      result.push(row)
    }
    await db[table].bulkAdd(entries.filter((entry) => !entry.existed).map((entry) => entry.row))
    await db[table].bulkPut(entries.filter((entry) => entry.existed).map((entry) => entry.row))
    return result
  }

  return {
    async put(table, values, { revive = false } = {}) {
      const userId = requireUser()
      const timestamp = now()
      const changes = ownValues(values)
      // V119 (2): llogaritet para transaksionit (Dexie e mbyll transaksionin kur pret një premtim të huaj).
      const natural = values.id ? null : await naturalRowId(table, { ...changes, user_id: userId })
      const row = await db.transaction('rw', db[table], async () => {
        const id = values.id ?? natural
        const existing = id ? await db[table].get(id) : undefined
        const next = compose(table, existing, changes, { id: id ?? uuid(), userId, timestamp, natural: natural !== null, revive })
        await db[table].put(next)
        return next
      })
      notify(table)
      return row
    },

    async insertMany(table, values, { replacing = [], revive = false } = {}) {
      const userId = requireUser()
      const timestamp = now()
      const prepared = await prepareRows(table, values, revive)
      const rows = await db.transaction('rw', db[table], () => writeRows(table, prepared, replacing, userId, timestamp))
      notify(table)
      return rows
    },

    async insertTables(groups, { revive = false } = {}) {
      const userId = requireUser()
      const timestamp = now()
      const prepared = await Promise.all(groups.map(async ({ table, rows }) => ({ table, rows: await prepareRows(table, rows, revive) })))
      await db.transaction(
        'rw',
        groups.map(({ table }) => db[table]),
        async () => {
          for (const { table, rows } of prepared) await writeRows(table, rows, [], userId, timestamp)
        },
      )
      for (const { table } of groups) notify(table)
    },

    async updateMany(table, values) {
      const userId = requireUser()
      if (values.length === 0) return
      const timestamp = now()
      const changed = await db.transaction('rw', db[table], async () => {
        const next: LocalRow[] = []
        for (const row of values) {
          const existing = visible(await db[table].get(row.id))
          if (existing) next.push(compose(table, existing, ownValues(row), { id: row.id, userId, timestamp, natural: false, revive: false }))
        }
        await db[table].bulkPut(next)
        return next.length > 0
      })
      if (changed) notify(table)
    },

    async remove(table, id, { scrub = {} } = {}) {
      requireUser()
      const timestamp = now()
      const scrubbed = ownValues(scrub)
      delete scrubbed.id
      await db.transaction('rw', db[table], async () => {
        const existing = await db[table].get(id)
        if (!existing) return
        const next: LocalRow = { ...existing, ...scrubbed, deleted_at: timestamp, updated_at: nextTimestamp(timestamp, existing.updated_at), _dirty: PENDING }
        await db[table].put(trackChanges(table, existing, next))
      })
      notify(table)
    },

    async setDeleted(rows, deleted) {
      const userId = requireUser()
      if (rows.length === 0) return
      const timestamp = now()
      const tables = [...new Set(rows.map((row) => row.table))]
      const written = await db.transaction(
        'rw',
        tables.map((table) => db[table]),
        async () => {
          const done: TableName[] = []
          for (const table of tables) {
            const found = await db[table].bulkGet(rows.filter((row) => row.table === table).map((row) => row.id))
            const next = found.flatMap((existing) =>
              existing ? [compose(table, existing, deleted ? { deleted_at: timestamp } : {}, { id: existing.id, userId, timestamp, natural: false, revive: !deleted })] : [],
            )
            if (next.length === 0) continue
            await db[table].bulkPut(next)
            done.push(table)
          }
          return done
        },
      )
      written.forEach(notify)
    },

    async patchKeys(table, id, column, patch) {
      requireUser()
      const timestamp = now()
      const changed = await db.transaction('rw', db[table], async () => {
        const existing = visible(await db[table].get(id))
        if (!existing) return false
        const value = existing[column]
        const current = value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : {}
        const merged = { ...current, ...(typeof patch === 'function' ? patch(current) : patch) }
        const next = Object.fromEntries(Object.entries(merged).filter(([, entry]) => entry !== undefined))
        if (sameValue(current, next)) return false
        await db[table].put(compose(table, existing, { [column]: next }, { id, userId: existing.user_id, timestamp, natural: false, revive: false }))
        return true
      })
      if (changed) notify(table)
    },

    async get(table, id, { deleted = false } = {}) {
      const row = await db[table].get(id)
      return deleted ? row : visible(row)
    },

    async all(table) {
      return cache.all(table)
    },

    async where(table, index, value) {
      return cache.where(table, index, value)
    },

    now: () => clock(),
    userId: () => options.userId(),

    async readDevice(key) {
      return (await db._meta.get(DEVICE_PREFIX + key))?.value
    },

    async writeDevice(key, value) {
      await db._meta.put({ key: DEVICE_PREFIX + key, value })
      notify(DEVICE_TABLE)
    },

    async weatherDay(date) {
      return cache.weather(date)
    },

    async saveWeatherDay(row) {
      await db._weather_days.put(row)
      const dates = await db._weather_days.orderBy('date').primaryKeys()
      if (dates.length > WEATHER_DAYS_KEPT) await db._weather_days.bulkDelete(dates.slice(0, dates.length - WEATHER_DAYS_KEPT))
      notify(WEATHER_TABLE)
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    async pulled(table) {
      const userId = options.userId()
      return userId !== null && (await db._meta.get(tablePulledKey(table)))?.value === userId
    },
  }
}
