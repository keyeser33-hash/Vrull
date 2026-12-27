import { localDate, shiftDate } from '@/lib/calendar'
import { pickedWorkout } from '@/program/today-pick'
import { type DailyChoice, type DayType, readDailyChoice, setReadinessChoice } from './daily-state'
import { workoutKey } from './lighter-day'
import { freeAfterPostponing, setDayType } from './nutrition'
import type { LocalStore } from './store'
import { dropTodayPick, readTodayPick, writeTodayPick } from './today-pick'
import { activeProgram, cancelWorkout, closedWorkouts, openSession, type WorkoutPlace } from './training'

// Zgjedhjet e kartës së sugjerimit (V50, V2-E3-06; SPEC §0.3d) mbi gjendjen e ditës: "Seanca më e lehtë", "Jo sot",
// "Kthe si zakonisht", "Shtyje për nesër" dhe "Ktheje për sot". Programi nuk ndryshon: treguesi mbetet te stërvitja
// e radhës, kështu që nesër kjo stërvitje është e radhës (Q3). "Seanca më e lehtë" dhe "Jo sot" marrin ditën e
// ushqimit (V46); shtyrja merr datën e kalendarit që tregon karta, që pas mesnate të mos prekë ditën e djeshme. Vendimi
// mban stërvitjen ku vlen dhe llojet e ditëve para shtyrjes (`daily_choices`), kështu që çdo telefon e kthen shtyrjen.

/** Çelësi i stërvitjes së radhës; null pa program aktiv. */
async function currentWorkout(store: LocalStore): Promise<string | null> {
  const loaded = await activeProgram(store)
  return loaded && !loaded.pointer.completed ? workoutKey(loaded.pointer) : null
}

/** "Seanca më e lehtë": vlen vetëm për stërvitjen e radhës së këtij çasti. */
export async function chooseLighter(store: LocalStore, date: string) {
  await setReadinessChoice(store, date, 'lighter', { workout: await currentWorkout(store) })
}

/** "Jo sot" te karta, dhe "Kthe si zakonisht" te seanca: stërvitja mbetet siç është në program. */
export async function keepUsual(store: LocalStore, date: string) {
  await setReadinessChoice(store, date, 'normal', { workout: await currentWorkout(store) })
}

async function manualType(store: LocalStore, date: string): Promise<DayType | null> {
  const [row] = await store.where('nutrition_targets', 'date', date)
  return row?.is_manual ? (row.day_type === 'training' ? 'training' : 'rest') : null
}

/** Kthen llojin automatik të një dite (heq zgjedhjen me dorë), ose të zgjedhurin më parë. */
async function restoreType(store: LocalStore, date: string, previous: DayType | null) {
  if (previous) return setDayType(store, date, previous)
  const [row] = await store.where('nutrition_targets', 'date', date)
  if (row?.is_manual) await store.put('nutrition_targets', { id: row.id, is_manual: false })
}

/**
 * Lloji i ditës që zgjedh përdoruesi te Ushqimi. Në ditën e shtyrë me një stërvitje të lirë (V231c) zgjedhja ruhet edhe te
 * vendimi: përndryshe pushimi i tij do të lexohej si ai që shkroi shtyrja.
 */
export async function chooseDayType(store: LocalStore, date: string, dayType: DayType) {
  const choice = (await freeAfterPostponing(store, date)) ? await readDailyChoice(store, date) : null
  if (choice) await setReadinessChoice(store, date, choice.choice, { ...choice, prevToday: dayType })
  await setDayType(store, date, dayType)
}

/** Sa sete ka seanca e hapur e stërvitjes së radhës (0 pa seancë). */
async function loggedSets(store: LocalStore): Promise<{ sessionId: string | null; sets: number }> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.pointer.completed) return { sessionId: null, sets: 0 }
  const open = await openSession(store, loaded.row.id, loaded.pointer)
  if (!open) return { sessionId: null, sets: 0 }
  return { sessionId: open.id, sets: (await store.where('set_logs', 'session_id', open.id)).length }
}

/**
 * "Shtyje për nesër": sot bëhet ditë pushimi dhe nesër ditë stërvitjeje (që objektivat e ushqimit dhe rikujtuesit
 * ta ndjekin, si zgjedhja me dorë e llojit të ditës), dhe vendimi ruhet. Vlen vetëm para setit të parë; një seancë e
 * hapur pa sete anulohet. Kthen false kur seanca ka sete.
 */
export async function postponeWorkout(store: LocalStore, date = localDate(store.now())): Promise<boolean> {
  const open = await loggedSets(store)
  if (open.sets > 0) return false
  // Nesër vjen radha e programit, jo zgjedhja e sotme (V242).
  await unpickToday(store)
  const tomorrow = shiftDate(date, 1)
  const previous = { prevToday: await manualType(store, date), prevTomorrow: await manualType(store, tomorrow) }
  await setReadinessChoice(store, date, 'tomorrow', { workout: await currentWorkout(store), ...previous })
  await setDayType(store, date, 'rest')
  await setDayType(store, tomorrow, 'training')
  // Lihet, nuk fshihet (V251g): telefoni tjetër mund t'i ketë setet e saj pa i dërguar ende.
  if (open.sessionId) await cancelWorkout(store, open.sessionId)
  return true
}

/** Llojet e dy ditëve kthehen siç ishin para shtyrjes, dhe vendimi hiqet. */
async function revertPostponement(store: LocalStore, choice: DailyChoice) {
  await restoreType(store, choice.date, choice.prevToday)
  await restoreType(store, shiftDate(choice.date, 1), choice.prevTomorrow)
  await setReadinessChoice(store, choice.date, null)
}

/**
 * "Ktheje për sot": llojet e ditëve kthehen siç ishin dhe vendimi hiqet. Vlen deri në setin e parë; pas tij
 * (seancë e nisur me dorë) vendimi s'ndryshon. Kthen false kur nuk ka shtyrje ose seanca ka sete.
 */
export async function undoPostpone(store: LocalStore, date = localDate(store.now())): Promise<boolean> {
  const choice = await readDailyChoice(store, date)
  if (choice?.choice !== 'tomorrow') return false
  if ((await loggedSets(store)).sets > 0) return false
  await revertPostponement(store, choice)
  return true
}

/**
 * Nisja e stërvitjes (`startWorkout`) në ditën e shtyrë e anulon shtyrjen: stërvitja bëhet sot, nesër kthehet siç
 * ishte dhe nuk mbetet një stërvitje e dytë atje.
 */
export async function cancelPostponement(store: LocalStore): Promise<void> {
  const choice = await readDailyChoice(store, localDate(store.now()))
  if (choice?.choice === 'tomorrow') await revertPostponement(store, choice)
}

/**
 * "Bëje sot këtë" (V242): një stërvitje e hapur e javës së programit bëhet e sotmja, vetëm për këtë ditë; ajo e radhës
 * vetë e heq zgjedhjen. Shtyrja dhe dita e bërë pushim me dorë nuk vlejnë më. Kthen false kur nuk mundet: seanca e hapur ka
 * sete, ose stërvitja s'është më e hapur.
 */
export async function pickToday(store: LocalStore, place: WorkoutPlace): Promise<boolean> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.queue.completed) return false
  const { row, engine, queue } = loaded
  if (workoutKey(place) === workoutKey(queue)) return unpickToday(store)
  const pick = { programId: row.id, run: queue.run, blockId: place.blockId, week: place.week, dayId: place.dayId }
  const closed = closedWorkouts(await store.where('workout_sessions', 'program_id', row.id), queue.run)
  if (!pickedWorkout(queue, pick, engine.days, closed) || (await loggedSets(store)).sets > 0) return false
  await cancelPostponement(store)
  const today = localDate(store.now())
  const wasRest = (await readTodayPick(store))?.wasRest || (await manualType(store, today)) === 'rest'
  if (wasRest) await restoreType(store, today, null)
  await writeTodayPick(store, { ...pick, ...(wasRest && { wasRest }) })
  return true
}

/** "Kthehu te radha": sot vlen sërish stërvitja e radhës së programit. False kur seanca e zgjedhur ka sete. */
export async function unpickToday(store: LocalStore): Promise<boolean> {
  const pick = await readTodayPick(store)
  if (!pick) return true
  if ((await loggedSets(store)).sets > 0) return false
  await dropTodayPick(store)
  if (pick.wasRest) await setDayType(store, localDate(store.now()), 'rest')
  return true
}
