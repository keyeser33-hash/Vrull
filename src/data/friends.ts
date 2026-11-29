import { cleanName, type FriendCard, type FriendRecord, type FriendSession, MAX_RECORDS, MAX_SESSIONS, parseCard } from '@/friends/card'
import { localDate } from '@/lib/calendar'
import { recordsAtTheTime, sessionRecords } from '@/progress/history'
import { mondayOf } from '@/progress/weekly-goals'
import type { LocalStore } from './store'
import { sessionSummary, trainingHistory, trainingSnapshot } from './training'
import { weekSummary } from './weekly-goals'

// Miqtë, vala 4a (V84–V88). Telefoni shkruan kartën e vet te `friend_cards` dhe lexon kartat e grupit; asgjë nuk
// kalon nga baza lokale, ndaj ekrani do internet dhe mban një kopje të fundit për kur s'ka. Karta ndërtohet këtu
// nga të dhënat lokale dhe mban vetëm çfarë V5 e bën të dukshme: programin, stërvitjet e mbyllura (emri, minutat,
// setet), rekordet dhe vargun. Pesha, matjet, fotot dhe ushqimi nuk lexohen fare këtu.

export interface CardPayload {
  program: string
  streakWeeks: number
  recordsTotal: number
  sessions: FriendSession[]
  records: FriendRecord[]
}

/** Karta ime nga të dhënat e telefonit. */
export async function myCardPayload(store: LocalStore): Promise<CardPayload> {
  const today = localDate(store.now())
  const [snapshot, history, rows, week] = await Promise.all([trainingSnapshot(store), trainingHistory(store), store.all('workout_sessions'), weekSummary(store, mondayOf(today))])
  const completed = rows.filter((row) => row.status === 'completed').sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.ended_at ?? '').localeCompare(String(a.ended_at ?? '')))
  const summaries = (await Promise.all(completed.slice(0, MAX_SESSIONS).map((row) => sessionSummary(store, row.id)))).filter((summary) => summary !== null)
  const dateOf = new Map(completed.map((row) => [row.id, String(row.date).slice(0, 10)]))
  // Rekord është vetëm një më i mirë i thyer: seti i parë i një ushtrimi nuk numërohet.
  const atTheTime = recordsAtTheTime(history.sets)
  const recordsTotal = completed.reduce((sum, row) => sum + sessionRecords(history.sets, row.id, atTheTime).filter((record) => record.previousBestKg > 0).length, 0)
  return {
    program: snapshot ? `${snapshot.programName} · ${snapshot.label}` : '',
    streakWeeks: week?.streak ?? 0,
    recordsTotal,
    sessions: summaries.map((summary) => ({
      date: dateOf.get(summary.id) ?? today,
      dayName: summary.dayName,
      minutes: summary.durationSeconds === null ? null : Math.max(1, Math.round(summary.durationSeconds / 60)),
      sets: summary.workSets,
    })),
    records: summaries
      .flatMap((summary) =>
        summary.records.filter((record) => record.previousBestKg > 0).map((record) => ({ exercise: record.exerciseName, weightKg: record.weightKg, reps: record.reps, e1rmKg: Math.round(record.e1rmKg * 10) / 10, date: dateOf.get(summary.id) ?? today })),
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

export type RedeemProblem = 'bad_request' | 'weak_password' | 'invalid_code' | 'expired' | 'used' | 'full' | 'email_taken' | 'offline' | 'failed'

/** Pjesa e serverit që përdor Miqtë; `app-data.ts` e lidh me Supabase-in, provat me një kopje në kujtesë. */
export interface FriendsRemote {
  /** Rreshtat e `friend_cards`, të papastruar. */
  cards(): Promise<unknown[]>
  saveCard(card: { userId: string; name: string; payload: CardPayload }): Promise<void>
  invites(): Promise<FriendInvite[]>
  createInvite(code: string, expiresAt: string): Promise<void>
  removeInvite(id: string): Promise<void>
  redeem(request: { code: string; email: string; password: string; name: string }): Promise<{ ok: true } | { ok: false; problem: RedeemProblem }>
}

export interface FriendsView {
  /** 'live': sapo u lexua; 'cached': kopja e fundit, pa internet ose me gabim; 'empty': asnjë kopje. */
  source: 'live' | 'cached' | 'empty'
  cards: FriendCard[]
  /** Emri im te miqtë; null derisa të vihet (V88). */
  myName: string | null
  monday: string
}

const CACHE_KEY = 'vrull.friends.cards'

function readCache(): FriendCard[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.flatMap((row) => parseCard(row) ?? []) : []
  } catch {
    return []
  }
}

function writeCache(rows: unknown[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(rows))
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
    let rows = await remote.cards()
    const mine = rows.map(parseCard).find((card) => card?.userId === userId) ?? null
    const myName = cleanName(name ?? mine?.name ?? '')
    if (myName !== '') {
      await remote.saveCard({ userId, name: myName, payload: await myCardPayload(store) })
      rows = await remote.cards()
    }
    writeCache(rows)
    return { source: 'live', cards: rows.flatMap((row) => parseCard(row) ?? []), myName: myName === '' ? null : myName, monday }
  } catch {
    const cards = readCache()
    return { source: cards.length > 0 ? 'cached' : 'empty', cards, myName: cards.find((card) => card.userId === userId)?.name ?? null, monday }
  }
}
