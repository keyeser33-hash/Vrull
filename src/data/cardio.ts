import { localDate, shiftDate } from '@/lib/calendar'
import { numberOrNull } from '@/lib/number'
import { foodDate } from '@/nutrition/food-day'
import { readProfile } from './profile'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { trainingSaved } from './training-saved'

// Kardio (V112, SPEC §0.3k): ecje, vrapim, biçikletë dhe të tjera, të shënuara më vete (nuk janë sete dhe nuk hyjnë
// te vëllimi). Rreshtat: `cardio_logs` me datën e ditës së ushqimit (V46), të sinkronizuar. Kaloritë nuk llogariten.

export const CARDIO_KINDS = ['walk', 'run', 'cycle', 'elliptical', 'row', 'swim', 'stairs', 'jump_rope', 'hike', 'other'] as const
export type CardioKind = (typeof CARDIO_KINDS)[number]
export type CardioIntensity = 'moderate' | 'vigorous'

export const MIN_MINUTES = 1
export const MAX_MINUTES = 600
export const MAX_DISTANCE_KM = 300
/** Qëllimi javor (OBSH 2020): 150 minuta mesatare, ku minuta e fortë vlen dy. */
export const CARDIO_WEEK_GOAL = 150
export const DEFAULT_MINUTES = 30
export const MINUTES_STEP = 5

const DISTANCE_KINDS: readonly CardioKind[] = ['walk', 'run', 'cycle', 'row', 'swim', 'hike']
const VIGOROUS_KINDS: readonly CardioKind[] = ['run', 'jump_rope', 'stairs']

export const hasDistance = (kind: CardioKind) => DISTANCE_KINDS.includes(kind)
export const defaultIntensity = (kind: CardioKind): CardioIntensity => (VIGOROUS_KINDS.includes(kind) ? 'vigorous' : 'moderate')

export interface CardioInput {
  kind: CardioKind
  minutes: number
  /** Null kur nuk u dha ose lloji s'ka distancë. */
  distanceKm: number | null
  intensity: CardioIntensity
}

export interface CardioEntry extends CardioInput {
  id: string
  date: string
  loggedAt: string
}

/** Vlera e pastruar, ose null kur është jashtë kufijve (minutat 1–600 të plota, distanca 0–300 me dy shifra). */
export function checkCardio(input: CardioInput): CardioInput | null {
  if (!CARDIO_KINDS.includes(input.kind)) return null
  if (input.intensity !== 'moderate' && input.intensity !== 'vigorous') return null
  if (!Number.isInteger(input.minutes) || input.minutes < MIN_MINUTES || input.minutes > MAX_MINUTES) return null
  let distanceKm: number | null = null
  if (hasDistance(input.kind) && input.distanceKm !== null) {
    if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0 || input.distanceKm > MAX_DISTANCE_KM) return null
    distanceKm = Math.round(input.distanceKm * 100) / 100
    if (distanceKm > MAX_DISTANCE_KM) return null
  }
  return { kind: input.kind, minutes: input.minutes, distanceKm, intensity: input.intensity }
}

/** Minutat e javës: ato të forta numërohen dy herë. */
export const weightedMinutes = (entries: readonly Pick<CardioInput, 'minutes' | 'intensity'>[]) =>
  entries.reduce((total, entry) => total + entry.minutes * (entry.intensity === 'vigorous' ? 2 : 1), 0)

export const toCardioEntry = (row: LocalRow): CardioEntry => ({
  id: row.id,
  date: String(row.date),
  kind: String(row.kind) as CardioKind,
  minutes: Number(row.minutes),
  distanceKm: numberOrNull(row.distance_km),
  intensity: row.intensity === 'vigorous' ? 'vigorous' : 'moderate',
  loggedAt: String(row.logged_at),
})

const byTime = (a: CardioEntry, b: CardioEntry) => a.loggedAt.localeCompare(b.loggedAt)

/** Shton një shënim; kthen id-në. Hedh gabim kur vlera është jashtë kufijve. */
export async function addCardio(store: LocalStore, date: string, input: CardioInput, at: Date = store.now()): Promise<string> {
  const checked = checkCardio(input)
  if (!checked) throw new Error('Kardio jashtë kufijve')
  const row = await store.put('cardio_logs', {
    date,
    kind: checked.kind,
    minutes: checked.minutes,
    distance_km: checked.distanceKm,
    intensity: checked.intensity,
    logged_at: at.toISOString(),
  })
  // Health Connect (V126): pas ruajtjes, pa e pritur.
  trainingSaved({ kind: 'cardio', entry: toCardioEntry(row) })
  return row.id
}

/** Ndryshon një shënim; false kur vlera është jashtë kufijve ose shënimi nuk ekziston. */
export async function updateCardio(store: LocalStore, id: string, input: CardioInput): Promise<boolean> {
  const checked = checkCardio(input)
  if (!checked || !(await store.get('cardio_logs', id))) return false
  const row = await store.put('cardio_logs', { id, kind: checked.kind, minutes: checked.minutes, distance_km: checked.distanceKm, intensity: checked.intensity })
  // E njëjta id: Health Connect përditëson rreshtin që shkroi më parë.
  trainingSaved({ kind: 'cardio', entry: toCardioEntry(row) })
  return true
}

export async function removeCardio(store: LocalStore, id: string) {
  await store.remove('cardio_logs', id)
  // Health Connect (V126): ExerciseSession-i i kësaj kardioje fshihet gjithashtu, pa e pritur.
  trainingSaved({ kind: 'removed', id })
}

export async function cardioDay(store: LocalStore, date: string): Promise<CardioEntry[]> {
  return (await store.where('cardio_logs', 'date', date)).map(toCardioEntry).sort(byTime)
}

export async function cardioEntry(store: LocalStore, id: string): Promise<CardioEntry | null> {
  const row = await store.get('cardio_logs', id)
  return row ? toCardioEntry(row) : null
}

export interface CardioWeek {
  monday: string
  entries: CardioEntry[]
  /** Minutat e shënuara. */
  minutes: number
  /** Minutat kundrejt qëllimit: ato të forta dy herë. */
  weighted: number
}

/**
 * Data që numëron për javën e qëllimeve (V145): shënimi ruan ditën e ushqimit (V46), por qëllimet e javës ndjekin
 * datën kalendarike, si seancat. Një kardio e shënuar për ditën e ushqimit që po vazhdon (e hënë 00:30, ende e diel
 * për ushqimin) numërohet atje ku do të numëronte një stërvitje e mbyllur në atë orë: te e hëna.
 */
export function goalDate(entry: Pick<CardioEntry, 'date' | 'loggedAt'>, wakeTime: string): string {
  const logged = new Date(entry.loggedAt)
  if (Number.isNaN(logged.getTime())) return entry.date
  const calendar = localDate(logged)
  return calendar !== entry.date && foodDate(logged, wakeTime) === entry.date && calendar > entry.date ? calendar : entry.date
}

/** Java kalendarike e hënë–e diel (e njëjta si te qëllimet e javës). */
export async function cardioWeek(store: LocalStore, monday: string): Promise<CardioWeek> {
  const end = shiftDate(monday, 6)
  const wake = (await readProfile(store)).wakeTime
  const entries = (await store.all('cardio_logs'))
    .map(toCardioEntry)
    .filter((entry) => {
      const date = goalDate(entry, wake)
      return date >= monday && date <= end
    })
    .sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b))
  return { monday, entries, minutes: entries.reduce((total, entry) => total + entry.minutes, 0), weighted: weightedMinutes(entries) }
}

/** Dita e ushqimit (V46) e një çasti, p.sh. e mbylljes së seancës: data e kardios që shtohet pas stërvitjes. */
export async function cardioDateAt(store: LocalStore, at: Date): Promise<string> {
  return foodDate(at, (await readProfile(store)).wakeTime)
}
