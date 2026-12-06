import type { CardioEntry, CardioKind } from '@/data/cardio'
import { grantHealthConsent, hasHealthConsent } from './consent'
import type { HealthConnectPlugin, HealthExercise, HealthExerciseType, HealthPermissions, HealthStatus } from './plugin'

// Lidhja me Health Connect (V125, V126, SPEC §0.3n), pa UI: gjendja sipas statusit dhe lejeve, "Lidhe", dhe
// stërvitjet si ExerciseSession. `plugin` null = web (pa telefon): asgjë nuk lidhet dhe asgjë nuk shkruhet.
// Shkrimi nuk e ndal kurrë mbylljen e seancës ose ruajtjen e kardios: gabimi vetëm regjistrohet. Lejet e sistemit i
// përkasin app-it, jo llogarisë: një përdorues që nuk shtypi "Lidhe" në këtë telefon e sheh "off" (`consent.ts`).

/** unsupported: web ose Android nën 9; not_installed / update_required: app-i Health Connect; off / partial / on: lejet. */
export type HealthState = 'unsupported' | 'not_installed' | 'update_required' | 'off' | 'partial' | 'on'

export interface HealthConnection {
  state: HealthState
  permissions: HealthPermissions
}

/** Katër lejet e Vrullit, në radhën e faqes. */
export const HEALTH_PERMISSIONS = ['steps', 'sleep', 'restingHeartRate', 'writeExercise'] as const satisfies readonly (keyof HealthPermissions)[]

const NONE: HealthPermissions = { steps: false, sleep: false, restingHeartRate: false, writeExercise: false }

/** Një stërvitje që zgjat më pak ose më shumë nuk ka kohëzgjatje të besueshme ("E bëra" pas palestrës, "dje bëra"). */
export const SESSION_MIN_MINUTES = 1
export const SESSION_MAX_HOURS = 6

const warn = (what: string, error: unknown) => console.warn(`Health Connect: ${what}`, error)

const permissionsState = (permissions: HealthPermissions): HealthState => {
  const granted = HEALTH_PERMISSIONS.filter((key) => permissions[key]).length
  return granted === 0 ? 'off' : granted === HEALTH_PERMISSIONS.length ? 'on' : 'partial'
}

/** Vetëm lejet e Vrullit, si boolean; çdo gjë tjetër që vjen nga plugin-i hidhet. */
const onlyOurs = (permissions: Partial<HealthPermissions> | null | undefined): HealthPermissions =>
  Object.fromEntries(HEALTH_PERMISSIONS.map((key) => [key, permissions?.[key] === true])) as unknown as HealthPermissions

/** Gjendja dhe lejet për përdoruesin `userId`. Lejet lexohen vetëm kur Health Connect është gati; pa pëlqimin e tij: "off". */
export async function readHealth(plugin: HealthConnectPlugin | null, userId: string | null): Promise<HealthConnection> {
  if (!plugin) return { state: 'unsupported', permissions: { ...NONE } }
  let status: HealthStatus
  try {
    status = (await plugin.status()).status
  } catch (error) {
    warn('statusi', error)
    return { state: 'unsupported', permissions: { ...NONE } }
  }
  if (status !== 'available') return { state: status === 'not_installed' || status === 'update_required' ? status : 'unsupported', permissions: { ...NONE } }
  try {
    if (!hasHealthConsent(userId)) return { state: 'off', permissions: { ...NONE } }
    const permissions = onlyOurs(await plugin.permissions())
    return { state: permissionsState(permissions), permissions }
  } catch (error) {
    warn('lejet', error)
    return { state: 'off', permissions: { ...NONE } }
  }
}

export async function healthState(plugin: HealthConnectPlugin | null, userId: string | null): Promise<HealthState> {
  return (await readHealth(plugin, userId)).state
}

/**
 * "Lidhe": dialogu i lejeve të Health Connect, vetëm kur Health Connect është gati. Pas dy refuzimeve Android nuk e
 * tregon më dialogun dhe gjendja mbetet "off": faqja hap cilësimet e Health Connect.
 */
export async function connectHealth(plugin: HealthConnectPlugin | null, userId: string | null): Promise<HealthConnection> {
  const current = await readHealth(plugin, userId)
  if (!plugin || !userId || current.state === 'unsupported' || current.state === 'not_installed' || current.state === 'update_required') return current
  // Pëlqimi i këtij përdoruesi shënohet kur shtyp "Lidhe", edhe kur lejet e sistemit janë dhënë më parë (nga llogaria tjetër).
  grantHealthConsent(userId)
  try {
    const permissions = onlyOurs(await plugin.requestPermissions())
    return { state: permissionsState(permissions), permissions }
  } catch (error) {
    warn('kërkesa e lejeve', error)
    return readHealth(plugin, userId)
  }
}

const iso = (value: string | null | undefined): number | null => {
  if (!value) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : null
}

/** Seanca e mbyllur si ExerciseSession forcë, me emrin e ditës; null kur kohëzgjatja nuk është e matur. */
export function exerciseFromSession(session: { id: string; startedAt: string | null; endedAt: string | null }, dayName: string): HealthExercise | null {
  const start = iso(session.startedAt)
  const end = iso(session.endedAt)
  if (start === null || end === null) return null
  const length = end - start
  if (length < SESSION_MIN_MINUTES * 60_000 || length > SESSION_MAX_HOURS * 3_600_000) return null
  return { id: session.id, type: 'strength', title: dayName, start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

/** Llojet e kardios (V112) te llojet e Health Connect; plugin-i native i kthen te konstantet e ExerciseSessionRecord. */
export const CARDIO_HEALTH_TYPES: Record<CardioKind, HealthExerciseType> = {
  walk: 'walking',
  run: 'running',
  cycle: 'biking',
  elliptical: 'elliptical',
  row: 'rowing',
  swim: 'swimming',
  stairs: 'stairs',
  jump_rope: 'jump_rope',
  hike: 'hiking',
  other: 'other',
}

/** Kardio si ExerciseSession: mbaron në orën e shënimit dhe zgjat minutat e saj. */
export function exerciseFromCardio(entry: Pick<CardioEntry, 'id' | 'kind' | 'minutes' | 'loggedAt'>, title = ''): HealthExercise | null {
  const end = iso(entry.loggedAt)
  if (end === null || !(entry.minutes > 0)) return null
  return { id: entry.id, type: CARDIO_HEALTH_TYPES[entry.kind] ?? 'other', title, start: new Date(end - entry.minutes * 60_000).toISOString(), end: new Date(end).toISOString() }
}

/** Kryen një veprim te Health Connect kur është gati, përdoruesi e ka lidhur dhe leja e shkrimit është dhënë; true kur u kry. */
async function withWriteAccess(plugin: HealthConnectPlugin | null, userId: string | null, what: string, act: (plugin: HealthConnectPlugin) => Promise<void>): Promise<boolean> {
  if (!plugin) return false
  try {
    const { state, permissions } = await readHealth(plugin, userId)
    if (state === 'unsupported' || state === 'not_installed' || state === 'update_required' || !permissions.writeExercise) return false
    await act(plugin)
    return true
  } catch (error) {
    warn(what, error)
    return false
  }
}

/** Shkruan një stërvitje; true kur u shkrua. */
async function writeExercise(plugin: HealthConnectPlugin | null, userId: string | null, exercise: HealthExercise | null): Promise<boolean> {
  if (!exercise) return false
  return withWriteAccess(plugin, userId, 'shkrimi i stërvitjes', (ready) => ready.writeExercise(exercise))
}

export function writeSessionToHealth(plugin: HealthConnectPlugin | null, userId: string | null, session: { id: string; startedAt: string | null; endedAt: string | null }, dayName: string) {
  return writeExercise(plugin, userId, exerciseFromSession(session, dayName))
}

export function writeCardioToHealth(plugin: HealthConnectPlugin | null, userId: string | null, entry: Pick<CardioEntry, 'id' | 'kind' | 'minutes' | 'loggedAt'>, title = '') {
  return writeExercise(plugin, userId, exerciseFromCardio(entry, title))
}

/** Fshin ExerciseSession-in me atë `clientRecordId` (kardio e fshirë); true kur u fshi. Një id që s'ekziston nuk është gabim. */
export function removeExerciseFromHealth(plugin: HealthConnectPlugin | null, userId: string | null, id: string) {
  return withWriteAccess(plugin, userId, 'fshirja e stërvitjes', (ready) => ready.deleteExercise({ id }))
}
