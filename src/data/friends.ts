import { cleanName, type FriendCard, type FriendProgramme, type FriendRecord, type FriendSession, type FriendWeek, MAX_RECORDS, MAX_SESSIONS, parseCard } from '@/friends/card'
import { type Challenge, type Cheer, DEFAULT_CHALLENGE, parseChallenge, parseCheer } from '@/friends/challenge'
import { i18nFor } from '@/i18n'
import { programDayName } from '@/i18n/domain'
import { isAvatar } from '@/lib/avatar'
import { localDate, shiftDate } from '@/lib/calendar'
import { recordsBySession } from '@/progress/history'
import { mondayOf } from '@/progress/weekly-goals'
import { isAddedAfter } from './session-days'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { freeMuscleName, sessionSummary, trainingHistory, trainingSnapshot } from './training'
import { weekNow } from './week-now'
import { weekGoalsView } from './weekly-goals'

// Miqtë, vala 4a (V84–V88). Telefoni shkruan kartën e vet te `friend_cards` dhe lexon kartat e grupit; asgjë nuk
// kalon nga baza lokale, ndaj ekrani do internet dhe mban një kopje të fundit për kur s'ka. Karta ndërtohet këtu
// nga të dhënat lokale dhe mban vetëm çfarë V5 e bën të dukshme: programin, stërvitjet e mbyllura (emri, minutat,
// setet), rekordet dhe vargun. Pesha, matjet, fotot dhe ushqimi nuk lexohen fare këtu.

export interface CardPayload {
  /** Fotoja e profilit (V116), kur ka; miqtë shohin vetëm emrin dhe foton. */
  avatar?: string
  program: string
  /** Shtesë e `program` (V224f): telefonat e vjetër e shpërfillin. */
  programme?: FriendProgramme
  streakWeeks: number
  recordsTotal: number
  sessions: FriendSession[]
  records: FriendRecord[]
  /** Numrat e javës për sfidat (V90): vetëm sa ditë. */
  week: FriendWeek
}

/** Karta ime nga të dhënat e telefonit. */
export async function myCardPayload(store: LocalStore): Promise<CardPayload> {
  const today = localDate(store.now())
  const monday = mondayOf(today)
  const [snapshot, history, rows, goals, now, settings] = await Promise.all([trainingSnapshot(store), trainingHistory(store), store.all('workout_sessions'), weekGoalsView(store), weekNow(store), settingsRow(store)])
  // Stërvitjet e sjella nga një app tjetër (V236b) nuk i tregohen grupit si të bëra tani.
  const completed = rows.filter((row) => row.status === 'completed' && !isAddedAfter(row)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.ended_at ?? '').localeCompare(String(a.ended_at ?? '')))
  const summaries = (await Promise.all(completed.slice(0, MAX_SESSIONS).map((row) => sessionSummary(store, row.id, { history, withLoad: false })))).filter((summary) => summary !== null)
  const dateOf = new Map(completed.map((row) => [row.id, String(row.date).slice(0, 10)]))
  // Te Miqtë stërvitja e lirë mban emrin nga muskujt, jo atë që shkroi përdoruesi (V263a).
  const muscleNames = new Map(await Promise.all(summaries.filter((summary) => summary.free).map(async (summary) => [summary.id, await freeMuscleName(store, summary.id)] as const)))
  // I njëjti numër si te Historiku, muaji dhe viti (V249c).
  const bySession = recordsBySession(history.sets)
  const beaten = (id: string) => bySession.get(id)?.length ?? 0
  const recordsTotal = completed.reduce((sum, row) => sum + beaten(row.id), 0)
  const sunday = shiftDate(monday, 6)
  const avatar = settings?.avatar
  return {
    ...(isAvatar(avatar) ? { avatar } : {}),
    week: {
      monday,
      foodDays: now.food?.counted ?? 0,
      proteinDays: now.proteinDays ?? 0,
      waterDays: now.water?.counted ?? 0,
      records: completed.filter((row) => String(row.date).slice(0, 10) >= monday && String(row.date).slice(0, 10) <= sunday).reduce((sum, row) => sum + beaten(row.id), 0),
    },
    program: snapshot ? `${snapshot.programName} · ${snapshot.label}` : '',
    ...(snapshot
      ? { programme: { name: snapshot.programName, template: snapshot.template, blockName: snapshot.plan.blockName, blockWeeks: snapshot.plan.blockWeeks, week: snapshot.plan.week, run: snapshot.plan.run } }
      : {}),
    // I njëjti varg si te Progresi (V175e): java e tanishme numërohet vetëm kur është arritur, jo e mbyllur para kohe.
    streakWeeks: goals.streak,
    recordsTotal,
    sessions: summaries.map((summary) => ({
      date: dateOf.get(summary.id) ?? today,
      dayName: muscleNames.has(summary.id) ? programDayName(i18nFor('sq').t, muscleNames.get(summary.id)!, null) : summary.dayName,
      ...(muscleNames.has(summary.id) ? { freeName: muscleNames.get(summary.id)! } : {}),
      minutes: summary.durationSeconds === null ? null : Math.max(1, Math.round(summary.durationSeconds / 60)),
      sets: summary.workSets,
      ...(summary.template ? { template: summary.template } : {}),
    })),
    records: summaries
      .flatMap((summary) =>
        summary.records.map((record) => ({ exercise: record.exerciseName, weightKg: record.weightKg, reps: record.reps, e1rmKg: Math.round(record.e1rmKg * 10) / 10, date: dateOf.get(summary.id) ?? today })),
      )
      .slice(0, MAX_RECORDS),
  }
}

export interface FriendInvite {
  id: string
  code: string
  expiresAt: string
  usedAt: string | null
}

export type RedeemProblem = 'bad_request' | 'weak_password' | 'invalid_code' | 'expired' | 'used' | 'full' | 'email_taken' | 'offline' | 'unreachable' | 'failed'

/** Pjesa e serverit që përdor Miqtë; `app-data.ts` e lidh me Supabase-in, provat me një kopje në kujtesë. */
export interface FriendsRemote {
  /** Rreshtat e `friend_cards`, të papastruar. */
  cards(): Promise<unknown[]>
  saveCard(card: { userId: string; name: string; payload: CardPayload }): Promise<void>
  invites(): Promise<FriendInvite[]>
  createInvite(code: string, expiresAt: string): Promise<void>
  removeInvite(id: string): Promise<void>
  redeem(request: { code: string; email: string; password: string; name: string }): Promise<{ ok: true } | { ok: false; problem: RedeemProblem }>
  /** Rreshtat e `friend_challenges` për javët e dhëna, të papastruar. */
  challenges(mondays: string[]): Promise<unknown[]>
  /** Vendos sfidën e një jave; false kur java e ka tashmë (zgjedhja e parë mbetet). */
  setChallenge(monday: string, challenge: Challenge): Promise<boolean>
  /** Rreshtat e `friend_cheers` nga `since` e këtej, të papastruar. */
  cheers(since: string): Promise<unknown[]>
  cheer(toUser: string, subject: string): Promise<void>
  uncheer(toUser: string, subject: string): Promise<void>
  /** Id-të e të hequrve nga grupi (V99a): pronari i sheh të gjithë, i hequri vetëm veten; pa tabelë kthen []. */
  removed(): Promise<string[]>
  /** Vetëm pronari: heq një mik nga grupi. */
  removeFriend(userId: string): Promise<void>
  /** Vetëm pronari: e kthen mikun në grup. */
  restoreFriend(userId: string): Promise<void>
}

export interface FriendsView {
  /** 'live': sapo u lexua; 'cached': kopja e fundit, pa internet ose me gabim; 'empty': asnjë kopje. */
  source: 'live' | 'cached' | 'empty'
  cards: FriendCard[]
  /** Emri im te miqtë; null derisa të vihet (V88). */
  myName: string | null
  monday: string
  /** Sfida e kësaj jave (V89); pa zgjedhje, "4 stërvitje këtë javë". */
  challenge: Challenge
  /** A e ka zgjedhur dikush sfidën e kësaj jave; kur po, zgjedhja tjetër vlen për javën tjetër. */
  chosen: boolean
  /** Sfida e zgjedhur për javën tjetër, nëse ka. */
  next: Challenge | null
  cheers: Cheer[]
  /** Pronari më ka hequr nga grupi (V99a): ekrani tregon "Nuk je më në grup", jo gabim. */
  removedSelf: boolean
  /** Kartat e të hequrve; i sheh vetëm pronari, që t'i kthejë mbrapsht. */
  removedCards: FriendCard[]
  /** Kur u lexua kopja (ISO), vetëm me 'cached'; pa të kur kopja vjen nga një version më i vjetër. */
  readAt?: string
  /** Nuk dihet a e ka zgjedhur dikush sfidën e javës: sfidat nuk u lexuan dhe kopja s'e ka (V180). */
  challengeUnknown?: true
  /** Leximi dështoi sepse sesioni ka mbaruar (V163): duhet hyrë përsëri, jo të pritet serveri. */
  signedOut?: true
}

/** Sesioni me serverin ka mbaruar: gabimi i `withSession` te `app-data.ts`. */
export const isSignedOut = (error: unknown) => error instanceof Error && error.message === 'signed_out'

const CACHE_KEY = 'vrull.friends.cards'
const READ_AT_KEY = 'vrull.friends.readAt'
/** Sfida e javës së lexuar, që kopja të mos tregojë sfidën e gatshme në vend të asaj që zgjodhi grupi. */
const CHALLENGE_KEY = 'vrull.friends.challenge'

function readCache(): FriendCard[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.flatMap((row) => parseCard(row) ?? []) : []
  } catch {
    return []
  }
}

function writeCache(rows: unknown[], at: Date) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(rows))
    localStorage.setItem(READ_AT_KEY, at.toISOString())
  } catch {
    // Pa vend ose pa leje: herën tjetër lexohet nga serveri.
  }
}

/**
 * Hap Miqtë: shkruan kartën time (kur kam emër) dhe lexon grupin. Pa internet ose me gabim kthen kopjen e fundit.
 * `name`: emri i ri kur përdoruesi sapo e vuri ose e ndryshoi.
 */
export async function loadFriends(remote: FriendsRemote, store: LocalStore, userId: string, name?: string): Promise<FriendsView> {
  const monday = mondayOf(localDate(store.now()))
  try {
    // Para kartës: i hequri nuk shkruan dhe nuk lexon asgjë (V99a). Pa migrimin ende, lista është bosh.
    const removed = await remote.removed().catch(() => [] as string[])
    if (removed.includes(userId)) {
      // Kopja e fundit hiqet: pa internet i hequri nuk sheh më kartat e grupit, dhe rifreskimi i kartës ndalet.
      writeCache([], store.now())
      return { source: 'live', cards: [], myName: null, monday, challenge: DEFAULT_CHALLENGE, chosen: false, next: null, cheers: [], removedSelf: true, removedCards: [] }
    }
    const isRemoved = (row: unknown) => removed.includes(String((row as { user_id?: unknown }).user_id))
    let all = await remote.cards()
    let rows = all.filter((row) => !isRemoved(row))
    const mine = rows.map(parseCard).find((card) => card?.userId === userId) ?? null
    // Emri i Profilit (V116) është i njëjti emër i kartës: kur vendoset këtu, ruhet edhe te cilësimet.
    const settings = await settingsRow(store)
    const myName = cleanName(name ?? settings?.display_name ?? mine?.name ?? '')
    if (name !== undefined && myName !== '' && settings && settings.display_name !== myName) await store.put('user_settings', { id: settings.id, display_name: myName })
    if (myName !== '') {
      await remote.saveCard({ userId, name: myName, payload: await myCardPayload(store) })
      all = await remote.cards()
      rows = all.filter((row) => !isRemoved(row))
    }
    writeCache(rows, store.now())
    // Sfidat dhe "Bravo" (4b) janë shtesë: një dështim i tyre nuk e prish javën, mbetet sfida e gatshme.
    const nextMonday = shiftDate(monday, 7)
    const [challengeRows, cheerRows] = await Promise.all([remote.challenges([monday, nextMonday]).catch(() => null), remote.cheers(shiftDate(monday, -21)).catch(() => [])])
    const challenges = (challengeRows ?? []).flatMap((row) => parseChallenge(row) ?? [])
    const current = challenges.find((challenge) => challenge.monday === monday)
    const next = challenges.find((challenge) => challenge.monday === nextMonday)
    if (challengeRows) writeChallenge(current)
    // Sfidat nuk u lexuan: vlen ajo e kopjes për këtë javë, sepse zgjedhja e parë e javës mbetet.
    const kept = challengeRows ? null : cachedChallenge(monday)
    return {
      source: 'live',
      cards: rows.flatMap((row) => parseCard(row) ?? []),
      myName: myName === '' ? null : myName,
      monday,
      challenge: current ? { kind: current.kind, target: current.target, title: current.title } : (kept ?? DEFAULT_CHALLENGE),
      chosen: current !== undefined || kept !== null,
      next: next ? { kind: next.kind, target: next.target, title: next.title } : null,
      cheers: cheerRows.flatMap((row) => parseCheer(row) ?? []),
      removedSelf: false,
      removedCards: all.filter(isRemoved).flatMap((row) => parseCard(row) ?? []),
      ...(challengeRows || kept ? {} : { challengeUnknown: true as const }),
    }
  } catch (error) {
    return { ...cachedFriends(store, userId), ...(isSignedOut(error) ? { signedOut: true as const } : {}) }
  }
}

function writeChallenge(current: (Challenge & { monday: string }) | undefined) {
  try {
    if (current) localStorage.setItem(CHALLENGE_KEY, JSON.stringify(current))
    else localStorage.removeItem(CHALLENGE_KEY)
  } catch {
    // Pa vend ose pa leje: kopja tregon sfidën e gatshme.
  }
}

function cachedChallenge(monday: string): Challenge | null {
  try {
    const { monday: week, ...rest } = JSON.parse(safeRead(CHALLENGE_KEY) ?? 'null') ?? {}
    const row = week === monday ? parseChallenge({ monday, ...rest }) : null
    return row ? { kind: row.kind, target: row.target, title: row.title } : null
  } catch {
    return null
  }
}

/**
 * E hëna e javës së kopjes: kartat mbajnë numrat e javës kur u lexuan, dhe te një javë e re të gjithë do të dilnin me zero.
 * Kopja e një versioni më të vjetër nuk e mban kohën; atëherë javën e thotë karta më e re.
 */
function copyMonday(cards: readonly FriendCard[], readAt: string | null, now: Date): string {
  if (cards.length === 0) return mondayOf(localDate(now))
  const stamps = readAt ? [readAt] : cards.map((card) => card.updatedAt)
  const at = Math.max(...stamps.map((stamp) => Date.parse(stamp)).filter(Number.isFinite))
  return mondayOf(localDate(Number.isFinite(at) ? new Date(at) : now))
}

/** Java siç ishte herën e fundit, nga telefoni (V180): del menjëherë kur hapet Miqtë, dhe mbetet kur serveri nuk përgjigjet. */
export function cachedFriends(store: Pick<LocalStore, 'now'>, userId: string): FriendsView {
  const cards = readCache()
  const readAt = safeRead(READ_AT_KEY)
  const monday = copyMonday(cards, readAt, store.now())
  const challenge = cachedChallenge(monday)
  return {
    source: cards.length > 0 ? 'cached' : 'empty',
    cards,
    myName: cards.find((card) => card.userId === userId)?.name ?? null,
    monday,
    challenge: challenge ?? DEFAULT_CHALLENGE,
    chosen: challenge !== null,
    next: null,
    cheers: [],
    removedSelf: false,
    removedCards: [],
    ...(readAt ? { readAt } : {}),
    ...(challenge ? {} : { challengeUnknown: true as const }),
  }
}

/** Heq kartën e një miku nga kopja (V99a): i hequri nuk del më te Miqtë, edhe kur leximi i radhës nuk merr përgjigje. */
export function forgetFriend(friendId: string) {
  try {
    const rows = JSON.parse(safeRead(CACHE_KEY) ?? '[]') as unknown
    if (Array.isArray(rows)) localStorage.setItem(CACHE_KEY, JSON.stringify(rows.filter((row: { user_id?: unknown } | null) => row?.user_id !== friendId)))
  } catch {
    // Pa vend ose pa leje: karta hiqet me leximin e radhës nga serveri.
  }
}

function safeRead(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Emri im te miqtë nga kopja e fundit e kartave (pa rrjet); null kur s'kam kartë. Për rishkrimin e heshtur të kartës. */
export function cachedMyName(userId: string): string | null {
  return readCache().find((card) => card.userId === userId)?.name ?? null
}

/** Vendos sfidën (V89, V91): për këtë javë kur s'ka ende, përndryshe për javën tjetër. Kthen javën ku u vendos, ose null kur të dyja janë zënë. */
export async function chooseChallenge(remote: FriendsRemote, view: Pick<FriendsView, 'monday' | 'chosen'>, challenge: Challenge): Promise<string | null> {
  const mondays = view.chosen ? [shiftDate(view.monday, 7)] : [view.monday, shiftDate(view.monday, 7)]
  for (const monday of mondays) {
    if (!(await remote.setChallenge(monday, challenge))) continue
    // Miqtë hapen me kopjen: sfida e sapozgjedhur duhet të jetë aty.
    if (monday === view.monday) writeChallenge({ monday, ...challenge })
    return monday
  }
  return null
}
