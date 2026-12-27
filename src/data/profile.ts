import { localDate } from '@/lib/calendar'
import type { LocalStore } from './store'
import { settingsRow } from './settings-row'
import { keepPastTrainingDays } from './targets-profile'
import { ensureProgramState, ensureShortcutToSize } from './training'

// Profili i stërvitjes (SPEC §3a): pesha, ditët dhe ora e stërvitjes, zgjimi dhe gjumi,
// programi aktiv. Hyrja e parë i vendos; Cilësimet i ndryshojnë. Programi: training.ts.

export interface Profile {
  weightKg: number | null
  /** Ditët ISO: 1 = e hënë ... 7 = e diel. */
  trainingDays: number[]
  trainingTime: string
  wakeTime: string
  sleepTime: string
}

/** Profili siç lexohet: edhe data e peshës së fundit dhe nëse orët e stërvitjes ndryshojnë sipas ditës (V209). */
export interface ProfileView extends Profile {
  /** Data e matjes nga vjen `weightKg`; null pa peshë. */
  weightDate: string | null
  /** Ditët e stërvitjes kanë orë të ndryshme (V35, V76): `trainingTime` është vetëm e ditës së parë. */
  timesVary: boolean
}

export const DEFAULT_PROFILE: Profile = {
  weightKg: null,
  trainingDays: [1, 2, 4, 5],
  trainingTime: '18:00',
  wakeTime: '07:00',
  sleepTime: '23:00',
}

export { localDate }

/** Pesha në kg nga teksti i përdoruesit ("80,5" ose "80.5"), ose null kur nuk vlen (30–300 kg). */
export function parseWeight(text: string): number | null {
  const normalized = text.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null
  const value = Number(normalized)
  return value >= 30 && value <= 300 ? value : null
}

export function isTime(text: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text)
}

async function saveTodayWeight(store: LocalStore, weightKg: number, now: () => Date) {
  const date = localDate(now())
  const [existing] = await store.where('body_measurements', 'date', date)
  await store.put('body_measurements', { id: existing?.id, date, weight_kg: weightKg })
}

const timesFor = (days: number[], time: string) => Object.fromEntries(days.map((day) => [String(day), time]))

export async function completeOnboarding(
  store: LocalStore,
  profile: Omit<Profile, 'weightKg'> & { weightKg: number },
  now: () => Date = () => new Date(),
  /** Programi i ndërtuar te "Ndërto timin" (V2-E1-10); pa të, Shortcut to Size. */
  programId?: string,
  /** Ruajtjet e tjera të hapave të parë (objektivat, vaktet…): ekzekutohen para se profili të shënohet i plotësuar (V152). */
  setup?: () => Promise<void>,
) {
  const program = programId ? { id: programId } : await ensureShortcutToSize(store)
  if (programId) {
    await store.put('programs', { id: programId, draft: false })
    await ensureProgramState(store, programId)
  }
  await saveTodayWeight(store, profile.weightKg, now)
  const existing = await settingsRow(store)
  const saved = await store.put('user_settings', {
    id: existing?.id,
    training_days: profile.trainingDays,
    training_times: timesFor(profile.trainingDays, profile.trainingTime),
    wake_time: profile.wakeTime,
    sleep_time: profile.sleepTime,
    active_program_id: program.id,
    ...(existing?.onboarded_at ? { onboarded_at: existing.onboarded_at } : {}),
  })
  // Porta (gate.tsx) e hap Sot sapo `onboarded_at` shkruhet; ajo shkruhet e fundit, që Sot të lexojë gjithçka të ruajtur.
  if (setup) await setup()
  if (!existing?.onboarded_at) await store.put('user_settings', { id: saved.id, onboarded_at: now().toISOString() })
}

export async function readProfile(store: LocalStore): Promise<ProfileView> {
  const settings = await settingsRow(store)
  const measurements = (await store.all('body_measurements'))
    .filter((row) => row.weight_kg !== null && row.weight_kg !== undefined)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  const days = (settings?.training_days as number[] | undefined) ?? DEFAULT_PROFILE.trainingDays
  const times = (settings?.training_times as Record<string, string> | undefined) ?? {}
  const trainingTime = times[String(days[0])] ?? DEFAULT_PROFILE.trainingTime
  return {
    weightKg: measurements[0] ? Number(measurements[0].weight_kg) : null,
    weightDate: measurements[0] ? String(measurements[0].date).slice(0, 10) : null,
    trainingDays: days,
    trainingTime,
    timesVary: days.some((day) => isTime(times[String(day)] ?? '') && times[String(day)] !== trainingTime),
    wakeTime: (settings?.wake_time as string | undefined)?.slice(0, 5) ?? DEFAULT_PROFILE.wakeTime,
    sleepTime: (settings?.sleep_time as string | undefined)?.slice(0, 5) ?? DEFAULT_PROFILE.sleepTime,
  }
}

/**
 * Ndryshon një ose më shumë vlera. Një orë stërvitjeje e ndryshuar vlen për çdo ditë, vetëm sa kohë të gjitha
 * ditët kanë një orë: orët që ndryshojnë sipas ditës nuk mbishkruhen kurrë këtu (V209), ato ndryshohen te Oraret e
 * vakteve (V35). Përndryshe çdo ditë mban orën e saj dhe një ditë e re merr orën e ditës së parë.
 */
export async function updateProfile(store: LocalStore, patch: Partial<Profile>, now: () => Date = () => new Date()) {
  if (patch.weightKg !== undefined && patch.weightKg !== null) await saveTodayWeight(store, patch.weightKg, now)
  const settings = await settingsRow(store)
  if (!settings) return
  const current = await readProfile(store)
  const days = patch.trainingDays ?? current.trainingDays
  const saved = (settings.training_times as Record<string, string> | undefined) ?? {}
  const kept = (day: number) => (isTime(saved[String(day)] ?? '') ? saved[String(day)] : undefined)
  const first = kept(days[0]) ?? current.trainingTime
  const times =
    patch.trainingTime !== undefined && patch.trainingTime !== current.trainingTime && !current.timesVary
      ? timesFor(days, patch.trainingTime)
      : Object.fromEntries(days.map((day) => [String(day), kept(day) ?? first]))
  await keepPastTrainingDays(store, days, localDate(now()))
  await store.put('user_settings', {
    id: settings.id,
    training_days: days,
    training_times: times,
    wake_time: patch.wakeTime ?? current.wakeTime,
    sleep_time: patch.sleepTime ?? current.sleepTime,
  })
}
