import { clampProtocol, endedAt, finalMinutes, type IntervalProtocol, type IntervalRun, isRun, type ProtocolId } from '@/program/intervals'
import { addCardio, type CardioKind, cardioDateAt } from './cardio'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Intervalet (V235): "Të miat" te `user_settings.reminders.intervals` (sinkronizohet dhe hyn te kopja, si cilësimet
// e tjera të reja); numërimi që ecën dhe tingulli vetëm në telefon. Lloji dhe intensiteti i shënimit janë ata që
// pranon `cardio_logs`.

const KEY = 'intervals'
const RUN_KEY = 'intervals.run'
const SOUND_KEY = 'intervals.sound'

export const INTERVAL_KINDS = ['run', 'cycle', 'row', 'jump_rope'] as const satisfies readonly CardioKind[]
export type IntervalKind = (typeof INTERVAL_KINDS)[number]

export async function readCustomProtocol(store: LocalStore): Promise<IntervalProtocol> {
  const reminders = (await settingsRow(store))?.reminders
  return clampProtocol(reminders && typeof reminders === 'object' ? (reminders as Record<string, unknown>)[KEY] : null)
}

export async function saveCustomProtocol(store: LocalStore, protocol: IntervalProtocol) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', { [KEY]: { ...clampProtocol(protocol) } })
}

export async function readRun(store: LocalStore): Promise<IntervalRun | null> {
  const value = await store.readDevice(RUN_KEY)
  return isRun(value) ? value : null
}

export const writeRun = (store: LocalStore, run: IntervalRun | null) => store.writeDevice(RUN_KEY, run)

export const readSound = async (store: LocalStore) => (await store.readDevice(SOUND_KEY)) !== false

export const writeSound = (store: LocalStore, on: boolean) => store.writeDevice(SOUND_KEY, on)

/**
 * Shënon minutat e bëra si kardio të fortë, te dita kur nisi; false kur janë nën gjysmë minute. `logged_at` është fundi,
 * jo nisja: Health Connect e merr fillimin duke zbritur minutat.
 */
export async function logRun(store: LocalStore, run: IntervalRun, kind: IntervalKind): Promise<boolean> {
  const minutes = finalMinutes(run)
  if (minutes < 1) return false
  const date = await cardioDateAt(store, new Date(run.startedAt))
  await addCardio(store, date, { kind, minutes: Math.min(600, minutes), distanceKm: null, intensity: 'vigorous' }, new Date(endedAt(run)))
  return true
}

/** Protokolli i zgjedhur herën e fundit, që faqja të hapet te ai. */
const LAST_KEY = 'intervals.last'
export const readLastProtocol = async (store: LocalStore): Promise<ProtocolId> => {
  const value = await store.readDevice(LAST_KEY)
  return value === 'thirty' || value === 'fourByFour' || value === 'custom' ? value : 'tabata'
}
export const writeLastProtocol = (store: LocalStore, id: ProtocolId) => store.writeDevice(LAST_KEY, id)
