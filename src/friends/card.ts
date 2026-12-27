// Karta e mikut (V86, V87; bordet 17 dhe 20 te kanavaca "Vrull - Propozimi UX"): çfarë sheh grupi për një person.
// Karta është një kopje e ngushtë që çdo telefon e shkruan vetë te `friend_cards`: emri, programi, stërvitjet e
// mbyllura, rekordet dhe vargu. Miku lexon vetëm kartën, kurrë setet, peshën, matjet, fotot apo ushqimin (V5).
// Rreshtat e të tjerëve vijnë nga serveri dhe trajtohen si të dhëna të pabesuara: `parseCard` mban vetëm fushat e
// njohura, me gjatësi dhe numra brenda kufijve.

import { isAvatar } from '@/lib/avatar'
import { freeThemes } from '@/progress/free-name'

export interface FriendSession {
  /** Data e stërvitjes, "2026-12-07". */
  date: string
  /** Emri i ditës së programit, siç ruhet ("Gjoks, triceps, pulpa"). */
  dayName: string
  /** Minutat e matura; null kur stërvitja u shënua më pas (V74). */
  minutes: number | null
  /** Setet e punës. */
  sets: number
  /** `programs.template` i programit të seancës; mungon te kartat e vjetra. */
  template?: string
  /**
   * Stërvitje e lirë (V231d): shenja e emrit nga muskujt, që del në gjuhën time (`shownDayName`). `dayName` e ka të shkruar
   * shqip për telefonat e vjetër, dhe mbetet çelësi i "Bravo".
   */
  freeName?: string
}

/** Emri i stërvitjes për `programDayName`. */
export const shownDayName = (session: Pick<FriendSession, 'dayName' | 'freeName'>) => session.freeName ?? session.dayName

/** Programi i mikut me pjesët veç, që emri dhe java të dalin në gjuhën time; `program` mbetet për telefonat e vjetër. */
export interface FriendProgramme {
  name: string
  template: string | null
  blockName: string
  blockWeeks: number
  week: number
  run: number
}

export interface FriendRecord {
  exercise: string
  weightKg: number
  reps: number
  e1rmKg: number
  date: string
}

export interface FriendCard {
  userId: string
  name: string
  /** Fotoja e profilit (V116): data URL JPEG deri 16 000 shenja; null pa foto, atëherë inicialet. */
  avatar: string | null
  /** "Shortcut to Size · Java 3"; bosh pa program aktiv. */
  program: string
  /** Null te kartat e vjetra dhe pa program aktiv. */
  programme: FriendProgramme | null
  /** Javë rresht me qëllimin e stërvitjes të arritur. */
  streakWeeks: number
  /** Rekordet gjithsej (një për ushtrim për seancë, vetëm kur thyhet një më i mirë i mëparshëm). */
  recordsTotal: number
  /** Më e reja e para; të shumtën `MAX_SESSIONS`. */
  sessions: FriendSession[]
  /** Më i riu i pari; të shumtën `MAX_RECORDS`. */
  records: FriendRecord[]
  /** Numrat e javës për sfidat (V90); null kur telefoni i personit s'i ka shkruar ende. */
  week: FriendWeek | null
  updatedAt: string
}

/**
 * Java e tanishme në numra, për sfidat e ushqimit, proteinës, ujit dhe rekordeve (V90). Vetëm sa ditë, kurrë çfarë
 * u hëngër ose sa (V5): numrat vlejnë vetëm për javën `monday`.
 */
export interface FriendWeek {
  monday: string
  foodDays: number
  proteinDays: number
  waterDays: number
  records: number
}

/** Sa stërvitje mban karta: mbulon javën e tanishme dhe të kaluarën edhe me 7 stërvitje në javë. */
export const MAX_SESSIONS = 14
export const MAX_RECORDS = 6
export const NAME_MAX = 24

const DATE = /^\d{4}-\d{2}-\d{2}$/
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const count = (value: unknown, max: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : 0)
const amount = (value: unknown, max: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value * 10) / 10)) : 0)

/** Emri i ditës, bllokut ose programit: hapësira në fund mbetet, se thotë "e shkroi përdoruesi" (`typedName`). */
const programText = (value: unknown, max: number) => {
  const clean = text(value, max)
  return clean && String(value).endsWith(' ') ? `${clean} ` : clean
}

/** Shablloni për emrat e kartës: telefonat e vjetër s'e dërgojnë, dhe emrat e Shortcut to Size përkthehen si më parë. */
export const cardTemplate = (template: string | null | undefined) => template ?? 'shortcut_to_size'

/** Emri te miqtë: pa hapësira anash, të shumtën `NAME_MAX` shenja; bosh = pa emër. */
export const cleanName = (value: unknown) => text(value, NAME_MAX)

/** Rreshti i `friend_cards` si kartë; null kur s'ka përdorues ose emër. */
export function parseCard(row: unknown): FriendCard | null {
  if (typeof row !== 'object' || row === null) return null
  const raw = row as { user_id?: unknown; name?: unknown; payload?: unknown; updated_at?: unknown }
  const name = cleanName(raw.name)
  if (typeof raw.user_id !== 'string' || raw.user_id === '' || name === '') return null
  const payload = (typeof raw.payload === 'object' && raw.payload !== null ? raw.payload : {}) as Record<string, unknown>
  const sessions = (Array.isArray(payload.sessions) ? payload.sessions : [])
    .flatMap((item): FriendSession[] => {
      const entry = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>
      if (typeof entry.date !== 'string' || !DATE.test(entry.date)) return []
      const template = text(entry.template, 40)
      const freeName = text(entry.freeName, 60)
      return [{ date: entry.date, dayName: programText(entry.dayName, 60), minutes: entry.minutes === null || entry.minutes === undefined ? null : count(entry.minutes, 600), sets: count(entry.sets, 200), ...(template ? { template } : {}), ...(freeThemes(freeName) ? { freeName } : {}) }]
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_SESSIONS)
  const records = (Array.isArray(payload.records) ? payload.records : [])
    .flatMap((item): FriendRecord[] => {
      const entry = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>
      const exercise = text(entry.exercise, 60)
      if (typeof entry.date !== 'string' || !DATE.test(entry.date) || exercise === '') return []
      return [{ exercise, weightKg: amount(entry.weightKg, 999), reps: count(entry.reps, 999), e1rmKg: amount(entry.e1rmKg, 999), date: entry.date }]
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_RECORDS)
  const rawWeek = (typeof payload.week === 'object' && payload.week !== null ? payload.week : null) as Record<string, unknown> | null
  const week: FriendWeek | null =
    rawWeek && typeof rawWeek.monday === 'string' && DATE.test(rawWeek.monday)
      ? { monday: rawWeek.monday, foodDays: count(rawWeek.foodDays, 7), proteinDays: count(rawWeek.proteinDays, 7), waterDays: count(rawWeek.waterDays, 7), records: count(rawWeek.records, 99) }
      : null
  const rawProgramme = (typeof payload.programme === 'object' && payload.programme !== null ? payload.programme : {}) as Record<string, unknown>
  const programme: FriendProgramme | null = text(rawProgramme.name, 80)
    ? {
        name: programText(rawProgramme.name, 80),
        template: text(rawProgramme.template, 40) || null,
        blockName: programText(rawProgramme.blockName, 60),
        blockWeeks: count(rawProgramme.blockWeeks, 99),
        week: count(rawProgramme.week, 99),
        run: count(rawProgramme.run, 99),
      }
    : null
  return {
    userId: raw.user_id,
    name,
    avatar: isAvatar(payload.avatar) ? payload.avatar : null,
    program: text(payload.program, 80),
    programme,
    streakWeeks: count(payload.streakWeeks, 999),
    recordsTotal: count(payload.recordsTotal, 9999),
    sessions,
    records,
    week,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : '',
  }
}

const addDays = (date: string, days: number) => {
  const next = new Date(`${date}T12:00:00`)
  next.setDate(next.getDate() + days)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
}

/**
 * Stërvitjet e kartës brenda javës që nis të hënën `monday`. Edhe të lirat (V231c): grupi mat sa herë u stërvit secili (V89),
 * jo programin e tij, ndaj këtu mund të dalë më shumë se te "N nga 4" i qëllimeve të javës.
 */
export function weekCount(card: Pick<FriendCard, 'sessions'>, monday: string): number {
  const sunday = addDays(monday, 6)
  return card.sessions.filter((session) => session.date >= monday && session.date <= sunday).length
}

export interface RankedFriend {
  card: FriendCard
  rank: number
  count: number
  me: boolean
}

/**
 * Renditja e javës (V87, V89): më shumë pikë te sfida (pa `score`, stërvitjet e mbyllura), pastaj vargu më i
 * gjatë, pastaj emri. Numri i njëjtë jep të njëjtin vend ("1, 1, 3").
 */
export function rankWeek(cards: readonly FriendCard[], monday: string, meId: string | null, score: (card: FriendCard) => number = (card) => weekCount(card, monday)): RankedFriend[] {
  const rows = cards
    .map((card) => ({ card, count: score(card), me: card.userId === meId }))
    .sort((a, b) => b.count - a.count || b.card.streakWeeks - a.card.streakWeeks || a.card.name.localeCompare(b.card.name))
  let rank = 0
  return rows.map((row, index) => {
    if (index === 0 || row.count !== rows[index - 1].count) rank = index + 1
    return { ...row, rank }
  })
}

/** Kodi i ftesës: 8 shenja pa 0, O, 1, I dhe L, që të mos ngatërrohen kur diktohen. */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const INVITE_LENGTH = 8
export const INVITE_DAYS = 7

export function newInviteCode(random: (max: number) => number = (max) => crypto.getRandomValues(new Uint32Array(1))[0] % max): string {
  return Array.from({ length: INVITE_LENGTH }, () => INVITE_ALPHABET[random(INVITE_ALPHABET.length)]).join('')
}

/** Kodi siç shkruhet nga miku ("abcd efgh", "ABCD-EFGH") → "ABCDEFGH"; null kur s'është kod. */
export function normalizeInviteCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.toUpperCase().replace(/[\s-]/g, '')
  return code.length === INVITE_LENGTH && [...code].every((char) => INVITE_ALPHABET.includes(char)) ? code : null
}

/** "ABCDEFGH" → "ABCD-EFGH" për ekran dhe për mesazhin që dërgohet. */
export const showInviteCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** "Arbri Hoxha" → "AH"; një fjalë → shkronja e parë. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

/** Nga e shkarkon miku app-in: Release-i i fundit në GitHub (repo-ja është publike; vendim i 29.11.2026). */
export const DOWNLOAD_LINK = 'https://github.com/keyeser33-hash/Vrull/releases/latest'
