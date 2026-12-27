import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { type DependencyList, useEffect, useState, useSyncExternalStore } from 'react'
import { createAuth } from './auth'
import { createDatabase } from './db'
import { decidePhase } from './phase'
import { createSupabaseRemote } from './remote-supabase'
import { createSyncScheduler } from './scheduler'
import { createLocalStore, DEVICE_TABLE, WEATHER_TABLE } from './store'
import { createCardRefresher, syncChangedData } from './card-refresh'
import { cleanName } from '@/friends/card'
import { readHealth } from '@/health/connection'
import { refreshHealthDays } from '@/health/days'
import { HealthConnect } from '@/health/plugin'
import { registerHealthDays } from '@/health/store'
import { readProfile } from './profile'
import { settingsRow } from './settings-row'
import { adoptSavedProfile } from './profile-card'
import type { FeedbackRemote } from './feedback'
import { cachedMyName, type FriendsRemote, myCardPayload, type RedeemProblem } from './friends'
import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SESSION_KEY, SUPABASE_URL } from './supabase'
import { functionAnswer } from './function-answer'
import { createServerGate, followSync, serverDown } from './server-state'
// Pjesët e AI-së ngarkohen kur përdoren (F6): analizuesit e përgjigjeve nuk i duhen nisjes së app-it.
import type { ImportRemote } from './pdf-import'
import type { LabelRemote } from './supplement-label'
import type { BoxRemote } from './ai-box'
import type { ExplainRemote } from './exercise-explain'
import { type AdminRemote, adminResultFrom } from './ai-admin'
import { createCatalogAdmin, createSupabaseCatalogAdminRemote } from './catalog-admin'
import { createSync } from './sync'
import { PENDING, REJECTED, TABLES, type TableName } from './tables'
import { currentI18n, language } from '@/i18n'
import { planReminders, staleKeys } from '@/reminders/plan'
import { profilePhone } from '@/lib/profile-phone'
import { nativeReminderQueue, scheduleReminders } from '@/lib/reminders-native'
import { DEFAULT_WEIGHT_UNIT, weightUnit } from '@/lib/weight-unit'
import { localDate } from '@/lib/calendar'
import { muteIgnored, reminderInput } from './reminders'
import { appliedLog, applyReminderActions } from './reminder-actions'
import { adoptSavedLanguage } from './language'
import { upgradeCatalogPortions } from './catalog-copies'
import { recalculateDishes, refreshCatalogCopies } from './foods'
import { adoptSavedBackground } from './background'
import { adoptSavedWeightUnit } from './weight-unit'
import { addPhoto, type Pose, photoData, type PhotoRef, type PhotoRemote, photoTimeline, removePhoto, uploadPendingPhotos } from './photos'
import { addFormVideo, type FormVideoRef, formVideoData, type NewFormVideo, removeFormVideo, syncFormVideoFiles, type VideoRemote } from './form-videos'
import { ensureSupplements } from './supplements'
import { usdaFromJson } from '@/nutrition/usda'
import type { ExternalFood } from '@/nutrition/off'
import { upgradeHeldExercises, upgradeShortcutToSize } from './training'
import { type CachedCheck, createUpdater, type UpdateState } from '@/update/updater'
import { watchUpdates } from '@/update/watch'
import { createGithubReleases } from '@/update/github-releases'
import { createReleaseSources } from '@/update/sources'
import { safeStorage } from '@/lib/safe-storage'
import { adoptAccount, clearAccountPhoneKeys, createAccountRemote, type DeleteAccountResult, deleteAccount, markAccountDeleted, otherOwner, type SupabaseLike, wipeLocalData } from './account'
import type { ExportFile } from './export'
import { type RestoreResult, restoreExport } from './restore'
import { createReleaseRemote } from './releases'
import { nativeUpdater } from '@/lib/app-updater-native'
import { healthPlugin } from '@/health/native'
import { writeTrainingToHealth } from '@/health/training-writer'
import { onTrainingSaved } from './training-saved'
import { pullCatalogUpdates, type CatalogUpdatesRemote } from './catalog-updates'
import { tableCache } from './table-cache'
import { catalogCursorFilter } from '@/catalog/cursor'
import { catalogFiles, catalogMeta } from '@/catalog/files'
import { notifyCatalogUpdated } from '@/catalog/updated'
import { CATALOG_SERVER_COLUMNS, type CatalogServerRow } from '@/catalog/server-row'
import { watchPlugin } from '@/watch/native'
import { notifySessionHr, registerSessionHr, saveSessionHeart } from '@/watch/store'

// Të dhënat e app-it: sesioni, një bazë lokale, një store për shkrimet, një sinkronizim me
// Supabase. Ekranet lexojnë dhe shkruajnë vetëm përmes `store`; asnjë ekran nuk pret rrjetin.

const events = new EventTarget()

export const db = createDatabase()

// Tabelat që i duhen Sot, me ato të programit përpara: nisin të lexohen bashkë sapo dihet që app-i hapet (V195), jo njëra pas
// tjetrës sipas radhës së ekranit. Para kësaj do ta vononin vetë kornizën.
const FIRST_SCREEN = [
  'programs',
  'program_blocks',
  'program_days',
  'program_slots',
  'slot_prescriptions',
  'program_state',
  'exercises',
  'workout_sessions',
  'set_logs',
  'body_measurements',
  'nutrition_targets',
  'foods',
  'diary_entries',
  'supplements',
  'supplement_logs',
  'water_logs',
] as const satisfies readonly TableName[]

// Pronari në telefon hap app-in pa server (V162); sinkronizimi niset vetëm me sesion (V163).
export const auth = createAuth(supabase.auth, { sessionKey: SUPABASE_SESSION_KEY, localOwner })
const userId = () => auth.getState().userId

export const store = createLocalStore(db, { userId })
export const sync = createSync({ db, remote: createSupabaseRemote(supabase), userId, session: () => auth.session() })

/** Pronari i të dhënave lokale me hapat e parë të mbaruar: një telefon që vjen nga 0.53 dhe e ka humbur sesionin (V162). */
async function localOwner(): Promise<string | null> {
  const owner = await sync.pulledFor()
  return owner && (await db.user_settings.toArray()).some((row) => row.user_id === owner && row.deleted_at === null && Boolean(row.onboarded_at)) ? owner : null
}

/**
 * Leximet dhe shkrimet drejt te Supabase, jashtë sinkronizimit, vetëm me sesion (V163): pa të kërkesa do të shkonte me
 * çelësin publik, dhe një listë bosh nga serveri do të mbishkruante kopjen e telefonit.
 */
function withSession<Remote extends object>(remote: Remote, open: readonly (keyof Remote)[] = []): Remote {
  const guarded = Object.entries(remote).map(([name, call]) => [
    name,
    open.includes(name as keyof Remote)
      ? call
      : async (...args: unknown[]) => {
          // Pa internet porta kthen "jo" menjëherë (V225i): pa të, postgrest-js e provon kërkesën tri herë me pritje.
          if (!(await serverAnswers())) throw new Error('unreachable')
          const session = await auth.session()
          // Një rifreskim i sesionit pa përgjigje është server që hesht, jo sesion i mbaruar.
          if (session === 'unreachable' && navigator.onLine) serverDown.set(true)
          if (session !== 'live') throw new Error(session === 'unreachable' ? 'unreachable' : 'signed_out')
          return (call as (...args: unknown[]) => unknown)(...args)
        },
  ])
  return Object.fromEntries(guarded) as Remote
}

// Telefon i përbashkët: dalja nuk fshin të dhënat, ndaj kur hyn një llogari tjetër nga pronari i tyre (`sync.pulledFor()`),
// baza dhe kopjet e llogarisë në telefon pastrohen para sinkronizimit të parë (`adoptAccount`), pa dalë nga llogaria e re.
// Kontrollet radhiten, dhe një sinkronizim i planifikuar sa kohë një kontroll është në punë e pret (`adoption`), që asnjë
// sinkronizim të mos nisë mbi të dhënat e tjetrit; pa kontroll në punë, sinkronizimi nis menjëherë.
let adoption: Promise<void> | null = null
function adoptCurrentAccount(): Promise<void> {
  const step = (adoption ?? Promise.resolve()).then(async () => {
    if (await adoptAccount(db, { previousOwner: await sync.pulledFor(), userId: userId() })) await resetAccountPhoneState()
  })
  const settled = step.catch(() => {})
  adoption = settled
  void settled.then(() => {
    if (adoption === settled) adoption = null
  })
  return step
}

/** Kopjet e llogarisë në kujtesë (fotoja, emri, njësia) dhe rikujtuesit e vendosur në telefon; localStorage e pastron `account.ts`. */
async function resetAccountPhoneState() {
  profilePhone.setAvatar(null)
  profilePhone.setName(null)
  weightUnit.set(DEFAULT_WEIGHT_UNIT)
  await scheduleReminders([]).catch(() => {})
}

export const scheduler = createSyncScheduler({
  sync: { run: () => (adoption ? adoption.then(() => sync.run()) : sync.run()) },
  // Vlerat vetëm të telefonit (`writeDevice`, temperaturat) nuk kanë çfarë të dërgojnë.
  onLocalWrite: (listener) =>
    store.subscribe((table) => {
      if (table !== DEVICE_TABLE && table !== WEATHER_TABLE) listener()
    }),
  events,
})

// Serveri që nuk përgjigjet (V180): gjendja vjen nga sinkronizimi i fundit i mbaruar, edhe nga ai i hapjes së kaluar.
scheduler.subscribe(() => followSync(scheduler.getStatus()))
const serverAnswers = createServerGate({
  probe: async () => (await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, cache: 'no-store' })).ok,
  onBack: () => void scheduler.syncNow(),
})
/** A ia vlen të thirret serveri tani: pa rrjet ose pa përgjigje ekrani e thotë menjëherë, në vend që të presë. */
const reachable = async () => navigator.onLine && (await serverAnswers())

export const currentUserId = userId

// Health Connect (V126): "Mbyll stërvitjen" dhe kardio shkruhen te Health Connect kur leja e shkrimit është dhënë;
// në web asgjë. Pika e vetme e injektimit: `onTrainingSaved`; shkrimi nuk e pret dhe nuk e ndal ruajtjen.
onTrainingSaved((event) => writeTrainingToHealth(healthPlugin(), store, event))

// Zemra e seancës nga ora (V131): pas "Mbyll stërvitjen" mostrat e telefonit bëhen përmbledhje te `_session_hr` dhe
// pastrohen; në web (pa plugin) asgjë. Dëgjuesi nuk pritet dhe nuk e ndalet kurrë mbyllja.
onTrainingSaved(async (event) => {
  if (event.kind === 'session' && (await saveSessionHeart(watchPlugin(), db._session_hr, event.sessionId))) notifySessionHr()
})

let started = false

/** Thirret një herë në nisje (main.tsx). Pronari lexohet nga telefoni, pa rrjet; sesioni rifreskohet në sfond. */
export async function startData() {
  if (started) return
  started = true
  await auth.start()
  // Sesioni i ruajtur i një llogarie tjetër nga pronari i të dhënave (p.sh. app-i u mbyll pas hyrjes): pastrohen edhe pa internet.
  await adoptCurrentAccount().catch(() => {})
  // Gatimet e ruajtura para rillogaritjes (V259d) marrin vlerat nga përbërësit e tanishëm; pa rrjet dhe pa e pritur ekrani.
  const refreshDishes = () => void recalculateDishes(store).catch(() => {})
  refreshDishes()
  let previous = auth.getState()
  auth.subscribe(() => {
    const next = auth.getState()
    const newUser = next.userId !== null && next.userId !== previous.userId
    // Pas hyrjes: të dhënat e një llogarie tjetër pastrohen, pastaj të dhënat ekzistuese merren menjëherë (faza "fetching").
    // Sesioni që kthehet (hyrja përsëri, serveri që u kthye) e nis sinkronizimin njësoj.
    if (newUser) void adoptCurrentAccount().catch(() => {})
    if (newUser || (next.live && !previous.live)) void scheduler.syncNow()
    previous = next
  })
  window.addEventListener('online', () => events.dispatchEvent(new Event('online')))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') events.dispatchEvent(new Event('resume'))
  })
  if (Capacitor.isNativePlatform()) {
    void App.addListener('resume', () => events.dispatchEvent(new Event('resume')))
  }
  scheduler.restore(await sync.lastResult())
  // Karta ime te miqtë rifreskohet në heshtje pas çdo sinkronizimi me ndryshim (V99b).
  const cardRefresh = createCardRefresher({
    now: () => Date.now(),
    isOnline: () => navigator.onLine,
    name: () => {
      const id = userId()
      return id ? cachedMyName(id) : null
    },
    publish: async (name) => {
      const id = userId()
      // Emri i Profilit (V116) fiton mbi kopjen e fundit të kartës, që një ndryshim pa internet të mos kthehet pas.
      const saved = cleanName((await settingsRow(store))?.display_name)
      if (id) await friendsRemote.saveCard({ userId: id, name: saved === '' ? name : saved, payload: await myCardPayload(store) })
    },
  })
  let seenSync = scheduler.getStatus().last?.at
  scheduler.subscribe(() => {
    const { syncing, last } = scheduler.getStatus()
    if (syncing || !last || last.at === seenSync) return
    seenSync = last.at
    if (syncChangedData(last)) void cardRefresh.notify()
    // Edhe pas një sinkronizimi të ndërprerë: një pjesë e rreshtave mund të ketë ardhur.
    refreshDishes()
  })
  scheduler.start()
  startHealthReading()
}

let healthReading = false

/**
 * Leximi nga Health Connect (V126) për përdoruesin e hyrë: lejet e tij (pëlqimi i "Lidhe", `health/consent.ts`) vendosin çfarë
 * lexohet; pa asnjë leje `_health_days` pastrohet. Pa Health Connect në telefon (ose pa hyrje) asgjë nuk preket.
 */
export async function readHealthNow() {
  if (!Capacitor.isNativePlatform() || healthReading) return
  const id = userId()
  if (!id) return
  healthReading = true
  try {
    const { state, permissions } = await readHealth(HealthConnect, id)
    if (state !== 'off' && state !== 'partial' && state !== 'on') return
    await refreshHealthDays(db._health_days, HealthConnect, { now: store.now(), wakeTime: (await readProfile(store)).wakeTime, permissions })
  } catch {
    // Health Connect i palidhur ose plugin-i i padisponueshëm: asgjë nuk lexohet.
  } finally {
    healthReading = false
  }
}

/** Leximi nga Health Connect (V126): në nisje dhe kur app-i kthehet në plan të parë; vetëm native dhe vetëm kur lejet janë dhënë. */
function startHealthReading() {
  registerHealthDays(db._health_days)
  registerSessionHr(db._session_hr)
  if (!Capacitor.isNativePlatform()) return
  events.addEventListener('resume', () => void readHealthNow())
  void readHealthNow()
}

export function useAuth() {
  return useSyncExternalStore(auth.subscribe, auth.getState)
}

export function useSyncStatus() {
  return useSyncExternalStore(scheduler.subscribe, scheduler.getStatus)
}

/**
 * Një lexim nga baza lokale që rifreskohet vetë pas çdo shkrimi lokal dhe pas çdo
 * sinkronizimi (kur mund të kenë ardhur rreshta nga serveri). undefined derisa të mbarojë leximi i parë.
 */
export function useLocalQuery<T>(query: () => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    // Leximet mund të mbarojnë jashtë radhës: një lexim që nisi para një tjetri që u shfaq tashmë
    // nuk e kthen ekranin pas. Leximet e reja shfaqen sapo mbarojnë, edhe kur shkrimet vijnë shpejt.
    let started = 0
    let shown = 0
    const run = () => {
      const ticket = ++started
      query().then(
        (result) => {
          if (cancelled || ticket < shown) return
          shown = ticket
          setValue(() => result)
        },
        () => {
          // Një lexim i dështuar lë vlerën e fundit; leximi tjetër e provon përsëri.
        },
      )
    }
    run()
    const stopStore = store.subscribe(run)
    const stopSync = scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) run()
    })
    return () => {
      cancelled = true
      stopStore()
      stopSync()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}

/** Ku duhet të jetë app-i tani: hyrja, marrja e të dhënave, hapat e para, apo Sot. */
export function useAppPhase() {
  const session = useAuth()
  const status = useSyncStatus()
  const onboarded = useLocalQuery(
    // Të dhënat e një llogarie tjetër (telefon i përbashkët) nuk hapin app-in: pastrohen para sinkronizimit të parë.
    async () => {
      const open = !otherOwner(await sync.pulledFor(), session.userId) && Boolean((await store.all('user_settings'))[0]?.onboarded_at)
      if (open) tableCache(db).warm(FIRST_SCREEN)
      return open
    },
    [session.userId],
  )
  const pulled = useLocalQuery(async () => (await sync.pulledFor()) === session.userId, [session.userId])
  return decidePhase({
    auth: session.status,
    live: session.live,
    onboarded: session.userId ? onboarded : undefined,
    pulled: session.userId ? pulled : undefined,
    syncing: status.syncing,
    lastStatus: status.last?.status,
  })
}

/** Sa ndryshime presin dërgimin (përfshirë ato që serveri refuzoi). */
export function usePendingChanges() {
  return (
    useLocalQuery(async () => {
      let total = 0
      for (const table of TABLES) total += await db[table].where('_dirty').anyOf(PENDING, REJECTED).count()
      return total
    }, []) ?? 0
  )
}

/**
 * Përditësimet e të dhënave lokale pas një versioni të ri, kur app-i është gati (të dhënat e
 * serverit janë marrë): p.sh. ushtrimet e Shortcut to Size për profilet e versionit 0.2.0.
 */
/** Bucket-i privat i fotove (SPEC §8): çdo përdorues vetëm te dosja e tij. */
export const photoRemote: PhotoRemote = {
  async upload(path, data, type) {
    const { error } = await supabase.storage.from('progress-photos').upload(path, new Blob([data], { type }), { contentType: type, upsert: true })
    if (error) throw error
  },
  async download(path) {
    const { data, error } = await supabase.storage.from('progress-photos').download(path)
    if (error || !data) throw error ?? new Error('Foto nuk u shkarkua')
    return data.arrayBuffer()
  },
}

/** Rrjeti i përditësimeve të Listës (V134, V136): `food_catalog_versions`, `food_catalog` dhe kova privat `food-photos`. */
export const catalogUpdatesRemote: CatalogUpdatesRemote = {
  async latestVersion() {
    const { data, error } = await supabase.from('food_catalog_versions').select('version').order('version', { ascending: false }).limit(1)
    if (error) throw error
    return (data?.[0] as { version: number } | undefined)?.version ?? 0
  },
  async rowsAfter(version) {
    const rows: CatalogServerRow[] = []
    // Faqe me nga 500 rreshta (Supabase kthen më së shumti 1000 në një kërkesë), me kursor `(list_version, id)`: një rresht
    // i ri ose i hequr mes dy faqeve nuk zhvendos asnjë rresht (me `range` do të kapërcehej).
    let cursor: { version: number; id: string } | null = null
    for (;;) {
      let query = supabase.from('food_catalog').select(CATALOG_SERVER_COLUMNS).eq('status', 'publikuar')
      query = cursor ? query.or(catalogCursorFilter(cursor)) : query.gt('list_version', version)
      const { data, error } = await query.order('list_version').order('id').limit(500)
      if (error) throw error
      const page = (data ?? []) as unknown as CatalogServerRow[]
      rows.push(...page)
      const last = page.at(-1)
      if (!last || page.length < 500) return rows
      cursor = { version: last.list_version, id: last.id }
    }
  },
  async downloadPhoto(path) {
    const { data, error } = await supabase.storage.from('food-photos').download(path)
    if (error || !data) throw error ?? new Error('Fotoja e pjatës nuk u shkarkua')
    return data
  },
}

/** Pas çdo sinkronizimi të suksesshëm me internet: përditësimet e Listës (një kërkesë e vogël për versionin). */
export function useCatalogUpdates(ready: boolean) {
  const { userId } = useAuth()
  useEffect(() => {
    if (!ready || !userId) return
    let running = false
    let seen: string | undefined
    const run = () => {
      if (running || !navigator.onLine) return
      running = true
      void pullCatalogUpdates(db, catalogUpdatesRemote, catalogMeta.version)
        .then(async (result) => {
          if (result.changed === 0) return
          // Kopjet e përdoruesit të ushqimeve të ndryshuara përditësohen para njoftimit të kërkimit.
          await refreshCatalogCopies(store, result.foods, language.get()).catch(() => undefined)
          notifyCatalogUpdated()
        })
        // Gabimi i rrjetit lë gjendjen siç është; provohet sërish në sinkronizimin tjetër.
        .catch(() => undefined)
        .finally(() => {
          running = false
        })
    }
    const stop = scheduler.subscribe(() => {
      const { syncing, last } = scheduler.getStatus()
      if (syncing || last?.status !== 'ok' || last.at === seen) return
      seen = last.at
      run()
    })
    // Sinkronizimi mund të ketë mbaruar para se të hapet kjo pikë.
    if (scheduler.getStatus().last?.status === 'ok') {
      seen = scheduler.getStatus().last?.at
      run()
    }
    return stop
  }, [ready, userId])
}

/** Ushqimet e përgjithshme nga USDA, përmes funksionit `usda-search` (vetëm me sesion). */
export async function searchUsda(query: string): Promise<ExternalFood[]> {
  const { data, error } = await supabase.functions.invoke('usda-search', { body: { query } })
  if (error) throw error
  return usdaFromJson((data ?? {}) as Record<string, unknown>)
}

/**
 * Leximi i PDF-së së një programi me AI, përmes funksionit `program-import` (V2-E1-11; vetëm me sesion).
 * Kostoja ruhet në server; sinkronizimi e sjell te Cilësimet › AI menjëherë pas leximit.
 */
export const programImportRemote: ImportRemote = {
  async read({ file, fileName, known, language }) {
    const { readResultFrom } = await import('./pdf-import')
    if (!(await reachable())) return readResultFrom(null, null)
    const form = new FormData()
    form.append('file', file, fileName)
    form.append('known', JSON.stringify(known))
    form.append('language', language)
    const { status, body } = await functionAnswer(await supabase.functions.invoke('program-import', { body: form }))
    const result = readResultFrom(status, body)
    if (result.ok || result.costEur !== undefined) void scheduler.syncNow()
    return result
  },
}

/**
 * Leximi i etiketës së një suplementi me AI, përmes funksionit `supplement-label` (V39; vetëm me sesion).
 * Fotoja nuk ruhet; kostoja ruhet në server dhe vjen me sinkronizimin.
 */
export const supplementLabelRemote: LabelRemote = {
  async read(image) {
    const { labelResultFrom } = await import('./supplement-label')
    if (!(await reachable())) return labelResultFrom(null, null)
    const form = new FormData()
    form.append('file', image, 'etiketa.jpg')
    const { status, body } = await functionAnswer(await supabase.functions.invoke('supplement-label', { body: form }))
    const result = labelResultFrom(status, body)
    if (result.ok || result.costEur !== undefined) void scheduler.syncNow()
    return result
  },
}

/**
 * Kutia e AI-së (V40), përmes funksionit `log-parse` (vetëm me sesion): kthen draftin; asgjë nuk regjistrohet
 * para konfirmimit. Kostoja ruhet në server dhe vjen me sinkronizimin.
 */
export const boxRemote: BoxRemote = {
  async parse(request) {
    const { boxResultFrom } = await import('./ai-box')
    if (!(await reachable())) return boxResultFrom(null, null)
    const { status, body } = await functionAnswer(await supabase.functions.invoke('log-parse', { body: request }))
    const result = boxResultFrom(status, body)
    if (result.ok || result.error === 'unreadable') void scheduler.syncNow()
    return result
  },
}

/**
 * "Shpjegoje më shumë" te faqja e ushtrimit (V56), përmes funksionit `exercise-explain` (vetëm me sesion):
 * kthen paragrafët; kostoja ruhet në server dhe vjen me sinkronizimin.
 */
export const exerciseExplainRemote: ExplainRemote = {
  async explain(request) {
    const { explainResultFrom } = await import('./exercise-explain')
    if (!(await reachable())) return explainResultFrom(null, null)
    const { status, body } = await functionAnswer(await supabase.functions.invoke('exercise-explain', { body: request }))
    const result = explainResultFrom(status, body)
    // Pas një kostoje (ok, unreadable) ose kur serveri thotë "limit", sinkronizimi sjell `ai_usage` dhe telefoni
    // e mëson kufirin, që butoni të thotë pse pa thirrje të reja.
    if (result.ok || result.error === 'unreadable' || result.error === 'limit') void scheduler.syncNow()
    return result
  },
}

/** Lista e ushqimeve te Admini (V135, V136): draftet, publikimi dhe fotot e pjatave; vetëm me internet dhe vetëm për Adminin. */
export const catalogAdmin = createCatalogAdmin(createSupabaseCatalogAdminRemote(supabase), () => navigator.onLine)

/** Kufiri i AI-së te Admini (V42), përmes funksionit `ai-admin`: vetëm me internet dhe vetëm për adminin. */
async function invokeAdmin(request: Record<string, unknown>) {
  if (!(await reachable())) return adminResultFrom(null, null)
  const { status, body } = await functionAnswer(await supabase.functions.invoke('ai-admin', { body: request }))
  return adminResultFrom(status, body)
}

export const aiAdminRemote: AdminRemote = {
  list: () => invokeAdmin({ action: 'list' }),
  async setLimit(userId, limitEur) {
    const result = await invokeAdmin({ action: 'set', userId, limitEur })
    // Kufiri i ri i vetë adminit vjen te telefoni me sinkronizimin (ai_limits).
    if (result.ok) void scheduler.syncNow()
    return result
  },
}

/** Fotot e progresit për ekranet: përmes store-it dhe bucket-it, pa thirrje direkte te Supabase. */
export const photos = {
  timeline: () => photoTimeline(store, db),
  add: (input: { date: string; pose: Pose; data: ArrayBuffer; width: number; height: number }) => addPhoto(store, db, input),
  remove: (id: string) => removePhoto(store, db, id),
  data: (photo: Pick<PhotoRef, 'id' | 'storagePath'>) => photoData(db, photoRemote, photo),
}

/** Ngarkon fotot që presin: kur hapet app-i, kur kthehet interneti dhe kur shtohet një foto. */
export function usePhotoUploader(ready: boolean) {
  const { userId, live } = useAuth()
  useEffect(() => {
    if (!ready || !userId || !live) return
    let running = false
    const upload = () => {
      if (running || !navigator.onLine) return
      running = true
      void uploadPendingPhotos(db, photoRemote)
        .catch(() => 0)
        .finally(() => {
          running = false
        })
    }
    upload()
    const stop = store.subscribe((table) => {
      if (table === 'progress_photos') upload()
    })
    window.addEventListener('online', upload)
    const resume = App.addListener('resume', upload)
    return () => {
      stop()
      window.removeEventListener('online', upload)
      void resume.then((handle) => handle.remove())
    }
  }, [ready, userId, live])
}

/** Bucket-i privat i videove të formës (V2-E1-13, V27): çdo përdorues vetëm te dosja e tij. */
export const videoRemote: VideoRemote = {
  async upload(path, data, type) {
    const { error } = await supabase.storage.from('form-videos').upload(path, new Blob([data], { type }), { contentType: type, upsert: true })
    if (error) throw error
  },
  async download(path) {
    const { data, error } = await supabase.storage.from('form-videos').download(path)
    if (error || !data) throw error ?? new Error('Videoja nuk u shkarkua')
    return data.arrayBuffer()
  },
  async remove(path) {
    const { error } = await supabase.storage.from('form-videos').remove([path])
    if (error) throw error
  },
}

/** Videot e formës për ekranet: përmes store-it dhe bucket-it, pa thirrje direkte te Supabase. */
export const formVideos = {
  add: (input: NewFormVideo) => addFormVideo(store, db, input),
  remove: (id: string) => removeFormVideo(store, db, id),
  data: (video: Pick<FormVideoRef, 'id' | 'storagePath' | 'type'>) => formVideoData(db, videoRemote, video),
}

/**
 * Ngarkon videot që presin dhe heq nga bucket-i ato të fshira: kur hapet app-i, kur kthehet interneti
 * dhe kur ndryshon një video (edhe pas sinkronizimit, kur një fshirje vjen nga telefoni tjetër).
 */
export function useFormVideoUploader(ready: boolean) {
  const { userId, live } = useAuth()
  useEffect(() => {
    if (!ready || !userId || !live) return
    let running = false
    let again = false
    const run = () => {
      if (!navigator.onLine) return
      if (running) {
        again = true
        return
      }
      running = true
      void syncFormVideoFiles(db, videoRemote)
        .catch(() => undefined)
        .finally(() => {
          running = false
          if (again) {
            again = false
            run()
          }
        })
    }
    run()
    const stopStore = store.subscribe((table) => {
      if (table === 'form_videos') run()
    })
    const stopSync = scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) run()
    })
    window.addEventListener('online', run)
    const resume = App.addListener('resume', run)
    return () => {
      stopStore()
      stopSync()
      window.removeEventListener('online', run)
      void resume.then((handle) => handle.remove())
    }
  }, [ready, userId, live])
}

/** Çfarë krijoi çdo prekje te rikujtuesit, për "Kthe mbrapsht" dhe që asnjë të mos zbatohet dy herë. */
const appliedReminderActions = appliedLog(safeStorage)

/** Prekjet te rikujtuesit (V37) që telefoni ruajti: zbatohen një herë, pastaj hiqen nga radha native. */
export async function applyReminderQueue() {
  if (!Capacitor.isNativePlatform()) return
  const actions = await nativeReminderQueue.pending()
  if (actions.length === 0) return
  await nativeReminderQueue.ack(await applyReminderActions(store, actions, appliedReminderActions))
}

/**
 * Rikujtuesit e 7 ditëve të ardhshme, të planifikuar përsëri në telefon (SPEC §13): pas prekjeve të
 * fundit dhe pas heshtjes së llojeve të injoruara 3 ditë rresht (V37).
 */
export async function planRemindersNow() {
  if (!Capacitor.isNativePlatform()) return
  const now = new Date()
  await applyReminderQueue().catch(() => {})
  await muteIgnored(store, await nativeReminderQueue.log().catch(() => []), localDate(now)).catch(() => [])
  const input = await reminderInput(store, now)
  // Tekstet në gjuhën e app-it tani; ndërrimi i gjuhës i planifikon përsëri (user_settings).
  const reminders = planReminders(input, currentI18n())
  await scheduleReminders(reminders, input.smart ? staleKeys(input.smart, reminders, now) : [])
}

// Çdo ndryshim që ndikon te rikujtuesit: oraret, stërvitja, suplementet, lloji i ditës, dhe (V37) çfarë
// u regjistrua, uji, Plani im dhe pesha (objektivi i ujit).
const REMINDER_TABLES = new Set([
  'user_settings',
  'program_state',
  'workout_sessions',
  'supplements',
  'nutrition_targets',
  'diary_entries',
  'supplement_logs',
  'water_logs',
  'meal_templates',
  'body_measurements',
  'daily_states',
  WEATHER_TABLE,
])

/**
 * Rinovon rikujtuesit kur hapet app-i, kur ndryshojnë oraret, stërvitja e radhës ose suplementet, dhe kur
 * ndërrohet gjuha, edhe kur vjen me sinkronizimin nga telefoni tjetër (gjuha e telefonit nuk shkruhet te store).
 */
export function useReminderPlanner(ready: boolean) {
  const { userId } = useAuth()
  useEffect(() => {
    if (!ready || !userId || !Capacitor.isNativePlatform()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const plan = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void planRemindersNow().catch(() => {}), 1500)
    }
    plan()
    const stop = store.subscribe((table) => {
      if (REMINDER_TABLES.has(table)) plan()
    })
    const stopLanguage = language.subscribe(plan)
    // Rreshtat që sjell sinkronizimi shkojnë drejt te baza, pa kaluar nga `store`: plani rinovohet kur
    // mbaron një sinkronizim (SPEC §13: një regjistrim nga telefoni tjetër anulon rikujtuesin).
    let syncing = scheduler.getStatus().syncing
    const stopSync = scheduler.subscribe(() => {
      const now = scheduler.getStatus().syncing
      if (syncing && !now) plan()
      syncing = now
    })
    const resume = App.addListener('resume', plan)
    // Një prekje te njoftimi kur app-i jeton: zbatohet menjëherë, pastaj plani rinovohet.
    const stopActions = nativeReminderQueue.listen(() => void applyReminderQueue().catch(() => {}))
    return () => {
      clearTimeout(timer)
      stop()
      stopLanguage()
      stopSync()
      stopActions()
      void resume.then((handle) => handle.remove())
    }
  }, [ready, userId])
}

/**
 * Gjuha e ruajtur te cilësimet (SPEC V22): në nisje dhe pas çdo sinkronizimi, që zgjedhja nga
 * një telefon tjetër të vlejë edhe këtu. Zgjedhja te Cilësimet: chooseLanguage (data/language.ts).
 */
export function useLanguageSync(ready: boolean) {
  const { userId } = useAuth()
  useEffect(() => {
    if (!ready || !userId) return
    const adopt = () => void adoptSavedLanguage(store).catch(() => {})
    adopt()
    return scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) adopt()
    })
  }, [ready, userId])
}

/**
 * Sfondi i ruajtur te cilësimet (V2-E1-05), si gjuha: në nisje dhe pas çdo sinkronizimi. Zgjedhja
 * te Pamja: chooseBackground (data/background.ts).
 */
export function useBackgroundSync(ready: boolean) {
  const { userId } = useAuth()
  useEffect(() => {
    if (!ready || !userId) return
    // Fotoja e profilit (V116) dhe njësia e peshës (V115) ndjekin të njëjtin ritëm: nisja dhe çdo sinkronizim.
    const adopt = () => {
      void adoptSavedBackground(store).catch(() => {})
      void adoptSavedProfile(store).catch(() => {})
      void adoptSavedWeightUnit(store).catch(() => {})
    }
    adopt()
    return scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) adopt()
    })
  }, [ready, userId])
}

export function useDataUpgrades(ready: boolean) {
  const { userId } = useAuth()
  useEffect(() => {
    if (!ready || !userId) return
    void upgradeShortcutToSize(store).catch(() => {})
    void upgradeHeldExercises(store).catch(() => {})
    void ensureSupplements(store).catch(() => {})
    // Porcionet e reja (V174) te ushqimet e Listës që përdoruesi i ka përdorur më parë: një herë pas përditësimit.
    void upgradeCatalogPortions(store, async (ids) => (await import('@/catalog/state')).catalogFoods(db, catalogFiles, ids), language.get()).catch(() => {})
    // Arritjet (V43): ato që u plotësuan pa u dhënë (p.sh. ushqimi i së dielës) jepen në hapje. Para marrjes
    // së parë të tabelës së arritjeve (telefoni që vjen nga 0.22) dhënia pret: provohet pas çdo
    // sinkronizimi, derisa marrja të ketë ndodhur, pastaj një herë.
    let awarded = false
    const award = () => {
      if (awarded) return
      void store
        .pulled('achievements')
        .then(async (pulled) => {
          if (!pulled || awarded) return
          awarded = true
          const { awardAchievements } = await import('./achievements')
          await awardAchievements(store)
        })
        .catch(() => {})
    }
    award()
    return scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) award()
    })
  }, [ready, userId])
}

// Përditësimi brenda app-it (SPEC §3b, TH-23, V164): Release-i publik i GitHub-it dhe, me sesion,
// latest.json te bucket-i privat app-releases. Vetëm në telefon; në shfletues mbetet "idle".
const UPDATE_CACHE = 'th-update'
const releases = createReleaseSources({
  github: createGithubReleases({ fetch: (url, init) => fetch(url, init), currentVersion: __APP_VERSION__ }),
  supabase: createReleaseRemote(supabase.storage.from('app-releases')),
  supabaseReady: () => auth.getState().live,
  currentVersion: __APP_VERSION__,
})

export const updater = createUpdater({
  currentVersion: __APP_VERSION__,
  online: () => navigator.onLine,
  latest: releases.latest,
  downloadUrl: releases.downloadUrl,
  canInstall: nativeUpdater.canInstall,
  openInstallSettings: nativeUpdater.openInstallSettings,
  download: nativeUpdater.download,
  install: nativeUpdater.install,
  now: () => Date.now(),
  cache: {
    get() {
      try {
        const value = JSON.parse(safeStorage.getItem(UPDATE_CACHE) ?? 'null') as CachedCheck | null
        return value && typeof value.at === 'number' ? value : null
      } catch {
        return null
      }
    },
    set: (value) => safeStorage.setItem(UPDATE_CACHE, JSON.stringify(value)),
  },
})

/** Përditësimi brenda app-it vlen vetëm në telefon (APK). */
export const updatesSupported = () => Capacitor.isNativePlatform()

export function useAppUpdate(): UpdateState {
  return useSyncExternalStore(updater.subscribe, updater.getState)
}

/**
 * Kontrollon për version të ri kur hapet app-i, kur kthehet në plan të parë dhe kur kthehet interneti; edhe te hyrja (V164),
 * që një version që nuk të lë të hysh të mos e mbyllë rrugën e ndreqjes.
 */
export function useUpdateChecker(opened: boolean) {
  useEffect(() => {
    if (!opened || !Capacitor.isNativePlatform()) return
    const later = (handle: Promise<{ remove(): Promise<void> }>) => () => void handle.then((value) => value.remove())
    return watchUpdates(updater, {
      onResume: (listener) => later(App.addListener('resume', listener)),
      onOnline(listener) {
        window.addEventListener('online', listener)
        return () => window.removeEventListener('online', listener)
      },
      onInstallStatus: (listener) => later(nativeUpdater.onInstallStatus(listener)),
    })
  }, [opened])
}

/**
 * Miqtë (vala 4a, V84–V88): kartat dhe ftesat lexohen dhe shkruhen drejt te Supabase, jashtë bazës lokale; RLS
 * lejon leximin e kartave të grupit dhe shkrimin vetëm të kartës sime. Hyrja me kod kalon nga funksioni
 * `invite-redeem` (pa sesion).
 */
export const friendsRemote: FriendsRemote = withSession<FriendsRemote>({
  async cards() {
    const { data, error } = await supabase.from('friend_cards').select('user_id, name, payload, updated_at')
    if (error) throw new Error(error.code ?? 'friend_cards')
    return data ?? []
  },
  async saveCard({ userId, name, payload }) {
    const { error } = await supabase.from('friend_cards').upsert({ user_id: userId, name, payload, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) throw new Error(error.code ?? 'friend_cards')
  },
  async invites() {
    const { data, error } = await supabase.from('friend_invites').select('id, code, expires_at, used_at').order('created_at', { ascending: false }).limit(20)
    if (error) throw new Error(error.code ?? 'friend_invites')
    return (data ?? []).map((row) => ({ id: String(row.id), code: String(row.code), expiresAt: String(row.expires_at), usedAt: (row.used_at as string | null) ?? null }))
  },
  async createInvite(code, expiresAt) {
    const { error } = await supabase.from('friend_invites').insert({ code, expires_at: expiresAt })
    if (error) throw new Error(error.code ?? 'friend_invites')
  },
  async removeInvite(id) {
    const { error } = await supabase.from('friend_invites').delete().eq('id', id)
    if (error) throw new Error(error.code ?? 'friend_invites')
  },
  async redeem(request) {
    const { status, body } = (await reachable()) ? await functionAnswer(await supabase.functions.invoke('invite-redeem', { body: request })) : { status: null, body: null }
    if (status === 200) return { ok: true }
    if (status === null) return { ok: false, problem: navigator.onLine ? 'unreachable' : 'offline' }
    const known: RedeemProblem[] = ['bad_request', 'weak_password', 'invalid_code', 'expired', 'used', 'full', 'email_taken']
    return { ok: false, problem: known.find((problem) => problem === (body as { error?: unknown } | null)?.error) ?? 'failed' }
  },
  async challenges(mondays) {
    const { data, error } = await supabase.from('friend_challenges').select('monday, kind, target, title').in('monday', mondays)
    if (error) throw new Error(error.code ?? 'friend_challenges')
    return data ?? []
  },
  async setChallenge(monday, challenge) {
    const { error } = await supabase.from('friend_challenges').insert({ monday, kind: challenge.kind, target: challenge.target, title: challenge.title })
    // 23505: java e ka tashmë sfidën (çelësi kryesor); zgjedhja e parë mbetet.
    if (error?.code === '23505') return false
    if (error) throw new Error(error.code ?? 'friend_challenges')
    return true
  },
  async cheers(since) {
    const { data, error } = await supabase.from('friend_cheers').select('from_user, to_user, subject').gte('created_at', `${since}T00:00:00Z`).limit(500)
    if (error) throw new Error(error.code ?? 'friend_cheers')
    return data ?? []
  },
  async cheer(toUser, subject) {
    const { error } = await supabase.from('friend_cheers').insert({ to_user: toUser, subject })
    if (error && error.code !== '23505') throw new Error(error.code ?? 'friend_cheers')
  },
  async uncheer(toUser, subject) {
    const from = auth.getState().userId
    if (!from) return
    const { error } = await supabase.from('friend_cheers').delete().eq('from_user', from).eq('to_user', toUser).eq('subject', subject)
    if (error) throw new Error(error.code ?? 'friend_cheers')
  },
  // V99a: pa tabelën ende (migrimi s'është ekzekutuar) kthen bosh, që Miqtë të punojnë si më parë.
  async removed() {
    const { data, error } = await supabase.from('friend_removed').select('user_id')
    if (error) return []
    return (data ?? []).map((row) => String(row.user_id))
  },
  async removeFriend(userId) {
    const { error } = await supabase.from('friend_removed').insert({ user_id: userId })
    if (error && error.code !== '23505') throw new Error(error.code ?? 'friend_removed')
  },
  async restoreFriend(userId) {
    const { error } = await supabase.from('friend_removed').delete().eq('user_id', userId)
    if (error) throw new Error(error.code ?? 'friend_removed')
  },
}, ['redeem'])

// Llogaria (V113, V114): fshirja dhe rikthimi nga eksporti. Remote-i i fshirjes përdor Storage dhe `rpc` të Supabase.
const accountRemote = createAccountRemote(supabase as unknown as SupabaseLike)

/** Fshin llogarinë (Storage → `delete_my_account` → baza lokale → dalja); ekrani thotë gabimet me fjalë. */
export async function deleteMyAccount(): Promise<DeleteAccountResult> {
  // Fshirja është te serveri: pa sesion nuk nis fare (V163).
  const session = await auth.session()
  if (session !== 'live') return { ok: false, error: !navigator.onLine ? 'offline' : session === 'unreachable' ? 'unreachable' : 'signed_out' }
  const state = auth.getState()
  return deleteAccount(accountRemote, {
    userId: state.userId ?? '',
    isAdmin: state.admin,
    wipeLocal: async () => {
      markAccountDeleted()
      await wipeLocalData(db, () => auth.signOut())
      // Kopjet e llogarisë jashtë bazës, dëgjuesit e tyre dhe rikujtuesit e vendosur në telefon.
      clearAccountPhoneKeys()
      await resetAccountPhoneState()
    },
  })
}

/** Rikthen një eksport te baza lokale (vetëm bashkon) dhe nis dërgimin e rreshtave të rikthyer. */
export async function restoreFromExport(file: ExportFile): Promise<RestoreResult> {
  const id = userId()
  if (!id) throw new Error('Pa përdorues: hyr në llogari para se të rikthesh.')
  const result = await restoreExport(db, file, { userId: id, now: () => store.now() })
  // Ekranet rilexojnë pas një shkrimi te store-i; rikthimi shkruan drejt bazës, ndaj e njoftojmë me një vlerë të telefonit.
  await store.writeDevice('restored_at', store.now().toISOString())
  void scheduler.syncNow()
  return result
}

/**
 * Rikthimi nga hyrja (V166): hap app-in me llogarinë e skedarit si pronar në telefon, pa server, dhe rikthen skedarin.
 * Të dhënat e një llogarie tjetër në telefon pastrohen më parë (ekrani e thotë para konfirmimit).
 */
export async function openFromCopy(file: ExportFile): Promise<RestoreResult> {
  const owner = file.user_id
  if (!owner) throw new Error('Kopja nuk e thotë llogarinë e vet')
  if (userId()) throw new Error('App-i është i hapur: rikthimi bëhet te Cilësimet')
  let result: RestoreResult = { added: 0, updated: 0, skipped: 0 }
  const restore = async () => {
    result = await restoreExport(db, file, { userId: owner, now: () => store.now() })
    await sync.markPulled(owner)
  }
  // Pastrimi dhe rikthimi janë një transaksion: një kopje që nuk hapet dot nuk i merr me vete të dhënat e telefonit.
  if (await adoptAccount(db, { previousOwner: await sync.pulledFor(), userId: owner, replace: restore })) await resetAccountPhoneState()
  else await restore()
  auth.openLocal(owner)
  return result
}

/** Kopja hap një llogari tjetër nga ajo që ka të dhëna në këtë telefon (V166): ekrani e thotë para konfirmimit. */
export const copyReplacesPhone = async (file: ExportFile) => otherOwner(await sync.pulledFor(), file.user_id)

/**
 * Sugjerimet (V117): `insert` direkt kur ka internet (RLS: secili shton vetëm për veten, `user_id` vihet nga serveri);
 * lista dhe "lexuar" vetëm për adminin.
 */
export const feedbackRemote: FeedbackRemote = withSession<FeedbackRemote>({
  async send(entry) {
    const { error, status } = await supabase.from('feedback').insert(entry)
    // Pa përgjigje (status 0) ose me gabim të serverit (5xx): fleta thotë se serveri nuk përgjigjet (V225i).
    if (error) throw new Error(status === 0 || status >= 500 ? 'unreachable' : (error.code ?? 'feedback'))
  },
  async list() {
    const { data, error } = await supabase.from('feedback').select('id, kind, body, app_version, diagnostics, created_at, read_at').order('created_at', { ascending: false }).limit(200)
    if (error) throw new Error(error.code ?? 'feedback')
    return data ?? []
  },
  async markRead(id, at) {
    const { error } = await supabase.from('feedback').update({ read_at: at }).eq('id', id)
    if (error) throw new Error(error.code ?? 'feedback')
  },
})
