import Dexie, { type DBCore, type DBCoreMutateRequest, type DBCoreTable, type Middleware } from 'dexie'
import type { LocalDatabase, WeatherDay } from './db'
import { type LocalRow, TABLES, type TableName } from './tables'

// Tabelat e telefonit në kujtesë (V195). Një ekran si Sot lexon të njëjtën tabelë dhjetëra herë (setet, matjet, programi), dhe
// `filter().toArray()` i Dexie-t kalon një kursor nëpër çdo rresht: me gjashtë javë të dhëna hapja bënte rreth 10 000 hapa, dhe
// numri rritej me çdo javë. Këtu një tabelë lexohet një herë e tërë (`getAll`) dhe mbahet deri te shkrimi i parë mbi të.
//
// Shkrimet i sheh një "middleware" i Dexie-t, poshtë çdo rruge (store-i, sinkronizimi, rikthimi, fshirja e llogarisë), ndaj asnjë
// shkrues nuk duhet ta dijë që kopja ekziston. Shkrimi e heq kopjen menjëherë, dhe kur transaksioni mbaron e kthen me rreshtat e
// shkruar: një set i ruajtur nuk i lexon përsëri mijëra të tjerë. Leximet ndërkohë hapin një transaksion që IndexedDB e nis vetëm
// pasi shkrimi të ketë mbaruar. Brenda një transaksioni të hapur kopja nuk përdoret: ai sheh edhe rreshta që mund të kthehen
// mbrapsht, dhe pritja e një leximi të huaj do ta mbyllte.

interface Entry {
  rows: Promise<LocalRow[]>
  /**
   * Rreshtat sapo leximi mbaron. Vetëm mbi një kopje të mbaruar vihen ndryshimet e një shkrimi: një lexim ende në pritje
   * mund të shohë edhe shkrime që IndexedDB i ka radhitur pas këtij, dhe rreshti i vjetër do t'u vihej atyre sipër.
   */
  ready: LocalRow[] | null
  /** Rreshtat sipas vlerës së një indeksi, të ndërtuar në leximin e parë me të. */
  indexes: Map<string, Promise<Map<unknown, LocalRow[]>>>
}

export interface TableCache {
  /** Rreshtat e pafshirë të tabelës, sipas id-së. Lista është e re në çdo thirrje; rreshtat janë të përbashkët dhe nuk ndryshohen. */
  all(table: TableName): Promise<LocalRow[]>
  /** Rreshtat e pafshirë me këtë vlerë te një kolonë, ose te një indeks i përbërë ("[source+source_id]"). */
  where(table: TableName, index: string, value: unknown): Promise<LocalRow[]>
  /** Temperatura e një dite (`_weather_days`, V127): objektivi i ujit e pyet për çdo ditë të historikut. */
  weather(date: string): Promise<WeatherDay | undefined>
  /** Nis leximin e tabelave para se t'i kërkojë një ekran; një dështim kalon te leximi i ekranit. */
  warm(tables: readonly TableName[]): void
}

const WEATHER = '_weather_days'

const caches = new WeakMap<object, TableCache>()

/** Një çelës i krahasueshëm: vlera vetë, ose teksti i listës së një indeksi të përbërë. Pa vlerë (null) nuk hyn në indeks, si te IndexedDB. */
const indexKey = (value: unknown): unknown => (Array.isArray(value) ? (value.some((part) => part === null || part === undefined) ? undefined : JSON.stringify(value)) : value === null ? undefined : value)

const columnsOf = (index: string) => (index.startsWith('[') ? index.slice(1, -1).split('+') : [index])

/** Në prova rreshtat ngrihen, që një ekran që i ndryshon në vend të kapet; te app-i ngrirja do ta bënte gabimin rrëzim. */
const FREEZE = import.meta.env.MODE === 'test'
function freeze(value: unknown): void {
  if (!value || typeof value !== 'object' || Object.isFrozen(value) || ArrayBuffer.isView(value) || value instanceof ArrayBuffer || value instanceof Blob) return
  Object.freeze(value)
  Object.values(value).forEach(freeze)
}

/** Çfarë shkroi një transaksion në një tabelë, mbi kopjen që kishte tabela para shkrimit të parë të tij. */
interface Pending {
  base: LocalRow[]
  /** Numri i shkrimeve të tabelës kur kopja vlente, plus ato të këtij transaksioni: një shkrim tjetër ndërkohë e bën të pavlefshme. */
  version: number
  /** Rreshti i ri sipas id-së; `null` kur u fshi krejt nga tabela. Bosh (`undefined`) kur ndryshimi nuk dihet rresht për rresht. */
  changes: Map<string, LocalRow | null> | undefined
}

/** Kopja e re: rreshtat e vjetër me ndryshimet, në radhën e id-ve si te IndexedDB. */
function patched(rows: LocalRow[], changes: Map<string, LocalRow | null>): LocalRow[] {
  const rest = new Map(changes)
  const next: LocalRow[] = []
  for (const row of rows) {
    if (!rest.has(row.id)) next.push(row)
    else {
      const changed = rest.get(row.id)
      rest.delete(row.id)
      if (changed && changed.deleted_at === null) next.push(changed)
    }
  }
  const added = [...rest.values()].filter((row): row is LocalRow => row !== null && row.deleted_at === null)
  return added.length ? [...next, ...added].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : next
}

export function installTableCache(db: LocalDatabase): TableCache {
  const known = new Set<string>([...TABLES, WEATHER])
  const entries = new Map<string, Entry>()
  let weather: Promise<Map<string, WeatherDay>> | null = null
  /** Kopjet i përkasin lidhjes së tanishme; false para hapjes së parë dhe pas mbylljes. */
  let connected = false
  const forget = (name: string) => {
    if (name === WEATHER) weather = null
    else entries.delete(name)
  }
  const forgetAll = () => {
    entries.clear()
    weather = null
  }

  const checkConnection = () => {
    if (!connected || db.isOpen()) return
    forgetAll()
    connected = false
  }

  // Shkrimet: numri i tyre për çdo tabelë, dhe çfarë ka bërë çdo transaksion i hapur.
  const versions = new Map<string, number>()
  const open = new WeakMap<IDBTransaction, Map<string, Pending | null>>()

  /** Para një shkrimi: kopja hiqet, dhe mbahet mënjanë që transaksioni ta kthejë me ndryshimet e tij. */
  function begin(name: string, trans: IDBTransaction): Pending | null {
    const version = (versions.get(name) ?? 0) + 1
    versions.set(name, version)
    let writes = open.get(trans)
    if (!writes) {
      open.set(trans, (writes = new Map()))
      const all = writes
      // Para Dexie-t, që premtimi i shkrimit (dhe leximi pas tij) ta gjejë kopjen e re. Dexie e ka vënë `oncomplete` kur krijoi
      // transaksionin; një dëgjues i shtuar tani thirret pas tij, edhe me `capture`: te Chrome çdo shkrim e lexonte përsëri tërë
      // tabelën (fake-indexeddb i provave e respekton `capture`, ndaj atje nuk dukej; prova: `tools/live-check/table-cache.mjs`).
      const { oncomplete } = trans
      trans.oncomplete = function (event) {
        commit(all)
        return oncomplete?.call(this, event)
      }
    }
    const known = writes.get(name)
    const base = entries.get(name)?.ready
    const pending = known !== undefined ? known : base ? { base, version, changes: new Map<string, LocalRow | null>() } : null
    if (pending) pending.version = version === pending.version || version === pending.version + 1 ? version : -1
    writes.set(name, pending)
    forget(name)
    return pending
  }

  function record(pending: Pending, request: DBCoreMutateRequest, failed: boolean) {
    const { changes } = pending
    if (!changes) return
    if (failed || request.type === 'deleteRange') pending.changes = undefined
    else if (request.type === 'delete') for (const key of request.keys) changes.set(String(key), null)
    // IndexedDB ruan një kopje të rreshtit; thirrësi mund ta ndryshojë të vetin më pas.
    else for (const row of request.values as LocalRow[]) changes.set(row.id, structuredClone(row))
  }

  function commit(writes: Map<string, Pending | null>) {
    if (!connected || !db.isOpen()) return
    for (const [name, pending] of writes) {
      const changes = pending?.changes
      // Një kopje e lexuar ndërkohë ka pritur mbarimin e këtij shkrimi, ndaj vlen edhe pa ndryshimet.
      if (!pending || !changes || pending.version !== versions.get(name) || entries.has(name)) continue
      const rows = patched(pending.base, changes)
      if (FREEZE) rows.forEach(freeze)
      entries.set(name, { rows: Promise.resolve(rows), ready: rows, indexes: new Map() })
    }
  }

  function keep(name: string, rows: Promise<LocalRow[]>): Entry {
    const created: Entry = { rows, ready: null, indexes: new Map() }
    entries.set(name, created)
    rows.then(
      (list) => (created.ready = list),
      // Një lexim i dështuar nuk mbahet: tjetri e provon përsëri.
      () => {
        if (entries.get(name) === created) entries.delete(name)
      },
    )
    return created
  }

  const middleware: Middleware<DBCore> = {
    stack: 'dbcore',
    name: 'vrull-tabelat-ne-kujtese',
    create(down) {
      // Një bazë e hapur përsëri (pas fshirjes ose një versioni të ri) nis pa kopje. Leximet që e hapën vetë bazën e presin
      // hapjen, ndaj ato mbeten: përndryshe çdo pyetje e nisjes do ta lexonte tabelën më vete.
      if (connected) forgetAll()
      connected = true
      return {
        ...down,
        table(name): DBCoreTable {
          const table = down.table(name)
          if (!known.has(name)) return table
          return {
            ...table,
            async mutate(request) {
              const pending = begin(name, request.trans as IDBTransaction)
              const response = await table.mutate(request)
              if (pending) record(pending, request, response.numFailures > 0)
              return response
            },
          }
        },
      }
    },
  }
  db.use(middleware)

  function entry(table: TableName): Entry {
    checkConnection()
    const existing = entries.get(table)
    if (existing) return existing
    const version = versions.get(table)
    const created = keep(
      table,
      db[table].toArray().then((all) => {
        const visible = all.filter((row) => row.deleted_at === null)
        if (FREEZE) visible.forEach(freeze)
        return visible
      }),
    )
    // Dexie mund ta nisë një shkrim që po priste brenda vetë `toArray`: ai nuk gjeti kopje për të hequr, dhe ky lexim është
    // më i vjetër se ai. Kush pyeti e merr; kopja nuk mbahet.
    if (versions.get(table) !== version) entries.delete(table)
    return created
  }

  const cache: TableCache = {
    async all(table) {
      if (Dexie.currentTransaction) return db[table].filter((row) => row.deleted_at === null).toArray()
      return [...(await entry(table).rows)]
    },
    async where(table, index, value) {
      if (Dexie.currentTransaction) {
        return db[table]
          .where(index)
          .equals(value as never)
          .filter((row) => row.deleted_at === null)
          .toArray()
      }
      const current = entry(table)
      let grouped = current.indexes.get(index)
      if (!grouped) {
        const columns = columnsOf(index)
        grouped = current.rows.then((rows) => {
          const groups = new Map<unknown, LocalRow[]>()
          for (const row of rows) {
            const key = indexKey(columns.length === 1 ? row[columns[0]!] : columns.map((column) => row[column]))
            if (key === undefined) continue
            const group = groups.get(key)
            if (group) group.push(row)
            else groups.set(key, [row])
          }
          return groups
        })
        current.indexes.set(index, grouped)
        grouped.catch(() => {})
      }
      return [...((await grouped).get(indexKey(value)) ?? [])]
    },
    async weather(date) {
      if (Dexie.currentTransaction) return db._weather_days.get(date)
      checkConnection()
      if (!weather) {
        const reading = db._weather_days.toArray().then((days) => new Map(days.map((day) => [day.date, day])))
        weather = reading
        reading.catch(() => {
          if (weather === reading) weather = null
        })
      }
      return (await weather).get(date)
    },
    warm(tables) {
      for (const table of tables) entry(table)
    },
  }
  caches.set(db, cache)
  return cache
}

export function tableCache(db: LocalDatabase): TableCache {
  return caches.get(db) ?? installTableCache(db)
}
