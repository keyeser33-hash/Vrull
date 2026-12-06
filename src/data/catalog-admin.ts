import type { SupabaseClient } from '@supabase/supabase-js'
import { CATALOG_SERVER_COLUMNS, type CatalogDraftRow, type CatalogServerData, type CatalogServerRow } from '@/catalog/server-row'

// Admini i Listës së Vrullit (V135, V136, SPEC §0.3p): draftet, të publikuarat, publikimi dhe fotot e pjatave.
// Vetëm me internet dhe vetëm për Adminin (RLS e shkruan serveri). `CatalogAdminRemote` injektohet: `app-data.ts` e lidh me
// Supabase-in (`createSupabaseCatalogAdminRemote`), provat me një kopje në kujtesë.

export interface ListVersion {
  version: number
  publishedAt: string
  notes: string | null
}

export type DraftStatus = 'draft' | 'gati'

export interface CatalogAdminRemote {
  listDrafts(): Promise<CatalogDraftRow[]>
  getDraft(id: string): Promise<CatalogDraftRow | null>
  saveDraft(id: string, data: CatalogServerData, status: DraftStatus): Promise<void>
  setStatus(id: string, status: DraftStatus): Promise<void>
  deleteDraft(id: string): Promise<void>
  /** Rreshtat e fundit të `food_catalog` (më të rejat të parat). */
  recentPublished(limit: number): Promise<CatalogServerRow[]>
  getPublished(id: string): Promise<CatalogServerRow | null>
  latestVersion(): Promise<ListVersion | null>
  /** Kthen versionin e ri; hedh `not_admin`, `nothing_ready` ose një gabim tjetër. */
  publish(notes: string | null): Promise<number>
  uploadPhoto(path: string, data: ArrayBuffer): Promise<void>
  /** Fshin një skedar të ngarkuar (kur ruajtja e draftit dështon pas ngarkimit). */
  removePhoto(path: string): Promise<void>
  signedUrl(path: string): Promise<string | null>
}

export type AdminError = 'offline' | 'forbidden' | 'failed'
export type AdminResult<T> = { ok: true; value: T } | { ok: false; error: AdminError }
export type PublishError = 'not_admin' | 'nothing_ready' | 'offline' | 'failed'
/** `code` dhe `detail` vijnë nga Postgres kur funksioni dështon (p.sh. `23514`, "…violates check constraint…" me rreshtin që dështoi). */
export type PublishResult = { ok: true; version: number } | { ok: false; error: PublishError; code?: string; detail?: string }

/** Gabimi i serverit me kodin dhe mesazhin e Postgres-it (pa to mbetet vetëm kodi si mesazh). */
export class CatalogRemoteError extends Error {
  code: string | null
  detail: string | null
  constructor(message: string, code: string | null, detail: string | null) {
    super(message)
    this.code = code
    this.detail = detail
  }
}

/** ID e draftit "gati" që del te teksti i gabimit të Postgres-it (rreshti që dështoi), ose null. */
export function culpritOf(ids: readonly string[], detail: string | null | undefined): string | null {
  if (!detail) return null
  return ids.find((id) => detail.includes(id)) ?? null
}

export const RECENT_PUBLISHED = 200
export const NOTES_MAX = 500

/** Rreshti i publikuar si fushat e draftit (pa ID, statusin, versionin dhe orën). */
export function dataFromRow(row: CatalogServerRow): CatalogServerData {
  const { id: _id, status: _status, list_version: _version, updated_at: _updated, ...data } = row
  return data
}

export interface CatalogAdmin {
  overview(): Promise<AdminResult<{ drafts: CatalogDraftRow[]; published: CatalogServerRow[]; latest: ListVersion | null }>>
  draft(id: string): Promise<AdminResult<CatalogDraftRow | null>>
  published(id: string): Promise<AdminResult<CatalogServerRow | null>>
  save(id: string, data: CatalogServerData, status: DraftStatus): Promise<AdminResult<null>>
  setStatus(id: string, status: DraftStatus): Promise<AdminResult<null>>
  remove(id: string): Promise<AdminResult<null>>
  publish(notes: string): Promise<PublishResult>
  uploadPhoto(path: string, data: ArrayBuffer): Promise<AdminResult<null>>
  removePhoto(path: string): Promise<AdminResult<null>>
  photoUrl(path: string): Promise<string | null>
}

const errorOf = (error: unknown): AdminError => (error instanceof Error && (error.message === 'forbidden' || error.message === 'not_admin') ? 'forbidden' : 'failed')

export function createCatalogAdmin(remote: CatalogAdminRemote, online: () => boolean): CatalogAdmin {
  async function run<T>(work: () => Promise<T>): Promise<AdminResult<T>> {
    if (!online()) return { ok: false, error: 'offline' }
    try {
      return { ok: true, value: await work() }
    } catch (error) {
      return { ok: false, error: errorOf(error) }
    }
  }
  const none = () => null
  return {
    overview: () =>
      run(async () => {
        const [drafts, published, latest] = await Promise.all([remote.listDrafts(), remote.recentPublished(RECENT_PUBLISHED), remote.latestVersion()])
        return { drafts, published, latest }
      }),
    draft: (id) => run(() => remote.getDraft(id)),
    published: (id) => run(() => remote.getPublished(id)),
    save: (id, data, status) => run(() => remote.saveDraft(id, data, status).then(none)),
    setStatus: (id, status) => run(() => remote.setStatus(id, status).then(none)),
    remove: (id) => run(() => remote.deleteDraft(id).then(none)),
    async publish(notes) {
      if (!online()) return { ok: false, error: 'offline' }
      try {
        const text = notes.trim().slice(0, NOTES_MAX)
        return { ok: true, version: await remote.publish(text === '' ? null : text) }
      } catch (error) {
        const message = error instanceof Error ? error.message : ''
        if (message === 'not_admin') return { ok: false, error: 'not_admin' }
        if (message === 'nothing_ready') return { ok: false, error: 'nothing_ready' }
        if (error instanceof CatalogRemoteError) return { ok: false, error: 'failed', ...(error.code ? { code: error.code } : {}), ...(error.detail ? { detail: error.detail } : {}) }
        return { ok: false, error: 'failed' }
      }
    },
    uploadPhoto: (path, data) => run(() => remote.uploadPhoto(path, data).then(none)),
    removePhoto: (path) => run(() => remote.removePhoto(path).then(none)),
    async photoUrl(path) {
      if (!online()) return null
      try {
        return await remote.signedUrl(path)
      } catch {
        return null
      }
    },
  }
}

/** Zbatimi me Supabase: tabelat `food_catalog_drafts`, `food_catalog`, `food_catalog_versions`, funksioni dhe kova `food-photos`. */
export function createSupabaseCatalogAdminRemote(client: SupabaseClient): CatalogAdminRemote {
  const fail = (error: { code?: string; message?: string; details?: string }): never => {
    // 42501 = jo Admin (RLS ose funksioni); `nothing_ready` vjen te mesazhi i përjashtimit të funksionit.
    if (error.code === '42501') throw new Error('not_admin')
    if (error.message?.includes('nothing_ready')) throw new Error('nothing_ready')
    throw new CatalogRemoteError(error.code ?? 'failed', error.code ?? null, [error.message, error.details].filter(Boolean).join(' · ') || null)
  }
  return {
    async listDrafts() {
      const { data, error } = await client.from('food_catalog_drafts').select('id, data, status, created_at, updated_at').order('updated_at', { ascending: false })
      if (error) fail(error)
      return (data ?? []) as CatalogDraftRow[]
    },
    async getDraft(id) {
      const { data, error } = await client.from('food_catalog_drafts').select('id, data, status, created_at, updated_at').eq('id', id).maybeSingle()
      if (error) fail(error)
      return (data as CatalogDraftRow | null) ?? null
    },
    async saveDraft(id, data, status) {
      const { error } = await client.from('food_catalog_drafts').upsert({ id, data, status, updated_at: new Date().toISOString() })
      if (error) fail(error)
    },
    async setStatus(id, status) {
      const { error } = await client.from('food_catalog_drafts').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
      if (error) fail(error)
    },
    async deleteDraft(id) {
      const { error } = await client.from('food_catalog_drafts').delete().eq('id', id)
      if (error) fail(error)
    },
    async recentPublished(limit) {
      const { data, error } = await client
        .from('food_catalog')
        .select(CATALOG_SERVER_COLUMNS)
        .eq('status', 'publikuar')
        .gt('list_version', 1)
        .order('list_version', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(limit)
      if (error) fail(error)
      return (data ?? []) as unknown as CatalogServerRow[]
    },
    async getPublished(id) {
      const { data, error } = await client.from('food_catalog').select(CATALOG_SERVER_COLUMNS).eq('id', id).maybeSingle()
      if (error) fail(error)
      return (data as unknown as CatalogServerRow | null) ?? null
    },
    async latestVersion() {
      const { data, error } = await client.from('food_catalog_versions').select('version, published_at, notes').order('version', { ascending: false }).limit(1).maybeSingle()
      if (error) fail(error)
      const row = data as { version: number; published_at: string; notes: string | null } | null
      return row ? { version: row.version, publishedAt: row.published_at, notes: row.notes } : null
    },
    async publish(notes) {
      const { data, error } = await client.rpc('publish_food_catalog', { notes })
      if (error) fail(error)
      return Number(data)
    },
    async uploadPhoto(path, data) {
      const { error } = await client.storage.from('food-photos').upload(path, new Blob([data], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: true })
      if (error) throw new Error('failed')
    },
    async removePhoto(path) {
      const { error } = await client.storage.from('food-photos').remove([path])
      if (error) throw new Error('failed')
    },
    async signedUrl(path) {
      const { data, error } = await client.storage.from('food-photos').createSignedUrl(path, 3600)
      return error ? null : (data?.signedUrl ?? null)
    },
  }
}
