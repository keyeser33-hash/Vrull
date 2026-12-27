import { HEALTH_CONSENT_KEY } from '@/health/consent'
import { DRAFT_KEY as DISH_DRAFT_KEY } from './dish-draft'
import { safeStorage } from '@/lib/safe-storage'
import type { LocalMusicBridge } from '@/music-local/types'
import { localMusicPlugin } from '@/music-local/native'
import type { WatchPlugin } from '@/watch/plugin'
import { watchPlugin } from '@/watch/native'
import type { LocalDatabase } from './db'
import { NetworkError } from './sync'
import { FEEDBACK_DRAFT_KEY } from './feedback'
import { TABLES } from './tables'

// Fshirja e llogarisë (V113, SPEC §0.3l). Rendi: kontrolli i funksionit SQL (`check_only`), skedarët e Storage-it, pastaj
// funksioni SQL `delete_my_account()`, pastaj baza lokale dhe dalja. Kërkon internet; llogaria e adminit nuk fshihet. Remote-i injektohet (`createAccountRemote`).

export const ACCOUNT_BUCKETS = ['progress-photos', 'form-videos'] as const
export type AccountBucket = (typeof ACCOUNT_BUCKETS)[number]

export interface StorageEntry {
  name: string
  /** Dosje (nuk ka skedar brenda emrit), jo skedar. */
  folder: boolean
}

export interface AccountRemote {
  /** Çdo hyrje e dosjes (të gjitha faqet). */
  list(bucket: AccountBucket, folder: string): Promise<StorageEntry[]>
  remove(bucket: AccountBucket, paths: string[]): Promise<void>
  /** `rpc('delete_my_account')`; hedh gabimin e serverit (mesazhi 'admin_account' për adminin). */
  deleteMyAccount(): Promise<void>
  /** I njëjti funksion me `check_only`: vetëm kontrollet (hyrja, admini), pa fshirë; hedh të njëjtat gabime. */
  checkDeleteMyAccount(): Promise<void>
}

export type DeleteAccountResult = { ok: true } | { ok: false; error: 'offline' | 'unreachable' | 'signed_out' | 'admin' | 'failed' }

const PAGE = 100

/** Pjesa e `supabase` që duhet: Storage dhe `rpc` (lidhet te app-data.ts). */
export interface SupabaseLike {
  storage: {
    from(bucket: string): {
      list(path: string, options: { limit: number; offset: number }): Promise<{ data: { name: string; id: string | null }[] | null; error: { message: string } | null }>
      remove(paths: string[]): Promise<{ error: { message: string } | null }>
    }
  }
  rpc(name: 'delete_my_account', args: { check_only: boolean }): PromiseLike<{ error: { message: string } | null; status?: number }>
}

export function createAccountRemote(client: SupabaseLike): AccountRemote {
  return {
    async list(bucket, folder) {
      const entries: StorageEntry[] = []
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await client.storage.from(bucket).list(folder, { limit: PAGE, offset })
        if (error) throw new Error(error.message)
        const page = data ?? []
        entries.push(...page.map((item) => ({ name: item.name, folder: item.id === null })))
        if (page.length < PAGE) return entries
      }
    },
    async remove(bucket, paths) {
      const { error } = await client.storage.from(bucket).remove(paths)
      if (error) throw new Error(error.message)
    },
    async deleteMyAccount() {
      const { error } = await client.rpc('delete_my_account', { check_only: false })
      if (error) throw new Error(error.message)
    },
    async checkDeleteMyAccount() {
      const { error, status } = await client.rpc('delete_my_account', { check_only: true })
      if (!error) return
      throw status === 0 || (status ?? 0) >= 500 ? new NetworkError(error.message) : new Error(error.message)
    },
  }
}

async function filesUnder(remote: AccountRemote, bucket: AccountBucket, folder: string): Promise<string[]> {
  const paths: string[] = []
  for (const entry of await remote.list(bucket, folder)) {
    const path = `${folder}/${entry.name}`
    if (entry.folder) paths.push(...(await filesUnder(remote, bucket, path)))
    else paths.push(path)
  }
  return paths
}

export async function deleteAccount(
  remote: AccountRemote,
  options: { userId: string; isAdmin: boolean; wipeLocal: () => Promise<void>; online?: boolean },
): Promise<DeleteAccountResult> {
  // Admini nuk fshihet nga app-i: thuhet para çdo hapi, që asgjë të mos preket.
  if (options.isAdmin) return { ok: false, error: 'admin' }
  if (!(options.online ?? navigator.onLine)) return { ok: false, error: 'offline' }
  let checked = false
  try {
    // Kontrolli para skedarëve: një sesion admini pa shenjën, ose funksioni që mungon te serveri, ndalin këtu,
    // pa i fshirë fotot e një llogarie që mbetet.
    await remote.checkDeleteMyAccount()
    checked = true
    for (const bucket of ACCOUNT_BUCKETS) {
      const paths = await filesUnder(remote, bucket, options.userId)
      if (paths.length) await remote.remove(bucket, paths)
    }
    await remote.deleteMyAccount()
  } catch (error) {
    // Vetëm para skedarëve: pas tyre diçka mund të jetë fshirë, dhe këtë e thotë "failed".
    if (!checked && error instanceof NetworkError) return { ok: false, error: 'unreachable' }
    // Funksioni refuzon adminin edhe kur sesioni nuk e tregonte (sesion i vjetër).
    return { ok: false, error: error instanceof Error && /admin_account/.test(error.message) ? 'admin' : 'failed' }
  }
  // Serveri e ka fshirë llogarinë: nga këtu e tutje gabimet lokale nuk e kthejnë "dështim".
  await options.wipeLocal()
  return { ok: true }
}

/**
 * Pastron të gjitha të dhënat lokale të llogarisë: tabelat e sinkronizuara, `_meta`, skedarët e fotove dhe videove. `replace` shkruan
 * të dhënat që i zëvendësojnë brenda të njëjtit transaksion: kur ai dështon, asgjë nuk është fshirë.
 */
async function clearLocalData(db: LocalDatabase, watch: WatchPlugin | null = watchPlugin(), music: LocalMusicBridge | null = localMusicPlugin(), replace?: () => Promise<void>): Promise<void> {
  // Muzika ime (V137): lista jeton vetëm në telefon; luajtësi ndalet dhe lejet e qëndrueshme lirohen të gjitha.
  const tables = [...TABLES.map((table) => db[table]), db._meta, db._photo_files, db._video_files, db._health_days, db._weather_days, db._session_hr, db._music_tracks]
  await db.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear()
    await replace?.()
  })
  // Mostrat e zemrës dhe versioni i orës jetojnë te SharedPreferences të telefonit (`vrull_hr`, `vrull_watch`); në web nuk ka plugin.
  try {
    await watch?.clearAll()
  } catch (error) {
    console.warn('Pastrimi i orës', error)
  }
  try {
    await music?.stop()
    // Çdo leje e qëndrueshme, edhe ato të dosjeve, jo vetëm të skedarëve që dihen.
    await music?.releaseAll()
  } catch (error) {
    console.warn('Pastrimi i muzikës', error)
  }
}

/** Pastron të gjitha të dhënat lokale; pastaj del. */
export async function wipeLocalData(db: LocalDatabase, signOut: () => Promise<void>, watch: WatchPlugin | null = watchPlugin(), music: LocalMusicBridge | null = localMusicPlugin()): Promise<void> {
  await clearLocalData(db, watch, music)
  await signOut()
}

/** Të dhënat lokale janë të një llogarie tjetër: pronari (`sync.pulledFor()`) është i njohur dhe nuk është përdoruesi i hyrë. */
export const otherOwner = (previousOwner: string | null, userId: string | null) => previousOwner !== null && userId !== null && previousOwner !== userId

/**
 * Telefon i përbashkët: dalja nuk fshin të dhënat, ndaj kur hyn një llogari tjetër nga pronari i tyre (`previousOwner`,
 * `sync.pulledFor()`), baza lokale dhe kopjet e llogarisë në localStorage pastrohen para sinkronizimit të parë, pa dalë nga
 * llogaria e re. Me të njëjtin pronar, ose pronar të panjohur (null), asgjë s'preket. True kur pastroi.
 */
export async function adoptAccount(
  db: LocalDatabase,
  options: { previousOwner: string | null; userId: string | null; storage?: Pick<Storage, 'removeItem'>; watch?: WatchPlugin | null; music?: LocalMusicBridge | null; replace?: () => Promise<void> },
): Promise<boolean> {
  if (!otherOwner(options.previousOwner, options.userId)) return false
  await clearLocalData(db, options.watch, options.music, options.replace)
  clearAccountPhoneKeys(options.storage)
  return true
}

/**
 * Kopjet e llogarisë në localStorage, jashtë bazës lokale: fotoja e profilit, kartat e miqve, shporta, lista e blerjeve,
 * teksti i kutisë së AI-së, drafti i gatimit, njësia e peshës dhe pëlqimi për Health Connect (`health/consent.ts`: i përket llogarisë që shtypi "Lidhe"). Pas fshirjes hiqen, që një llogari e re në të njëjtin telefon të mos i shohë.
 * Parapëlqimet e telefonit (tema, gjuha, sfondi) mbeten.
 */
export const ACCOUNT_PHONE_KEYS = ['vrull.avatar', 'vrull.profile.name', 'vrull.friends.cards', 'vrull.friends.readAt', 'vrull.friends.challenge', 'vrull.basket', 'vrull.shopping.checked', 'vrull.box.text', 'th-weight-unit', FEEDBACK_DRAFT_KEY, HEALTH_CONSENT_KEY, DISH_DRAFT_KEY] as const

export function clearAccountPhoneKeys(storage: Pick<Storage, 'removeItem'> = safeStorage) {
  for (const key of ACCOUNT_PHONE_KEYS) storage.removeItem(key)
}

// Hyrja pas fshirjes thotë "Llogaria u fshi": shenja jeton te localStorage, sepse `_meta` pastrohet bashkë me gjithçka.
const DELETED_NOTICE_KEY = 'th-account-deleted'

export function markAccountDeleted() {
  try {
    window.localStorage.setItem(DELETED_NOTICE_KEY, '1')
  } catch {
    // Pa localStorage hyrja thjesht nuk e thotë.
  }
}

/** Kthen true një herë pas fshirjes dhe e heq shenjën. */
export function takeAccountDeletedNotice(): boolean {
  try {
    const shown = window.localStorage.getItem(DELETED_NOTICE_KEY) === '1'
    if (shown) window.localStorage.removeItem(DELETED_NOTICE_KEY)
    return shown
  } catch {
    return false
  }
}
