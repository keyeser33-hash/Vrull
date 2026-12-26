import type { LocalDatabase, VideoFile } from './db'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { numberOrNull } from '@/lib/number'

// Videot e formës (V2-E1-13; SPEC V26, V27, §12). Si fotot e progresit (§8): rreshti te `form_videos`
// sinkronizohet si çdo tabelë; skedari ruhet në telefon (`_video_files`) dhe ngarkohet te bucket-i
// privat form-videos, në <user_id>/<id>.<mp4|webm>, kur ka internet. Në një telefon tjetër shkarkohet
// një herë kur luhet. Fshirja heq rreshtin (fshirje e butë, që arrin kudo), skedarin në telefon dhe
// objektin në bucket; pa internet, objekti pret si "varr" te `_video_files` (removed = 1).

export type VideoType = 'video/mp4' | 'video/webm'
export const VIDEO_TYPES: readonly VideoType[] = ['video/mp4', 'video/webm']
const EXTENSIONS: Record<VideoType, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm' }

/**
 * Kufijtë e një videoje (SPEC §12): deri në 60 s, 720p me 30 kuadro dhe 2 Mbit/s, pa zë (rreth 15 MB
 * në minutë); asnjë skedar mbi 50 MB, kufiri i planit falas të Supabase-it për një ngarkim.
 */
export const FORM_VIDEO_LIMITS = {
  maxSeconds: 60,
  maxBytes: 50 * 1024 * 1024,
  videoBitsPerSecond: 2_000_000,
  width: 1280,
  height: 720,
  frameRate: 30,
} as const

/** Hapësira e planit falas të Supabase-it për skedarët (1 GB, verifikuar te supabase.com/pricing më 08.11.2026). */
export const STORAGE_QUOTA_BYTES = 1_000_000_000
/** Nga ky raport i hapësirës, ekrani i videos e thotë (V27). */
export const STORAGE_WARNING_RATIO = 0.8

export class VideoTooLargeError extends Error {
  readonly bytes: number
  constructor(bytes: number) {
    super(`Videoja ka ${bytes} bajtë, mbi kufirin ${FORM_VIDEO_LIMITS.maxBytes}.`)
    this.bytes = bytes
  }
}

/** Bucket-i form-videos, përmes Supabase Storage (app-data.ts) ose i imituar në prova. */
export interface VideoRemote {
  upload(path: string, data: ArrayBuffer, type: string): Promise<void>
  download(path: string): Promise<ArrayBuffer>
  /** Fshirja e një objekti që mungon nuk është gabim. */
  remove(path: string): Promise<void>
}

export interface NewFormVideo {
  exerciseId: string
  sessionId: string | null
  setNumber: number | null
  /** Dita e seancës (YYYY-MM-DD, zona e telefonit). */
  date: string
  data: ArrayBuffer
  type: VideoType
  durationS: number
  width?: number | null
  height?: number | null
}

/** Pesha dhe përsëritjet e setit të videos, kur seti është ruajtur. */
export interface VideoSet {
  weightKg: number | null
  reps: number | null
  seconds: number | null
}

export interface FormVideoRef {
  id: string
  exerciseId: string
  sessionId: string | null
  setNumber: number | null
  date: string
  type: VideoType
  durationS: number
  bytes: number
  width: number | null
  height: number | null
  storagePath: string
  createdAt: string
  set: VideoSet | null
}


/** Ruan videon në telefon; një video e mëparshme e të njëjtit set në të njëjtën seancë zëvendësohet. */
export async function addFormVideo(store: LocalStore, db: LocalDatabase, input: NewFormVideo): Promise<string> {
  const userId = store.userId()
  if (!userId) throw new Error('Pa përdorues: hyr në llogari para se të ruash video.')
  if (!VIDEO_TYPES.includes(input.type)) throw new Error(`Lloj videoje i panjohur: ${input.type}`)
  const bytes = input.data.byteLength
  if (bytes === 0) throw new Error('Videoja është bosh.')
  if (bytes > FORM_VIDEO_LIMITS.maxBytes) throw new VideoTooLargeError(bytes)
  if (!(input.durationS > 0)) throw new Error('Videoja nuk ka kohëzgjatje.')

  if (input.sessionId && input.setNumber) {
    for (const old of await store.where('form_videos', 'session_id', input.sessionId)) {
      if (old.exercise_id === input.exerciseId && old.set_number === input.setNumber) await removeFormVideo(store, db, old.id)
    }
  }
  const id = crypto.randomUUID()
  const storagePath = `${userId}/${id}.${EXTENSIONS[input.type]}`
  // Skedari para rreshtit: ngarkimi pret rreshtin, ndaj një skedar pa rresht nuk ngarkohet kurrë.
  await db._video_files.put({ id, data: input.data, type: input.type, uploaded: 0, removed: 0, storagePath })
  await store.put('form_videos', {
    id,
    exercise_id: input.exerciseId,
    session_id: input.sessionId,
    set_number: input.setNumber,
    date: input.date,
    storage_path: storagePath,
    mime_type: input.type,
    duration_s: Math.round(Math.min(input.durationS, FORM_VIDEO_LIMITS.maxSeconds) * 10) / 10,
    bytes,
    width: input.width ?? null,
    height: input.height ?? null,
  })
  return id
}

/** Fshin videon: rreshti (kudo pas sinkronizimit), skedari në telefon, dhe objekti në bucket kur ka internet. */
export async function removeFormVideo(store: LocalStore, db: LocalDatabase, id: string) {
  const row = await db.form_videos.get(id)
  if (!row) return
  await store.remove('form_videos', id)
  const file = await db._video_files.get(id)
  // Pa skedar këtu (videoja u bë në telefonin tjetër): mund të jetë në bucket.
  await db._video_files.put({
    id,
    data: null,
    type: String(row.mime_type),
    uploaded: file ? file.uploaded : 1,
    removed: 1,
    storagePath: String(row.storage_path),
  })
}

function toRef(row: LocalRow, sets: Map<string, VideoSet>): FormVideoRef {
  const sessionId = (row.session_id as string | null) ?? null
  const setNumber = numberOrNull(row.set_number)
  return {
    id: row.id,
    exerciseId: String(row.exercise_id),
    sessionId,
    setNumber,
    date: String(row.date),
    type: row.mime_type as VideoType,
    durationS: Number(row.duration_s),
    bytes: Number(row.bytes),
    width: numberOrNull(row.width),
    height: numberOrNull(row.height),
    storagePath: String(row.storage_path),
    createdAt: row.created_at,
    set: (sessionId && setNumber && sets.get(setKey(sessionId, String(row.exercise_id), setNumber))) || null,
  }
}

const setKey = (sessionId: string | null, exerciseId: string, setNumber: number | null) => `${sessionId}:${exerciseId}:${setNumber}`

/**
 * Setet e ruajtura (pa ngrohjet) të seancave, sipas "seancë:ushtrim:seti". `numbers`: numri që sheh përdoruesi te një
 * stërvitje e mbyllur, sipas radhës si te Historiku (V222a); null për videon e një seti që u fshi prej saj.
 */
async function setsOf(store: LocalStore, sessionIds: unknown[]) {
  const sessions = [...new Set(sessionIds.filter((id): id is string => typeof id === 'string' && id !== ''))]
  const sets = new Map<string, VideoSet>()
  const places = new Map<string, number>()
  const closed = new Set<string>()
  const gone = new Set<string>()
  for (const sessionId of sessions) {
    const session = await store.get('workout_sessions', sessionId, { deleted: true })
    if (session?.deleted_at) gone.add(sessionId)
    if (session?.ended_at) closed.add(sessionId)
    const counts = new Map<unknown, number>()
    const rows = (await store.where('set_logs', 'session_id', sessionId)).filter((set) => !set.is_warmup)
    for (const set of rows.sort((a, b) => Number(a.set_number) - Number(b.set_number) || String(a.logged_at).localeCompare(String(b.logged_at)))) {
      const key = setKey(sessionId, String(set.exercise_id), Number(set.set_number))
      const place = (counts.get(set.exercise_id) ?? 0) + 1
      counts.set(set.exercise_id, place)
      if (!places.has(key)) places.set(key, place)
      sets.set(key, { weightKg: numberOrNull(set.weight_kg), reps: numberOrNull(set.reps), seconds: numberOrNull(set.seconds) })
    }
  }
  const shown = (video: FormVideoRef): FormVideoRef => {
    if (!video.sessionId || !video.setNumber || !closed.has(video.sessionId)) return video
    const key = setKey(video.sessionId, video.exerciseId, video.setNumber)
    return { ...video, setNumber: places.get(key) ?? null }
  }
  return { sets, places, gone, shown }
}

const newestFirst = (a: FormVideoRef, b: FormVideoRef) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

/** Videot me numrin e ruajtur të setit, dhe setet e seancave të tyre (e `target` edhe kur s'ka video). */
async function videosOf(store: LocalStore, exerciseId: string, target?: string) {
  const rows = await store.where('form_videos', 'exercise_id', exerciseId)
  const found = await setsOf(store, [...rows.map((row) => row.session_id), target])
  return { ...found, videos: rows.map((row) => toRef(row, found.sets)).sort(newestFirst) }
}

/** Videot e një ushtrimi, më e reja e para (faqja e ushtrimit). */
export async function exerciseVideos(store: LocalStore, exerciseId: string): Promise<FormVideoRef[]> {
  const { videos, shown } = await videosOf(store, exerciseId)
  return videos.map(shown)
}

/**
 * Për ekranin e videos: videoja e ruajtur e këtij seti (null kur s'ka), ajo e "herës së kaluar"
 * (seanca tjetër më e fundit me video të ushtrimit, me të njëjtin set kur e ka, përndryshe videoja e
 * fundit e asaj seance) dhe pesha me përsëritjet e setit kur është ruajtur.
 */
export async function setComparison(
  store: LocalStore,
  target: { exerciseId: string; sessionId: string; setNumber: number },
): Promise<{ current: FormVideoRef | null; previous: FormVideoRef | null; set: VideoSet | null }> {
  const { videos, sets, places, gone, shown } = await videosOf(store, target.exerciseId, target.sessionId)
  const key = setKey(target.sessionId, target.exerciseId, target.setNumber)
  const current = videos.find((video) => video.sessionId === target.sessionId && video.setNumber === target.setNumber)
  // Një stërvitje e fshirë nuk është "hera e kaluar" (V222); "Zhbëj" e kthen vetë. Videoja mbetet te faqja e ushtrimit.
  const others = videos.filter((video) => video.sessionId !== target.sessionId && !(video.sessionId && gone.has(video.sessionId))).map(shown)
  const last = others[0]
  const sameSession = last ? others.filter((video) => (video.sessionId ?? video.id) === (last.sessionId ?? last.id)) : []
  const place = places.get(key) ?? target.setNumber
  const previous = sameSession.find((video) => video.setNumber === place) ?? last ?? null
  return { current: current ? shown(current) : null, previous, set: sets.get(key) ?? null }
}

/** Bajtët e videos: nga telefoni, ose nga bucket-i një herë (dhe ruhen); null kur nuk është ngarkuar ende. */
export async function formVideoData(db: LocalDatabase, remote: VideoRemote, video: Pick<FormVideoRef, 'id' | 'storagePath' | 'type'>): Promise<ArrayBuffer | null> {
  const local = await db._video_files.get(video.id)
  if (local?.removed) return null
  if (local?.data) return local.data
  try {
    const data = await remote.download(video.storagePath)
    await db._video_files.put({ id: video.id, data, type: video.type, uploaded: 1, removed: 0, storagePath: video.storagePath })
    return data
  } catch {
    return null
  }
}

/**
 * Sinkronizon skedarët me bucket-in: heq nga bucket-i videot e fshira (edhe nga telefoni tjetër) dhe
 * ngarkon ato që presin. Ato që dështojnë (pa internet, sesion i skaduar) provohen herën tjetër.
 */
export async function syncFormVideoFiles(db: LocalDatabase, remote: VideoRemote): Promise<{ uploaded: number; removed: number }> {
  let uploaded = 0
  let removed = 0
  const forget = async (file: Pick<VideoFile, 'id' | 'uploaded' | 'storagePath'>) => {
    try {
      if (file.uploaded) await remote.remove(file.storagePath)
      await db._video_files.delete(file.id)
      removed++
    } catch {
      // Mbetet në radhë.
    }
  }
  // Videot (qindra MB pas disa javësh) nuk lexohen në kujtesë të gjitha: vetëm çelësat me indekset, dhe
  // skedari vetëm kur ngarkohet, një nga një.
  // Varret e këtij telefoni (skedari është hequr; mbetet rruga dhe nëse u ngarkua).
  for (const id of await db._video_files.where('removed').equals(1).primaryKeys()) {
    const file = await db._video_files.get(id)
    if (file) await forget(file)
  }
  // Rreshti i fshirë nga telefoni tjetër: hiqet edhe kopja këtu (dhe objekti, nëse mbeti).
  const local = new Set(await db._video_files.toCollection().primaryKeys())
  const deleted = await db.form_videos.filter((row) => Boolean(row.deleted_at) && local.has(String(row.id))).toArray()
  for (const row of deleted) await forget({ id: String(row.id), uploaded: 1, storagePath: String(row.storage_path) })
  // Ato që presin ngarkimin.
  for (const id of await db._video_files.where('uploaded').equals(0).primaryKeys()) {
    const row = await db.form_videos.get(id)
    if (!row || row.deleted_at) continue
    const file = await db._video_files.get(id)
    if (!file || file.removed || file.uploaded || !file.data) continue
    try {
      await remote.upload(file.storagePath, file.data, file.type)
      await db._video_files.update(file.id, { uploaded: 1 })
      uploaded++
    } catch {
      // Pa internet ose sesion i skaduar: mbetet në radhë.
    }
  }
  return { uploaded, removed }
}

export interface StorageUsage {
  usedBytes: number
  quotaBytes: number
  ratio: number
  /** "near" nga 80%, "full" nga 100% e hapësirës së planit falas. */
  level: 'ok' | 'near' | 'full'
}

/**
 * Hapësira që zënë fotot e progresit dhe videot e formës të përdoruesit (nga rreshtat e sinkronizuar,
 * edhe ato të telefonit tjetër), kundrejt 1 GB të planit falas (V27).
 */
export async function storageUsage(store: LocalStore): Promise<StorageUsage> {
  const [photos, videos] = await Promise.all([store.all('progress_photos'), store.all('form_videos')])
  const usedBytes = [...photos, ...videos].reduce((total, row) => total + (Number(row.bytes) || 0), 0)
  const ratio = usedBytes / STORAGE_QUOTA_BYTES
  return { usedBytes, quotaBytes: STORAGE_QUOTA_BYTES, ratio, level: ratio >= 1 ? 'full' : ratio >= STORAGE_WARNING_RATIO ? 'near' : 'ok' }
}
