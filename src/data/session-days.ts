import { localDate } from '@/lib/calendar'
import { programmeStart } from './programme-start'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { todayPointer } from './today-pick'

// Seancat siç i lexojnë ditët (V214): Sot, Programi, harta, qëllimet e javës, rikujtuesit dhe "dita e humbur" nisen
// nga e njëjta listë, që "u stërvit sot" të jetë kudo e njëjta.
//
// Dy lloje rreshtash nuk numërohen:
// - seanca pa asnjë set që s'është më asgjë: e hapur, por jo stërvitja e radhës e programit aktiv (ndërrimi i programit,
//   "Ktheje"), e lënë dikur dhe sërish te treguesi (`leftBehind`), ose e nisur dhe "e kapërcyer" te stërvitja që është
//   sërish e radhës. Nuk fshihet, sepse një telefon tjetër
//   mund t'i ketë setet e saj pa i dërguar ende; kur vijnë, numërohet si çdo tjetër;
// - stërvitja e lirë (V231) pa asnjë set, e anuluar ("Hiqe", V264b), e lënë ose e nisur para më shumë se 12 orësh
//   (`openFreeSession`);
// - kapërcimi me datën e sotme i një programi të lënë ose i një xhiroje të vjetër: nuk thotë asgjë për stërvitjen e radhës.

/**
 * E anuluar ("Anulo stërvitjen" ose "Shtyje për nesër" para setit të parë, V251): mbetet "e hapur" me orën e mbylljes. Nuk
 * fshihet dhe nuk merr status tjetër, që një telefon tjetër t'i sjellë setet e veta: me sete ajo numërohet si çdo e hapur.
 */
export const isCancelled = (row: LocalRow): boolean =>
  row.status === 'in_progress' && !!row.ended_at && !(Date.parse(String(row.ended_at)) < Date.parse(String(row.started_at)))

export const samePlace = (a: LocalRow, b: LocalRow) =>
  a.program_id === b.program_id && a.run === b.run && a.block_id === b.block_id && a.week === b.week && a.day_id === b.day_id

/**
 * A u la kjo seancë e hapur pas nisjes së saj: një tjetër u mbyll më vonë ("Ktheje" dhe stërvitja e kthyer), programi
 * u zgjodh sërish në një ditë më pas, ose u nis më vonë një e lirë në vend të saj të programit, a anasjelltas (V231e). Pa sete ajo s'quhet më e hapur, edhe kur treguesi kthehet te ajo; "Fillo
 * stërvitjen" e merr me orë të re. Kush e thërret kontrollon vetë që s'ka sete. `sessions`: të gjitha seancat.
 */
export function leftBehind(row: LocalRow, sessions: readonly LocalRow[], settings: LocalRow | undefined): boolean {
  if (isCancelled(row)) return true
  const since = programmeStart(settings)
  if (since && row.program_id === settings?.active_program_id && String(row.date).slice(0, 10) < since) return true
  const started = Date.parse(String(row.started_at))
  return sessions.some((other) => {
    if (other.id === row.id) return false
    // E anuluara e së njëjtës stërvitje e lë edhe kopjen bosh që telefoni tjetër e nisi vetë.
    // Te të lirat s'ka "të njëjtën stërvitje": "Hiqe" i telefonit tjetër nuk e prek timen.
    if (isCancelled(other)) return !isFree(other) && samePlace(other, row) && Date.parse(String(other.ended_at)) >= started
    return other.status === 'in_progress'
      ? isFree(other) !== isFree(row) && Date.parse(String(other.started_at)) > started
      : Date.parse(String(other.ended_at)) > started
  })
}

/** Stërvitje e lirë (V231): seancë pa program. Programet fshihen butë, ndaj seancat e tyre e mbajnë `program_id`. */
export const isFree = (row: LocalRow): boolean => !row.program_id

/**
 * `workout_sessions.run` i një stërvitjeje të lirë që përdoruesi e shënoi vetë pas faktit (V241e). Te e lira `run` është
 * bosh dhe s'ka kuptim tjetër (asnjë program, asnjë xhiro); shënimi sinkronizohet pa kolonë të re, dhe `notes` mbetet e
 * lirë, sepse aty importi ruan shënimin e app-it tjetër.
 */
export const OWN_RUN = 1

/**
 * Stërvitje e lirë e shkruar pasi kishte mbaruar: importi nga një app tjetër (V236b). Hyn te Historiku, rekordet, forca,
 * vëllimi dhe viti, por jo te qëllimet e javës, vargu dhe arritjet: ato festojnë çfarë bëhet te Vrull. Ajo që përdoruesi
 * shënon vetë për një ditë të shkuar (`OWN_RUN`) numërohet si çdo stërvitje.
 */
export const isAddedAfter = (row: LocalRow): boolean =>
  isFree(row) && (row.run ?? null) === null && row.status === 'completed' && !!row.ended_at && Date.parse(String(row.created_at)) > Date.parse(String(row.ended_at))

/** Rreshtat e seancave si i lexon `closedProgrammeDates` (V266c). */
export const dayMarks = (rows: readonly LocalRow[]) => rows.map((row) => ({ date: String(row.date ?? '').slice(0, 10), status: String(row.status), free: isFree(row) }))

/** Pas sa orësh pa set një seancë e hapur konsiderohet e harruar (V97a). */
export const FORGOTTEN_AFTER_HOURS = 12

const hasSets = async (store: LocalStore, sessionId: string) => (await store.where('set_logs', 'session_id', sessionId)).length > 0

/**
 * Stërvitja e lirë e hapur, nëse ka: e fundit me sete, përndryshe ajo bosh që s'është lënë dhe s'ka mbi 12 orë. Boshi i
 * lënë nuk fshihet (një telefon tjetër mund t'i ketë setet) dhe merret sërish nga nisja tjetër (`startFreeSession`).
 */
export async function openFreeSession(store: LocalStore): Promise<LocalRow | undefined> {
  const sessions = await store.all('workout_sessions')
  const open = sessions.filter((row) => row.status === 'in_progress' && isFree(row)).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))
  for (const row of open) if (await hasSets(store, row.id)) return row
  // E anuluara nuk e zë vendin e një tjetre më të hershme (dy telefona).
  const newest = open.find((row) => !isCancelled(row))
  if (!newest || store.now().getTime() - Date.parse(String(newest.started_at)) > FORGOTTEN_AFTER_HOURS * 3_600_000) return undefined
  return leftBehind(newest, sessions, undefined) ? undefined : newest
}

/**
 * Stërvitja e lirë e hapur, kur është ajo që tregohet dhe jo seanca e hapur e programit. Dy të hapura bashkë vijnë vetëm nga
 * dy telefona (nisja e njërës pyet për tjetrën, V231e): del ajo me sete, pastaj e nisura më vonë; tjetra pret radhën e saj.
 */
export async function freeInFront(store: LocalStore, programme: { id: string; startedAt: string | null } | null): Promise<LocalRow | undefined> {
  const free = await openFreeSession(store)
  if (!free || !programme) return free
  const [mine, theirs] = await Promise.all([hasSets(store, free.id), hasSets(store, programme.id)])
  if (mine !== theirs) return mine ? free : undefined
  return String(free.started_at) > String(programme.startedAt) ? free : undefined
}

/** Dita e zgjedhur për sot (V242) në javën e radhës; ajo e radhës pa zgjedhje. */
async function pickedDay(store: LocalStore, state: LocalRow): Promise<string> {
  const queue = { run: Number(state.run ?? 1), blockId: String(state.block_id), week: Number(state.week), dayId: String(state.day_id), completed: Boolean(state.completed_at) }
  return (await todayPointer(store, String(state.program_id), queue, await store.where('program_days', 'program_id', state.program_id))).dayId
}

/** Nga këto seanca, ato që numërohen te ditët. */
export async function liveSessions(store: LocalStore, sessions: readonly LocalRow[]): Promise<LocalRow[]> {
  if (!sessions.some((row) => row.status !== 'completed')) return [...sessions]
  const [settings, states, every, free] = await Promise.all([settingsRow(store), store.all('program_state'), store.all('workout_sessions'), openFreeSession(store)])
  const today = localDate(store.now())
  const kept: LocalRow[] = []
  for (const row of sessions) {
    if (row.status === 'completed') {
      kept.push(row)
      continue
    }
    if (isFree(row)) {
      if (row.id === free?.id || (await hasSets(store, row.id))) kept.push(row)
      continue
    }
    const active = settings?.active_program_id === row.program_id
    const state = states.find((entry) => entry.program_id === row.program_id)
    const run = Number(row.run ?? 1)
    if (row.status === 'skipped' && String(row.date).slice(0, 10) === today && !(active && run === Number(state?.run ?? 1))) continue
    const inWeek = !!state && !state.completed_at && run === Number(state.run ?? 1) && row.block_id === state.block_id && Number(row.week) === Number(state.week)
    // E sotmja: ajo e zgjedhur për sot (V242), përndryshe radha. Me një zgjedhje, seanca bosh e radhës pret sa të kthehet ajo.
    const isToday = inWeek && active && row.day_id === (await pickedDay(store, state))
    const leftover = row.status === 'in_progress' ? !isToday || leftBehind(row, every, settings) : inWeek && (isToday || row.day_id === state.day_id) && !!row.started_at
    if (leftover && !(await hasSets(store, row.id))) continue
    kept.push(row)
  }
  return kept
}

/** Të gjitha seancat që numërohen te ditët. */
export const daySessions = async (store: LocalStore) => liveSessions(store, await store.all('workout_sessions'))
