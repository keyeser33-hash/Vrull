import { type AdaptOptions, type AdaptPlace, lighten, type LightReason } from '@/program/adapt'
import { type Joint, JOINTS } from '@/program/joint-load'
import type { PlannedSlot } from '@/program/types'
import { type OrderChange, restoreToday, sessionOrder, type SessionOrder, writeOrder } from './session-order'
import { storedSwaps, writeSwaps } from './session-swap'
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
  /** Ndërrimi me dorë ("Vetëm sot") që zuri vendin përshtatja; kthehet bashkë me planin e plotë. */
  before: string | null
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
  const { sets, exerciseId, before, light, dropped } = raw as Record<string, unknown>
  return {
    sets: typeof sets === 'number' && sets > 0 ? sets : null,
    exerciseId: typeof exerciseId === 'string' ? exerciseId : null,
    before: typeof before === 'string' ? before : null,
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
  await logAdapt(store, sessionId, adapt)
}

// --- Seancat e përshtatura, pasi mbyllen ---

const ADAPTED_LOG_KEY = 'adapted-sessions'
/** Mbi një vit stërvitjesh; më të vjetrat nuk hyjnë më te propozimi i peshës ose te krahasimi. */
const LOG_LIMIT = 200

/**
 * Seancat që u përshtatën dhe ushtrimet që u bënë me intervalin e lehtë. Setet e tyre janë të lehta me qëllim: nuk e
 * ulin peshën e propozuar të së njëjtit ushtrim në plan, dhe volumi i tyre nuk krahasohet me një stërvitje të plotë.
 */
export async function adaptedSessions(store: LocalStore): Promise<Map<string, ReadonlySet<string>>> {
  const raw = await store.readDevice(ADAPTED_LOG_KEY)
  return new Map(
    (Array.isArray(raw) ? raw : []).flatMap((entry: unknown): [string, ReadonlySet<string>][] => {
      const { sessionId, light } = (entry ?? {}) as Record<string, unknown>
      return typeof sessionId === 'string' ? [[sessionId, new Set(Array.isArray(light) ? light.filter((id): id is string => typeof id === 'string') : [])]] : []
    }),
  )
}

async function logAdapt(store: LocalStore, sessionId: string, adapt: SessionAdapt | null) {
  const log = await adaptedSessions(store)
  if (!adapt && !log.has(sessionId)) return
  log.delete(sessionId)
  if (adapt) log.set(sessionId, new Set(Object.values(adapt.slots).flatMap((change) => (change.light && change.exerciseId ? [change.exerciseId] : []))))
  await store.writeDevice(ADAPTED_LOG_KEY, [...log].slice(-LOG_LIMIT).map(([id, light]) => ({ sessionId: id, light: [...light] })))
}

/** Ndërrimet dhe radha e seancës pa ato që shkroi përshtatja; ndryshimet me dorë mbeten. */
export function withoutAdapt(adapt: SessionAdapt | null, swaps: Record<string, string>, order: SessionOrder): { swaps: Record<string, string>; order: SessionOrder } {
  const left = { ...swaps }
  let dropped = order.dropped
  for (const [slotId, change] of Object.entries(adapt?.slots ?? {})) {
    // Vetëm ajo që shkroi përshtatja: një ndërrim i bërë me dorë pas saj ka një ushtrim tjetër dhe mbetet.
    if (change.exerciseId !== null && left[slotId] === change.exerciseId) {
      if (change.before === null) delete left[slotId]
      else left[slotId] = change.before
    }
    if (change.dropped) dropped = dropped.filter((id) => id !== slotId)
  }
  return { swaps: left, order: { later: order.later, dropped } }
}

/** Seanca pa sete që rinis një ditë tjetër: koha, vendi dhe dhimbja e asaj dite nuk vlejnë më. */
export async function forgetAdapt(store: LocalStore, key: AdaptKey) {
  const adapt = await sessionAdapt(store, key)
  if (!adapt) return
  const { swaps, order } = withoutAdapt(adapt, await storedSwaps(store, key.sessionId, key.workout), await sessionOrder(store, key.sessionId, key.workout))
  await writeAdapt(store, key, null)
  await writeOrder(store, key, order)
  await writeSwaps(store, key, swaps)
}

/**
 * Seanca pa sete anulohet ose shtyhet (V251b): "Jo sot", "Më vonë", "Vetëm sot" dhe përshtatja bien me të. Shkruan vetëm
 * kur vlerat e telefonit janë të kësaj seance, që të mos mbishkruajë ato të një tjetre.
 */
export async function forgetToday(store: LocalStore, key: AdaptKey) {
  await forgetAdapt(store, key)
  const order = await sessionOrder(store, key.sessionId, key.workout)
  if (order.later.length > 0 || order.dropped.length > 0) await writeOrder(store, key, { later: [], dropped: [] })
  if (Object.keys(await storedSwaps(store, key.sessionId, key.workout)).length > 0) await writeSwaps(store, key, {})
}

/** "Kthe" për një ushtrim të sotëm; kur e hoqi përshtatja, ajo e harron, që një "Jo sot" i mëvonshëm të mbetet i përdoruesit. */
export async function restoreSlot(store: LocalStore, input: OrderChange) {
  await restoreToday(store, input)
  const adapt = await sessionAdapt(store, input)
  const change = adapt?.slots[input.slotId]
  if (adapt && change?.dropped) await writeAdapt(store, input, { ...adapt, slots: { ...adapt.slots, [input.slotId]: { ...change, dropped: false } } })
}

/**
 * Intervali i lehtë vlen vetëm kur sloti ka ende ushtrimin që i dha përshtatja, dhe ai nuk u bë ndërkohë ushtrimi i
 * programit ("Për gjithë fazën"): atëherë vlen receta e planit.
 */
export const lightFor = (adapt: SessionAdapt | null, slot: { slotId: string; exerciseId: string; plannedId?: string }): LightReason | null => {
  const change = adapt?.slots[slot.slotId]
  return change?.light && change.exerciseId === slot.exerciseId && slot.plannedId !== slot.exerciseId ? change.light : null
}

/** Setet e shkurtuara dhe intervali i lehtë mbi planin e sotëm; setet e bëra nuk humben kurrë. */
export function applyAdapt<S extends Pick<PlannedSlot, 'slotId' | 'exerciseId' | 'sets' | 'target' | 'technique' | 'lightDay'>>(
  slots: readonly S[],
  adapt: SessionAdapt | null,
  doneBySlot: ReadonlyMap<string, number>,
  /** Ushtrimi i programit për çdo slot. */
  planned: ReadonlyMap<string, string> = new Map(),
): S[] {
  if (!adapt) return [...slots]
  return slots.map((slot) => {
    const change = adapt.slots[slot.slotId]
    if (!change) return slot
    const light = lightFor(adapt, { ...slot, plannedId: planned.get(slot.slotId) })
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
