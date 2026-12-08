import type { LocalDatabase, MusicTrack } from '@/data/db'
import type { LocalMusicBridge, LocalTrack } from './types'

// Lista e "Muzikës sime" (V137): vetëm në telefon (Dexie `_music_tracks`), pa sinkronizim dhe pa eksport. Skedarët
// mbeten ku janë; këtu vetëm lidhja me leje të qëndrueshme dhe etiketat. Pa UI.

export type Changed = () => void

export interface MusicLibrary {
  /** Këngët sipas radhës. */
  list(): Promise<MusicTrack[]>
  /** Shton pa dyfishim sipas `uri` në fund të listës; kthen vetëm të rejat. */
  add(tracks: LocalTrack[]): Promise<MusicTrack[]>
  /** Heq këngët dhe lë lejet e skedarëve (që "Zhbëj" t'i kthejë me leje); kthen rreshtat e hequr. */
  remove(uris: string[]): Promise<MusicTrack[]>
  /** Liron lejet e skedarëve të hequr, kur "Zhbëj" skadon ose faqja mbyllet; ato që u kthyen te lista mbeten. */
  release(uris: string[]): Promise<void>
  /** Kthen rreshtat e hequr në vendet e tyre (Zhbëj); lejet ishin lënë, ndaj skedarët hapen si më parë. */
  restore(tracks: MusicTrack[]): Promise<void>
  setMissing(uri: string, missing: boolean): Promise<void>
  /** Pyet plugin-in cilët skedarë nuk hapen më dhe shënon `missing` (edhe e heq kur skedari u kthye). */
  checkFiles(): Promise<void>
  /** Heq gjithë listën dhe lë lejet (fshirja e llogarisë). */
  clear(): Promise<void>
  count(): Promise<number>
  /** Njofton kur lista ndryshon; kthen funksionin që ndalon. */
  subscribe(listener: Changed): () => void
}

export function createMusicLibrary(getDb: () => Promise<LocalDatabase>, bridge: Pick<LocalMusicBridge, 'available' | 'checkFiles' | 'releaseFiles'>, now: () => Date = () => new Date()): MusicLibrary {
  const listeners = new Set<Changed>()
  const changed = () => listeners.forEach((listener) => listener())
  const table = async () => (await getDb())._music_tracks

  async function list() {
    return (await table()).orderBy('order').toArray()
  }

  return {
    list,
    async add(tracks) {
      const rows = await table()
      const known = new Set((await rows.toArray()).map((row) => row.uri))
      const last = (await rows.orderBy('order').last())?.order ?? -1
      const added: MusicTrack[] = []
      for (const track of tracks) {
        if (known.has(track.uri)) continue
        known.add(track.uri)
        added.push({
          uri: track.uri,
          title: track.title,
          artist: track.artist,
          durationMs: track.durationMs,
          order: last + 1 + added.length,
          addedAt: now().toISOString(),
          missing: track.missing ?? false,
        })
      }
      if (added.length) {
        await rows.bulkPut(added)
        changed()
      }
      return added
    },
    async remove(uris) {
      const rows = await table()
      const removed = (await rows.bulkGet(uris)).filter((row): row is MusicTrack => row !== undefined)
      if (removed.length === 0) return []
      await rows.bulkDelete(removed.map((row) => row.uri))
      // Rreshtat e mbetur marrin radhë të vazhdueshme.
      const rest = await rows.orderBy('order').toArray()
      await rows.bulkPut(rest.map((row, order) => ({ ...row, order })))
      changed()
      return removed
    },
    async release(uris) {
      if (!bridge.available() || uris.length === 0) return
      const back = new Set((await (await table()).bulkGet(uris)).flatMap((row) => (row ? [row.uri] : [])))
      const free = uris.filter((uri) => !back.has(uri))
      if (free.length) await bridge.releaseFiles({ uris: free }).catch(() => undefined)
    },
    async restore(tracks) {
      const rows = await table()
      const ordered = await rows.orderBy('order').toArray()
      const known = new Set(ordered.map((row) => row.uri))
      // Çdo këngë futet te vendi i vet i vjetër (nga e para te e fundit), që radha të kthehet si ishte.
      for (const track of [...tracks].sort((a, b) => a.order - b.order)) {
        if (known.has(track.uri)) continue
        ordered.splice(Math.min(track.order, ordered.length), 0, track)
      }
      await rows.bulkPut(ordered.map((row, order) => ({ ...row, order })))
      changed()
    },
    async setMissing(uri, missing) {
      const rows = await table()
      const row = await rows.get(uri)
      if (!row || row.missing === missing) return
      await rows.put({ ...row, missing })
      changed()
    },
    async checkFiles() {
      if (!bridge.available()) return
      const rows = await list()
      if (rows.length === 0) return
      const { missing } = await bridge.checkFiles({ uris: rows.map((row) => row.uri) })
      const gone = new Set(missing)
      const updates = rows.filter((row) => row.missing !== gone.has(row.uri)).map((row) => ({ ...row, missing: gone.has(row.uri) }))
      if (updates.length === 0) return
      await (await table()).bulkPut(updates)
      changed()
    },
    async clear() {
      await (await table()).clear()
      changed()
    },
    count: async () => (await table()).count(),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
