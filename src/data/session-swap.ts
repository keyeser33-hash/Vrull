import type { LocalStore } from './store'

// "Vetëm sot" (V111, SPEC §0.3k): ushtrimi i një sloti ndërrohet vetëm për seancën e hapur; programi nuk
// ndryshon. Ndërrimi ruhet në telefon (`writeDevice`) me id-në e seancës dhe çelësin e stërvitjes
// (`workoutKey`), një seancë në një kohë: seanca tjetër nuk e merr. Pa vlerë në telefon (një telefon tjetër,
// të dhënat e pastruara) ndërrimi njihet nga setet e ruajta: ushtrimi i setit të fundit të slotit në seancë,
// kur ndryshon nga ai i planit. `trainingSnapshot` e vendos te plani dhe `workoutWeights` i jep peshën. Skedar
// pa varësi nga training.ts, që të dy ta lexojnë pa cikël.

export const SESSION_SWAPS_KEY = 'session-swaps'

interface StoredSwaps {
  sessionId: string
  workout: string
  /** slotId → ushtrimi i sotëm; ushtrimi i programit pas "Kthe". */
  slots: Record<string, string>
}

function parse(raw: unknown): StoredSwaps | null {
  if (!raw || typeof raw !== 'object') return null
  const { sessionId, workout, slots } = raw as Record<string, unknown>
  if (typeof sessionId !== 'string' || typeof workout !== 'string' || !slots || typeof slots !== 'object' || Array.isArray(slots)) return null
  const entries = Object.entries(slots as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  return { sessionId, workout, slots: Object.fromEntries(entries) }
}

/** Ndërrimet e ruajtura për këtë seancë dhe stërvitje, ose bosh. */
export async function storedSwaps(store: LocalStore, sessionId: string, workout: string): Promise<Record<string, string>> {
  const stored = parse(await store.readDevice(SESSION_SWAPS_KEY))
  return stored && stored.sessionId === sessionId && stored.workout === workout ? stored.slots : {}
}

export interface SwapsInput {
  sessionId: string
  /** Çelësi i stërvitjes (`workoutKey`). */
  workout: string
  /** Slotet e planit të programit. */
  planned: { slotId: string; exerciseId: string }[]
  /** Setet e seancës. */
  sets: { slotId: string | null; exerciseId: string; loggedAt: string }[]
}

/**
 * Slotet e ndërruara të seancës: slotId → ushtrimi i sotëm, vetëm kur ndryshon nga plani. Vlera e telefonit
 * vendos për slotin e saj ("Kthe" e mban ushtrimin e programit); slotet e tjera njihen nga seti i fundit.
 */
export async function sessionSwaps(store: LocalStore, input: SwapsInput): Promise<Record<string, string>> {
  return swapsFrom(await storedSwaps(store, input.sessionId, input.workout), input)
}

/** Si `sessionSwaps`, me vlerën e telefonit të dhënë (përshtatja e sotme e lexon pa ndërrimet e veta, V181). */
export function swapsFrom(stored: Record<string, string>, input: Pick<SwapsInput, 'planned' | 'sets'>): Record<string, string> {
  const last = new Map<string, { exerciseId: string; loggedAt: string }>()
  for (const set of input.sets) {
    if (set.slotId === null) continue
    const previous = last.get(set.slotId)
    if (!previous || set.loggedAt >= previous.loggedAt) last.set(set.slotId, set)
  }
  const swaps: Record<string, string> = {}
  for (const slot of input.planned) {
    const today = stored[slot.slotId] ?? last.get(slot.slotId)?.exerciseId
    if (today && today !== slot.exerciseId) swaps[slot.slotId] = today
  }
  return swaps
}

/** "Vetëm sot": ushtrimi i slotit për seancën e hapur. Ndërrimet e një seance tjetër largohen. */
export async function swapToday(store: LocalStore, change: { sessionId: string; workout: string; slotId: string; exerciseId: string }) {
  const slots = await storedSwaps(store, change.sessionId, change.workout)
  await writeSwaps(store, change, { ...slots, [change.slotId]: change.exerciseId })
}

/** Të gjitha ndërrimet e seancës njëherësh (V181). */
export async function writeSwaps(store: LocalStore, { sessionId, workout }: { sessionId: string; workout: string }, slots: Record<string, string>) {
  const value: StoredSwaps = { sessionId, workout, slots }
  await store.writeDevice(SESSION_SWAPS_KEY, value)
}

/** "Kthe ushtrimin e programit": sloti merr përsëri ushtrimin e programit, edhe pas seteve me ushtrimin e sotëm. */
export async function revertToday(store: LocalStore, change: { sessionId: string; workout: string; slotId: string; programExerciseId: string }) {
  await swapToday(store, { sessionId: change.sessionId, workout: change.workout, slotId: change.slotId, exerciseId: change.programExerciseId })
}
