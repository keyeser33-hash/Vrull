import { type AdaptOptions, type AdaptPlace, lighten, type LightReason } from '@/program/adapt'
import { type Joint, JOINTS } from '@/program/joint-load'
import type { PlannedSlot } from '@/program/types'
import type { LocalStore } from './store'

// "Përshtate për sot" (V181, SPEC §0.3z): zgjedhjet dhe çfarë ndryshoi ruhen në telefon me id-në e seancës dhe
// çelësin e stërvitjes, si "Vetëm sot" (session-swap.ts) dhe "Jo sot" (session-order.ts). Ushtrimi i ndërruar
// dhe ai i hequr shkruhen te ato dy vende, që "Kthe" i seancës të vlejë njësoj; këtu mbeten setet e
// shkurtuara, intervali i lehtë dhe lista e ndryshimeve, që "Kthe planin e plotë" të heqë vetëm këto. Skedar
// pa varësi nga training.ts, që `trainingSnapshot` dhe `workoutWeights` ta lexojnë pa cikël.

export const SESSION_ADAPT_KEY = 'session-adapt'

/** Çfarë ndryshoi përshtatja te një slot. */
export interface AdaptChange {
  /** Setet e sotme, kur janë më pak se plani; null: setet e planit. */
  sets: number | null
  /** Ushtrimi i sotëm kur u ndërrua; null: ushtrimi i planit. */
  exerciseId: string | null
  light: LightReason | null
  /** Sloti u hoq, ose u mbyll me setet e bëra. */
  dropped: boolean
}

export interface SessionAdapt {
  options: AdaptOptions
  slots: Record<string, AdaptChange>
}

interface Stored extends SessionAdapt {
  sessionId: string
  workout: string
}

const PLACES: readonly AdaptPlace[] = ['plan', 'home', 'none']

function parseOptions(raw: unknown): AdaptOptions | null {
  if (!raw || typeof raw !== 'object') return null
  const { minutes, place, avoid } = raw as Record<string, unknown>
  return {
    minutes: typeof minutes === 'number' && minutes > 0 ? minutes : null,
    place: PLACES.includes(place as AdaptPlace) ? (place as AdaptPlace) : 'plan',
    avoid: parseJoints(avoid),
  }
}

const parseJoints = (raw: unknown): Joint[] => (Array.isArray(raw) ? JOINTS.filter((joint) => raw.includes(joint)) : [])

function parseChange(raw: unknown): AdaptChange | null {
  if (!raw || typeof raw !== 'object') return null
  const { sets, exerciseId, light, dropped } = raw as Record<string, unknown>
  return {
    sets: typeof sets === 'number' && sets > 0 ? sets : null,
    exerciseId: typeof exerciseId === 'string' ? exerciseId : null,
    light: light === 'joint' || light === 'place' ? light : null,
    dropped: dropped === true,
  }
}

function parse(raw: unknown): Stored | null {
  if (!raw || typeof raw !== 'object') return null
  const { sessionId, workout, options, slots } = raw as Record<string, unknown>
  const parsed = parseOptions(options)
  if (typeof sessionId !== 'string' || typeof workout !== 'string' || !parsed || !slots || typeof slots !== 'object') return null
  const entries = Object.entries(slots as Record<string, unknown>).flatMap(([slotId, value]) => {
    const change = parseChange(value)
    return change ? [[slotId, change] as const] : []
  })
  return { sessionId, workout, options: parsed, slots: Object.fromEntries(entries) }
}

export interface AdaptKey {
  sessionId: string
  workout: string
}

/** Përshtatja e kësaj seance dhe stërvitjeje, ose null. */
export async function sessionAdapt(store: LocalStore, { sessionId, workout }: AdaptKey): Promise<SessionAdapt | null> {
  const stored = parse(await store.readDevice(SESSION_ADAPT_KEY))
  return stored && stored.sessionId === sessionId && stored.workout === workout ? { options: stored.options, slots: stored.slots } : null
}

export async function writeAdapt(store: LocalStore, { sessionId, workout }: AdaptKey, adapt: SessionAdapt | null) {
  const value: Stored | null = adapt ? { sessionId, workout, ...adapt } : null
  await store.writeDevice(SESSION_ADAPT_KEY, value)
}

/** Intervali i lehtë vlen vetëm kur sloti ka ende ushtrimin që i dha përshtatja. */
export const lightFor = (adapt: SessionAdapt | null, slotId: string, exerciseId: string): LightReason | null => {
  const change = adapt?.slots[slotId]
  return change?.light && change.exerciseId === exerciseId ? change.light : null
}

/** Setet e shkurtuara dhe intervali i lehtë mbi planin e sotëm; setet e bëra nuk humben kurrë. */
export function applyAdapt<S extends Pick<PlannedSlot, 'slotId' | 'exerciseId' | 'sets' | 'target' | 'technique'>>(
  slots: readonly S[],
  adapt: SessionAdapt | null,
  doneBySlot: ReadonlyMap<string, number>,
): S[] {
  if (!adapt) return [...slots]
  return slots.map((slot) => {
    const change = adapt.slots[slot.slotId]
    if (!change) return slot
    const light = lightFor(adapt, slot.slotId, slot.exerciseId)
    const today = light ? lighten(slot, light) : slot
    if (change.sets === null || change.sets >= slot.sets) return today
    return { ...today, sets: Math.min(slot.sets, Math.max(change.sets, doneBySlot.get(slot.slotId) ?? 0)) }
  })
}

// --- Vendi që dhembte herën e fundit ---

const AVOID_KEY = 'adapt-avoid'
/** Një dhimbje mbahet mend dy javë, që fleta e radhës të hapet me të; pastaj pyetet nga e para. */
const AVOID_DAYS = 14

export async function rememberedAvoid(store: LocalStore): Promise<Joint[]> {
  const raw = await store.readDevice(AVOID_KEY)
  if (!raw || typeof raw !== 'object') return []
  const { avoid, at } = raw as Record<string, unknown>
  const age = store.now().getTime() - Date.parse(String(at))
  return age >= 0 && age <= AVOID_DAYS * 86_400_000 ? parseJoints(avoid) : []
}

export const rememberAvoid = (store: LocalStore, avoid: readonly Joint[]) => store.writeDevice(AVOID_KEY, { avoid: [...avoid], at: store.now().toISOString() })
