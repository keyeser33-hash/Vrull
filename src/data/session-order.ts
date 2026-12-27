import { supersetPlaces } from '@/program/supersets'
import type { LocalStore } from './store'

// "Më vonë" dhe "Jo sot" (V171, SPEC §0.3x): radha e ushtrimeve e seancës së hapur. Programi nuk ndryshon.
// Ruhet në telefon (`writeDevice`) me id-në e seancës dhe çelësin e stërvitjes, si "Vetëm sot"
// (session-swap.ts): seanca tjetër nuk e merr. `trainingSnapshot` e vendos te plani, që seanca, njoftimi,
// ora dhe numri i seteve të thonë të njëjtën gjë. Skedar pa varësi nga training.ts.

export const SESSION_ORDER_KEY = 'session-order'

export interface SessionOrder {
  /** Slotet e çuara në fund, sipas radhës së kërkesave. */
  later: string[]
  /** Slotet e hequra sot. */
  dropped: string[]
}

interface StoredOrder extends SessionOrder {
  sessionId: string
  workout: string
}

const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [])

function parse(raw: unknown): StoredOrder | null {
  if (!raw || typeof raw !== 'object') return null
  const { sessionId, workout, later, dropped } = raw as Record<string, unknown>
  if (typeof sessionId !== 'string' || typeof workout !== 'string') return null
  return { sessionId, workout, later: strings(later), dropped: strings(dropped) }
}

/** Radha e ruajtur për këtë seancë dhe stërvitje, ose bosh. */
export async function sessionOrder(store: LocalStore, sessionId: string, workout: string): Promise<SessionOrder> {
  const stored = parse(await store.readDevice(SESSION_ORDER_KEY))
  return stored && stored.sessionId === sessionId && stored.workout === workout ? { later: stored.later, dropped: stored.dropped } : { later: [], dropped: [] }
}

export interface OrderChange {
  sessionId: string
  workout: string
  slotId: string
}

async function change(store: LocalStore, { sessionId, workout, slotId }: OrderChange, next: (order: SessionOrder, slotId: string) => SessionOrder) {
  await writeOrder(store, { sessionId, workout }, next(await sessionOrder(store, sessionId, workout), slotId))
}

/** E gjithë radha e seancës njëherësh (V181). */
export async function writeOrder(store: LocalStore, { sessionId, workout }: { sessionId: string; workout: string }, order: SessionOrder) {
  const value: StoredOrder = { sessionId, workout, ...order }
  await store.writeDevice(SESSION_ORDER_KEY, value)
}

const without = (ids: string[], slotId: string) => ids.filter((id) => id !== slotId)

/** "Më vonë": sloti (me grupin e tij) shkon në fund; një kërkesë e dytë e çon sërish pas të tjerëve. */
export const moveLater = (store: LocalStore, input: OrderChange) =>
  change(store, input, ({ later, dropped }, slotId) => ({ later: [...without(later, slotId), slotId], dropped }))

/** "Jo sot": sloti hiqet nga plani i sotëm. */
export const dropToday = (store: LocalStore, input: OrderChange) =>
  change(store, input, ({ later, dropped }, slotId) => ({ later, dropped: [...without(dropped, slotId), slotId] }))

/** "Kthe": sloti del përsëri në vendin e planit. */
export const restoreToday = (store: LocalStore, input: OrderChange) =>
  change(store, input, ({ later, dropped }, slotId) => ({ later: without(later, slotId), dropped: without(dropped, slotId) }))

interface OrderedSlot {
  slotId: string
  position: number
  sets: number
  supersetGroup?: number | null
}

/**
 * Plani i sotëm: slotet e çuara "Më vonë" në fund (superset-i ose qarku i tëri), dhe "Jo sot" pa sete të
 * bëra largohet, me sete mbyllet me aq sa ka. `position` nuk ndryshon, sepse grupet njihen prej saj.
 * `dropped` jep slotet e hequra me setet e planit, sipas radhës së tij.
 */
export function applyOrder<S extends OrderedSlot>(slots: readonly S[], order: SessionOrder, doneBySlot: ReadonlyMap<string, number>): { slots: S[]; dropped: S[] } {
  const places = supersetPlaces(slots, (slot) => slot.slotId)
  let ordered = [...slots]
  for (const slotId of order.later) {
    const keys = new Set(places.get(slotId)?.group.keys ?? [slotId])
    ordered = [...ordered.filter((slot) => !keys.has(slot.slotId)), ...ordered.filter((slot) => keys.has(slot.slotId))]
  }
  const dropped = new Set(order.dropped)
  return {
    slots: ordered.flatMap((slot) => {
      if (!dropped.has(slot.slotId)) return [slot]
      const done = Math.min(slot.sets, doneBySlot.get(slot.slotId) ?? 0)
      // Teknika e setit të fundit nuk kalon te seti i fundit i bërë (V270f).
      return done > 0 ? [{ ...slot, sets: done, ...(done < slot.sets && { technique: { type: 'none' as const } }) }] : []
    }),
    dropped: slots.filter((slot) => dropped.has(slot.slotId)),
  }
}
