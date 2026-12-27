import { type AdaptExercise, type AdaptOptions, type AdaptResult, type AdaptSlot, adaptWorkout, NO_ADAPT } from '@/program/adapt'
import type { LibraryExercise } from '@/program/library'
import { planSession } from '@/program/engine'
import { workoutMinutes } from '@/program/week-plan'
import { hiddenIds } from './hidden-exercises'
import { lighterDay, workoutKey } from './lighter-day'
import { type AdaptChange, lightFor, rememberAvoid, rememberedAvoid, type SessionAdapt, sessionAdapt, withoutAdapt, writeAdapt } from './session-adapt'
import { type SessionOrder, sessionOrder, writeOrder } from './session-order'
import { storedSwaps, swapsFrom, writeSwaps } from './session-swap'
import type { LocalStore } from './store'
import { activeProgram, exerciseFromLibrary, openSession, type SetRecord, setsBySlot, todayPlan, toSet } from './training'
import { readTrainingProfile } from './training-profile'

// "Përshtate për sot" (V181, SPEC §0.3z) mbi bazën: çfarë sheh fleta dhe si ruhet zgjedhja. Çdo përshtatje llogaritet
// nga stërvitja e sotme PA përshtatjen e mëparshme, që "30 minuta" pas "20 minuta" të mos shkurtojë dy herë; ndërrimet
// me dorë, "Jo sot" me dorë dhe setet e bëra mbeten. Ndërrimet dhe ushtrimet e hequra shkruhen te "Vetëm sot" dhe "Jo
// sot" (session-swap.ts, session-order.ts), që seanca, njoftimi, pesha dhe "Kthe" të punojnë njësoj si me dorë.

export interface AdaptSource {
  /** null para se të nisë seanca: fleta e hapur nga Sot. */
  sessionId: string | null
  workout: string
  /** Stërvitja e sotme pa përshtatjen. */
  slots: AdaptSlot[]
  exercises: Record<string, AdaptExercise & { id: string }>
  homeProfile: boolean
  /** Ushtrimet e hequra me dorë ("Jo sot"). */
  refused: string[]
  /** Përshtatja që vlen tani, ose null. */
  current: AdaptOptions | null
  /** Zgjedhja me të cilën hapet fleta: ajo që vlen, me kohën që ka mbetur, ose vendi që dhembte së fundi. */
  initial: AdaptOptions
  /** ID-të e bibliotekës "Mos e propozo" (V243). */
  hidden?: ReadonlySet<string>
}

/** U zgjodh diçka; një shënim pa zgjedhje mban vetëm ushtrimet e nisura pas "Kthe planin e plotë". */
const chosen = ({ minutes, place, avoid }: AdaptOptions) => minutes !== null || place !== 'plan' || avoid.length > 0

interface Base {
  source: AdaptSource
  adapt: SessionAdapt | null
  /** Ndërrimet dhe radha me dorë, pa ato të përshtatjes. */
  swaps: Record<string, string>
  order: SessionOrder
}

async function readBase(store: LocalStore): Promise<Base | null> {
  const loaded = await activeProgram(store)
  if (!loaded || loaded.pointer.completed) return null
  const { row, engine, pointer, exercises } = loaded
  const plan = planSession(engine, pointer)
  const planned = plan.slots
  const session = await openSession(store, row.id, pointer)
  const workout = workoutKey(pointer)
  const key = session ? { sessionId: session.id, workout } : null
  const sets: SetRecord[] = session ? (await store.where('set_logs', 'session_id', session.id)).map(toSet) : []
  const done = setsBySlot(sets)
  const adapt = key ? await sessionAdapt(store, key) : null
  const written = {
    swaps: key ? await storedSwaps(store, key.sessionId, workout) : {},
    order: key ? await sessionOrder(store, key.sessionId, workout) : { later: [], dropped: [] },
  }
  const lighter = !plan.light && (await lighterDay(store, workout, session ? { startedAt: session.started_at as string | null, date: session.date as string } : null))
  const current = adapt && chosen(adapt.options) ? adapt.options : null
  // Fleta pyet sa kohë ka MBETUR: 30 minutat e zgjedhura në fillim, pas 10 minutash punë, janë 20.
  let minutes = current?.minutes ?? null
  if (minutes !== null && done.size) {
    const now = todayPlan(planned, exercises, { swaps: swapsFrom(written.swaps, { planned, sets }), lighter, adapt, order: written.order, done })
    const left = workoutMinutes(now.slots.map((slot) => ({ ...slot, sets: Math.max(0, slot.sets - (done.get(slot.slotId) ?? 0)) })))
    minutes = left > 0 ? Math.min(minutes, left) : null
  }
  const { swaps, order } = withoutAdapt(adapt, written.swaps, written.order)
  const today = todayPlan(planned, exercises, {
    // Një slot i nisur me ushtrimin e përshtatur e mban atë: njihet nga setet e tij.
    swaps: swapsFrom(swaps, { planned, sets }),
    lighter,
    adapt: null,
    order,
    done,
  })
  const [profile, avoid, hidden] = await Promise.all([readTrainingProfile(store), rememberedAvoid(store), hiddenIds(store)])
  return {
    adapt,
    swaps,
    order,
    source: {
      sessionId: session?.id ?? null,
      workout,
      slots: today.slots.map((slot) => ({ ...slot, done: Math.min(slot.sets, done.get(slot.slotId) ?? 0) })),
      exercises,
      homeProfile: profile?.place === 'home',
      refused: today.dropped.flatMap((slot) => exercises[slot.exerciseId]?.name ?? []),
      current,
      hidden,
      initial: current ? { ...current, minutes } : { ...NO_ADAPT, avoid },
    },
  }
}

/** Çfarë sheh fleta: stërvitja e sotme pa përshtatjen dhe zgjedhja që vlen; null pa program ose pas tij. */
export async function adaptSource(store: LocalStore): Promise<AdaptSource | null> {
  return (await readBase(store))?.source ?? null
}

export const adaptFrom = (source: AdaptSource, library: LibraryExercise[], options: AdaptOptions): AdaptResult =>
  adaptWorkout({ slots: source.slots, exercises: source.exercises, library, options, homeProfile: source.homeProfile, refused: source.refused, hidden: source.hidden })

/** Një slot i nisur me ushtrimin e përshtatur e mban atë, me intervalin e lehtë me të cilin nisi. */
function carried(base: Base, slot: AdaptSlot): Pick<AdaptChange, 'exerciseId' | 'light' | 'before'> | null {
  if (slot.done === 0 || base.adapt?.slots[slot.slotId]?.exerciseId !== slot.exerciseId) return null
  return { exerciseId: slot.exerciseId, light: lightFor(base.adapt, slot), before: base.swaps[slot.slotId] ?? null }
}

async function write(store: LocalStore, base: Base, result: AdaptResult | null, options: AdaptOptions) {
  const { sessionId, workout, slots } = base.source
  if (!sessionId) throw new Error('Përshtatja ruhet te seanca e hapur.')
  const key = { sessionId, workout }
  const swaps = { ...base.swaps }
  const dropped = [...base.order.dropped]
  const changes: Record<string, AdaptChange> = {}
  const today = new Map(result?.slots.map((slot) => [slot.slotId, slot]))
  for (const slot of slots) {
    const kept = carried(base, slot)
    if (kept?.exerciseId) swaps[slot.slotId] = kept.exerciseId
    const next = today.get(slot.slotId)
    const none: AdaptChange = { sets: null, exerciseId: null, before: null, light: null, dropped: false, ...kept }
    if (next?.swap) {
      const exerciseId = await exerciseFromLibrary(store, next.swap)
      swaps[slot.slotId] = exerciseId
      changes[slot.slotId] = { sets: next.sets < slot.sets ? next.sets : null, exerciseId, before: base.swaps[slot.slotId] ?? null, light: next.light, dropped: false }
    } else if (next && next.sets <= slot.done && next.sets < slot.sets) {
      dropped.push(slot.slotId)
      changes[slot.slotId] = { ...none, dropped: true }
    } else if (next && next.sets < slot.sets) changes[slot.slotId] = { ...none, sets: next.sets }
    else if (kept) changes[slot.slotId] = none
  }
  // Përshtatja e para: një lexim mes shkrimeve sheh setet e reja, jo një ushtrim të ri me peshën e planit.
  await writeAdapt(store, key, Object.keys(changes).length ? { options, slots: changes } : null)
  await writeOrder(store, key, { later: base.order.later, dropped })
  await writeSwaps(store, key, swaps)
}

/** Ruan përshtatjen te seanca e hapur dhe mban mend vendin që dhemb. Kthen false kur asgjë nuk ndryshon. */
export async function applyAdaptation(store: LocalStore, library: LibraryExercise[], options: AdaptOptions): Promise<boolean> {
  const base = await readBase(store)
  if (!base) return false
  const result = adaptFrom(base.source, library, options)
  await write(store, base, result.changed ? result : null, options)
  await rememberAvoid(store, options.avoid)
  return result.changed
}

/** "Kthe planin e plotë": hiqet vetëm ajo që bëri përshtatja; setet e bëra dhe ndryshimet me dorë mbeten. */
export async function clearAdaptation(store: LocalStore) {
  const base = await readBase(store)
  if (base?.adapt) await write(store, base, null, NO_ADAPT)
}
