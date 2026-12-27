import { localDate, shiftDate } from '@/lib/calendar'
import { oldPickKeys, parseTodayPick, pickedWorkout, type TodayPick, todayPickKey } from '@/program/today-pick'
import type { Pointer } from '@/program/types'
import { workoutKey } from './lighter-day'
import { FORGOTTEN_AFTER_HOURS, isCancelled, isFree, samePlace } from './session-days'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'

// "Bëje sot këtë" në bazë (V242): çelësi i datës te `user_settings.reminders` dhe pyetja e vetme "cila është stërvitja e
// sotme" (`todayPointer`). Radha e ruajtur (`program_state`) nuk preket. Skedar pa varësi nga training.ts, që ai
// ta lexojë pa cikël; butoni dhe fleta: `today-workout.ts`.

/** Sa kohë pas mesnate një seancë e zgjedhur dhe e nisur pa asnjë set mbetet ajo e sotmja. */
const EMPTY_HOLDS_MS = 4 * 3_600_000

/**
 * Seanca e programit që është në ekran (V264c): e hapur me sete dhe e nisur para më pak se 12 orësh. Ajo vjen para
 * gjithçkaje, edhe kur telefoni tjetër ndërroi ditën, radhën ose programin aktiv. Me dy të tilla, ajo e setit të fundit.
 * Edhe "e kapërcyera" me sete: këtu kapërcimi ofrohet vetëm para setit të parë, ndaj ai erdhi nga telefoni tjetër.
 * Jo dyfishi i një stërvitjeje që u mbyll si e bërë pas setit të tij të fundit.
 */
export async function runningSession(store: LocalStore): Promise<LocalRow | null> {
  const since = store.now().getTime() - FORGOTTEN_AFTER_HOURS * 3_600_000
  let found: LocalRow | null = null
  let latest = -Infinity
  const sessions = await store.all('workout_sessions')
  for (const row of sessions) {
    if ((row.status !== 'in_progress' && row.status !== 'skipped') || isFree(row) || !(Date.parse(String(row.started_at)) > since)) continue
    const last = Math.max(...(await store.where('set_logs', 'session_id', row.id)).map((set) => Date.parse(String(set.logged_at))))
    if (!(last > latest)) continue
    if (sessions.some((other) => other.status === 'completed' && samePlace(other, row) && Date.parse(String(other.ended_at)) >= last)) continue
    ;[found, latest] = [row, last]
  }
  return found
}

/** Vendi i seancës në ekran si tregues i këtij programi; null kur s'ka, ose blloku a dita s'ekzistojnë më. */
async function runningPointer(store: LocalStore, programId: string, days: readonly { id: string }[]): Promise<Pointer | null> {
  const row = await runningSession(store)
  if (row?.program_id !== programId || !days.some((day) => day.id === row.day_id) || !(await store.get('program_blocks', String(row.block_id)))) return null
  return { run: Number(row.run ?? 1), blockId: String(row.block_id), week: Number(row.week), dayId: String(row.day_id), completed: false }
}

/** Zgjedhja e sotme (kalendari) e programit aktiv; null kur nuk ka. */
export async function readTodayPick(store: LocalStore): Promise<TodayPick | null> {
  const settings = await settingsRow(store)
  const pick = parseTodayPick(settings?.reminders, localDate(store.now()))
  return pick && pick.programId === settings?.active_program_id ? pick : null
}

/**
 * Data e sotme kur u zgjodh një stërvitje për të: ditë stërvitjeje edhe jashtë ditëve të javës, për Sot, ushqimin dhe
 * rikujtuesit. Asgjë nuk shkruhet te dita: pa stërvitje, nesër ajo është sërish ajo që ishte.
 */
export async function pickedDate(store: LocalStore): Promise<string | null> {
  return (await readTodayPick(store)) ? localDate(store.now()) : null
}

const keyOf = (row: LocalRow) => workoutKey({ blockId: (row.block_id as string | null) ?? null, week: Number(row.week), dayId: (row.day_id as string | null) ?? null })

/**
 * Stërvitja e sotme: ajo e zgjedhur për sot kur vlen ende, përndryshe radha (`queue`, i njëjti objekt). Zgjedhja e djeshme
 * mban vetëm seancën e saj të hapur që kaloi mesnatën. Kur radha ka vetë një seancë të hapur me sete (një telefon tjetër),
 * ajo del para një zgjedhjeje pa asnjë set; po ashtu pas një stërvitjeje të programit të bërë sot. Para të gjithave
 * vjen seanca në ekran (`runningSession`).
 */
export async function todayPointer(store: LocalStore, programId: string, queue: Pointer, days: readonly { id: string }[]): Promise<Pointer> {
  const running = await runningPointer(store, programId, days)
  if (running) return !queue.completed && running.run === queue.run && workoutKey(running) === workoutKey(queue) ? queue : running
  if (queue.completed) return queue
  const now = store.now()
  const today = localDate(now)
  const reminders = (await settingsRow(store))?.reminders
  const picks = [parseTodayPick(reminders, today), parseTodayPick(reminders, shiftDate(today, -1))].map((pick) => (pick?.programId === programId ? pick : null))
  if (picks.every((pick) => pick === null)) return queue
  const sessions = (await store.where('workout_sessions', 'program_id', programId)).filter((row) => Number(row.run ?? 1) === queue.run)
  const closed = new Set(sessions.filter((row) => row.status === 'completed' || row.status === 'skipped').map(keyOf))
  const openAt = (at: Pointer) => sessions.filter((row) => row.status === 'in_progress' && keyOf(row) === workoutKey(at))
  const withSets = async (rows: LocalRow[]) => {
    for (const row of rows) if ((await store.where('set_logs', 'session_id', row.id)).length > 0) return true
    return false
  }
  for (const [index, pick] of picks.entries()) {
    const at = pickedWorkout(queue, pick, days, (place) => closed.has(workoutKey(place)))
    if (!at) continue
    const open = openAt(at)
    if (await withSets(open)) return at
    if (await withSets(openAt(queue))) return queue
    if (sessions.some((row) => row.status === 'completed' && String(row.date).slice(0, 10) === today)) return queue
    if (index === 0 || open.some((row) => !isCancelled(row) && now.getTime() - Date.parse(String(row.started_at)) < EMPTY_HOLDS_MS)) return at
  }
  return queue
}

async function patch(store: LocalStore, changes: (reminders: unknown) => Record<string, unknown>) {
  const row = await settingsRow(store)
  if (row) await store.patchKeys('user_settings', row.id, 'reminders', changes(row.reminders) as Parameters<LocalStore['patchKeys']>[3])
}

/** Ruan zgjedhjen e sotme dhe heq ato të ditëve të kaluara. */
export async function writeTodayPick(store: LocalStore, pick: TodayPick) {
  const now = store.now()
  const today = localDate(now)
  await patch(store, (reminders) => ({
    // Ajo e djeshme mbetet: mund të mbajë një seancë që kaloi mesnatën.
    ...Object.fromEntries(oldPickKeys(reminders, today).filter((key) => key < todayPickKey(shiftDate(today, -1))).map((key) => [key, undefined])),
    [todayPickKey(today)]: { ...pick, at: now.toISOString() },
  }))
}

/** Sot vlen sërish radha e programit. */
export async function dropTodayPick(store: LocalStore) {
  if (await readTodayPick(store)) await patch(store, () => ({ [todayPickKey(localDate(store.now()))]: undefined }))
}
