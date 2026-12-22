import type { AdaptOptions } from '@/program/adapt'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { adaptFrom, adaptSource, applyAdaptation, clearAdaptation } from './adapt'
import { createDatabase } from './db'
import { dropToday, restoreToday } from './session-order'
import { createLocalStore, type LocalStore } from './store'
import { ensureShortcutToSize, saveSet, startWorkout, swapExerciseToday, switchProgram, trainingSnapshot, type TrainingSnapshot } from './training'
import { workoutWeights } from './week-weights'
import { workoutKey } from './lighter-day'
import { workoutMinutes } from '@/program/week-plan'

// "Përshtate për sot" (V181) mbi bazën: Shortcut to Size, java e parë, dita e parë (gjoks, triceps, bark, pulpa).

const NOW = new Date(2026, 11, 22, 18, 0)
const plan: AdaptOptions = { minutes: null, place: 'plan', avoid: [] }
let library: LibraryExercise[]
beforeAll(async () => {
  library = await loadLibrary()
})

async function setup(start = true): Promise<LocalStore> {
  const store = createLocalStore(createDatabase(`adapt-${crypto.randomUUID()}`), { userId: () => 'u', now: () => NOW })
  await switchProgram(store, (await ensureShortcutToSize(store)).id)
  if (start) await startWorkout(store)
  return store
}

const names = (snapshot: TrainingSnapshot | null) => snapshot!.plan.slots.map((slot) => `${snapshot!.exercises[slot.exerciseId].name} ${slot.sets}`)
const minutes = (snapshot: TrainingSnapshot | null) => workoutMinutes(snapshot!.plan.slots)
const log = async (store: LocalStore, index: number, setNumber: number, reps = 12) => {
  const snapshot = (await trainingSnapshot(store))!
  return saveSet(store, { sessionId: snapshot.session!.id, slot: snapshot.plan.slots[index], setNumber, weightKg: 20, reps, rir: 2 })
}

describe('"Përshtate për sot" mbi bazën (V181)', () => {
  it('fleta nga Sot sheh stërvitjen e ditës para se të nisë seanca', async () => {
    const store = await setup(false)
    const source = (await adaptSource(store))!
    const snapshot = await trainingSnapshot(store)
    expect(source.sessionId).toBeNull()
    expect(source.slots.map((slot) => slot.slotId)).toEqual(snapshot!.plan.slots.map((slot) => slot.slotId))
    expect(source.current).toBeNull()
    expect(source.initial).toEqual(plan)
    await expect(applyAdaptation(store, library, { ...plan, minutes: 30 })).rejects.toThrow()
  })

  it('30 minuta: seanca, minutat dhe "Jo sot" thonë të njëjtën gjë si parapamja', async () => {
    const store = await setup()
    const before = names(await trainingSnapshot(store))
    const source = (await adaptSource(store))!
    const preview = adaptFrom(source, library, { ...plan, minutes: 30 })
    expect(await applyAdaptation(store, library, { ...plan, minutes: 30 })).toBe(true)
    const snapshot = await trainingSnapshot(store)
    expect(minutes(snapshot)).toBe(preview.minutesAfter)
    expect(minutes(snapshot)).toBeLessThanOrEqual(30)
    expect(snapshot!.plan.slots.map((slot) => [slot.slotId, slot.sets])).toEqual(preview.slots.filter((slot) => slot.sets > 0).map((slot) => [slot.slotId, slot.sets]))
    expect(snapshot!.dropped.map((slot) => slot.slotId)).toEqual(preview.slots.filter((slot) => slot.sets === 0).map((slot) => slot.slotId))
    // Programi nuk ndryshon, dhe një zgjedhje e dytë nis nga plani i plotë, jo nga ai i shkurtuar.
    expect((await adaptSource(store))!.current).toEqual({ ...plan, minutes: 30 })
    await applyAdaptation(store, library, { ...plan, minutes: 60 })
    expect(minutes(await trainingSnapshot(store))).toBeGreaterThan(30)
    await clearAdaptation(store)
    expect(names(await trainingSnapshot(store))).toEqual(before)
    expect((await adaptSource(store))!.current).toBeNull()
  })

  it('në shtëpi: ushtrimet me makinë ndërrohen, me intervalin e lehtë dhe peshën e tij', async () => {
    const store = await setup()
    await applyAdaptation(store, library, { ...plan, place: 'none' })
    const snapshot = (await trainingSnapshot(store))!
    const swapped = snapshot.plan.slots.filter((slot) => snapshot.swaps[slot.slotId])
    expect(swapped.length).toBeGreaterThan(0)
    expect(swapped.every((slot) => snapshot.exercises[slot.exerciseId].equipment === 'bodyweight')).toBe(true)
    // Peshat e seancës llogariten për ushtrimin e sotëm, pa rrëzuar ekranin.
    const weights = await workoutWeights(store, snapshot.plan)
    expect(swapped.every((slot) => !weights.has(slot.slotId))).toBe(true)
    await clearAdaptation(store)
    expect((await trainingSnapshot(store))!.swaps).toEqual({})
  })

  it('supi që dhemb: shtypja me shufër ndërrohet, dhe vendi mbahet mend për herën tjetër', async () => {
    const store = await setup()
    const first = (await trainingSnapshot(store))!.plan.slots[0]
    await applyAdaptation(store, library, { ...plan, avoid: ['shoulder'] })
    const snapshot = (await trainingSnapshot(store))!
    const today = snapshot.plan.slots.find((slot) => slot.slotId === first.slotId)
    expect(today?.exerciseId).not.toBe(first.exerciseId)
    await clearAdaptation(store)
    expect((await adaptSource(store))!.initial).toEqual({ ...plan, avoid: ['shoulder'] })
  })

  it('setet e bëra nuk humben: ushtrimi i nisur mbetet i bërë edhe kur koha e heq', async () => {
    const store = await setup()
    const last = (await trainingSnapshot(store))!.plan.slots.length - 1
    const slotId = (await trainingSnapshot(store))!.plan.slots[last].slotId
    await log(store, last, 1)
    await applyAdaptation(store, library, { ...plan, minutes: 20 })
    const slot = (await trainingSnapshot(store))!.plan.slots.find((entry) => entry.slotId === slotId)
    expect(slot!.sets).toBeGreaterThanOrEqual(1)
  })

  it('fleta e hapur përsëri mes seteve nis me kohën që ka mbetur, jo me atë të zgjedhur në fillim', async () => {
    const store = await setup()
    await applyAdaptation(store, library, { ...plan, minutes: 30 })
    expect((await adaptSource(store))!.initial.minutes).toBe(30)
    const [first, second] = (await trainingSnapshot(store))!.plan.slots
    for (const [index, slot] of [first, second].entries()) for (let set = 1; set <= slot.sets; set++) await log(store, index, set)
    const source = (await adaptSource(store))!
    expect(source.current!.minutes).toBe(30)
    expect(source.initial.minutes).toBeLessThan(30)
    // Ruajtja pa ndryshuar asgjë nuk e zgjat stërvitjen.
    const before = minutes(await trainingSnapshot(store))
    await applyAdaptation(store, library, source.initial)
    expect(minutes(await trainingSnapshot(store))).toBeLessThanOrEqual(before)
  })

  it('ushtrimi i përshtatur që nisi mbetet pas "Kthe planin e plotë"; të tjerët kthehen', async () => {
    const store = await setup()
    await applyAdaptation(store, library, { ...plan, avoid: ['shoulder'] })
    const adapted = (await trainingSnapshot(store))!
    const index = adapted.plan.slots.findIndex((slot) => adapted.swaps[slot.slotId])
    const slot = adapted.plan.slots[index]
    await log(store, index, 1)
    await clearAdaptation(store)
    const after = (await trainingSnapshot(store))!
    const kept = after.plan.slots.find((entry) => entry.slotId === slot.slotId)!
    expect(kept).toMatchObject({ exerciseId: slot.exerciseId, target: slot.target })
    expect(Object.keys(after.swaps)).toEqual([slot.slotId])
    expect((await adaptSource(store))!.current).toBeNull()
    // Edhe një përshtatje tjetër e lë siç nisi.
    await applyAdaptation(store, library, { ...plan, minutes: 45 })
    expect((await trainingSnapshot(store))!.plan.slots.find((entry) => entry.slotId === slot.slotId)).toMatchObject({ exerciseId: slot.exerciseId, target: slot.target })
  })

  it('ndërrimi dhe "Jo sot" me dorë mbeten pas përshtatjes dhe pas kthimit', async () => {
    const store = await setup()
    const snapshot = (await trainingSnapshot(store))!
    const at = { sessionId: snapshot.session!.id, workout: workoutKey(snapshot.pointer) }
    const [first, second] = snapshot.plan.slots
    const press = library.find((item) => item.id === 'Dumbbell_Bench_Press')!
    const chosen = await swapExerciseToday(store, { ...at, slotId: first.slotId, library: press })
    await dropToday(store, { ...at, slotId: second.slotId })
    await applyAdaptation(store, library, { ...plan, minutes: 30 })
    await clearAdaptation(store)
    const after = (await trainingSnapshot(store))!
    expect(after.plan.slots[0].exerciseId).toBe(chosen)
    expect(after.dropped.map((slot) => slot.slotId)).toEqual([second.slotId])
  })

  it('"Kthe" i një ushtrimi të hequr e sjell me gjithë setet e planit', async () => {
    const store = await setup()
    const full = (await trainingSnapshot(store))!
    await applyAdaptation(store, library, { ...plan, minutes: 20 })
    const [gone] = (await trainingSnapshot(store))!.dropped
    await restoreToday(store, { sessionId: full.session!.id, workout: workoutKey(full.pointer), slotId: gone.slotId })
    expect((await trainingSnapshot(store))!.plan.slots.find((slot) => slot.slotId === gone.slotId)!.sets).toBe(full.plan.slots.find((slot) => slot.slotId === gone.slotId)!.sets)
  })

  it('një zgjedhje që nuk ndryshon asgjë nuk ruan përshtatje', async () => {
    const store = await setup()
    expect(await applyAdaptation(store, library, { ...plan, minutes: 240 })).toBe(false)
    expect((await adaptSource(store))!.current).toBeNull()
  })
})
