import type { AdaptOptions } from '@/program/adapt'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { adaptFrom, adaptSource, applyAdaptation, clearAdaptation } from './adapt'
import { createDatabase } from './db'
import { startTemplate } from './program-start'
import { restoreSlot } from './session-adapt'
import { dropToday } from './session-order'
import { createLocalStore, type LocalStore } from './store'
import { ensureShortcutToSize, finishWorkout, plannedWorkoutMinutes, replaceExerciseForBlock, saveSet, sessionSummary, skipWorkout, startWorkout, swapExerciseToday, switchProgram, trainingSnapshot, type TrainingSnapshot } from './training'
import { weekWeightsView, workoutWeights } from './week-weights'
import { workoutKey } from './lighter-day'
import { workoutMinutes } from '@/program/week-plan'

// "Përshtate për sot" (V181) mbi bazën: Shortcut to Size, java e parë, dita e parë (gjoks, triceps, bark, pulpa).

const NOW = new Date(2026, 11, 22, 18, 0)
let now = NOW
beforeEach(() => {
  now = NOW
})
const plan: AdaptOptions = { minutes: null, place: 'plan', avoid: [] }
let library: LibraryExercise[]
beforeAll(async () => {
  library = await loadLibrary()
})

async function setup(start = true): Promise<LocalStore> {
  const store = createLocalStore(createDatabase(`adapt-${crypto.randomUUID()}`), { userId: () => 'u', now: () => now })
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
    const at = { sessionId: full.session!.id, workout: workoutKey(full.pointer), slotId: gone.slotId }
    await restoreSlot(store, at)
    expect((await trainingSnapshot(store))!.plan.slots.find((slot) => slot.slotId === gone.slotId)!.sets).toBe(full.plan.slots.find((slot) => slot.slotId === gone.slotId)!.sets)
    // "Jo sot" me dorë pas kësaj është vendim i përdoruesit: kthimi i planit nuk e prek.
    await dropToday(store, at)
    await clearAdaptation(store)
    expect((await trainingSnapshot(store))!.dropped.map((slot) => slot.slotId)).toEqual([gone.slotId])
  })

  it('një ndërrim me dorë që përshtatja e zëvendësoi kthehet bashkë me planin e plotë', async () => {
    const store = await setup()
    const snapshot = (await trainingSnapshot(store))!
    const at = { sessionId: snapshot.session!.id, workout: workoutKey(snapshot.pointer) }
    const [first] = snapshot.plan.slots
    const chosen = await swapExerciseToday(store, { ...at, slotId: first.slotId, library: library.find((item) => item.id === 'Cable_Crossover')! })
    const today = async () => (await trainingSnapshot(store))!.plan.slots[0].exerciseId
    await applyAdaptation(store, library, { ...plan, place: 'home' })
    expect(await today()).not.toBe(chosen)
    // Një përshtatje tjetër nis nga ndërrimi me dorë, jo nga ushtrimi i programit.
    await applyAdaptation(store, library, { ...plan, minutes: 45 })
    expect(await today()).toBe(chosen)
    await applyAdaptation(store, library, { ...plan, place: 'home' })
    await clearAdaptation(store)
    expect(await today()).toBe(chosen)
  })

  it('një seancë pa sete që rinis pas ditësh nuk e mban përshtatjen e asaj dite; ndërrimi me dorë mbetet', async () => {
    const store = await setup()
    const full = (await trainingSnapshot(store))!
    const at = { sessionId: full.session!.id, workout: workoutKey(full.pointer) }
    const chosen = await swapExerciseToday(store, { ...at, slotId: full.plan.slots[1].slotId, library: library.find((item) => item.id === 'Cable_Crossover')! })
    await applyAdaptation(store, library, { ...plan, minutes: 20, place: 'none' })
    // Brenda së njëjtës ditë "Vazhdo" e mban.
    await startWorkout(store)
    expect((await adaptSource(store))!.current).toMatchObject({ minutes: 20 })
    now = new Date(2026, 11, 25, 18, 0)
    expect(await startWorkout(store)).toBe(at.sessionId)
    const after = (await trainingSnapshot(store))!
    expect((await adaptSource(store))!.current).toBeNull()
    expect(after.dropped).toEqual([])
    expect(after.swaps).toEqual({ [full.plan.slots[1].slotId]: full.plan.slots[1].exerciseId })
    expect(after.plan.slots[1].exerciseId).toBe(chosen)
  })

  it('ushtrimi i përshtatur që zgjidhet për gjithë fazën merr intervalin e planit', async () => {
    const store = await setup()
    await skipWorkout(store) // Java 0
    for (let day = 0; day < 3; day++) await skipWorkout(store)
    for (let day = 0; day < 12; day++) await skipWorkout(store) // Faza 1, java 4: 3–5
    await startWorkout(store)
    const full = (await trainingSnapshot(store))!
    await applyAdaptation(store, library, { ...plan, place: 'home' })
    const adapted = (await trainingSnapshot(store))!
    expect(adapted.plan.slots[0].target).toMatchObject({ min: 10, max: 20 })
    await replaceExerciseForBlock(store, { plan: full.plan, slotId: full.plan.slots[0].slotId, exerciseId: adapted.plan.slots[0].exerciseId })
    expect((await trainingSnapshot(store))!.plan.slots[0]).toMatchObject({ exerciseId: adapted.plan.slots[0].exerciseId, target: { min: 3, max: 5 } })
  })

  it('koha e stërvitjes për vaktin pas saj është ajo e sotmja', async () => {
    const store = await setup()
    const before = (await plannedWorkoutMinutes(store))!
    await applyAdaptation(store, library, { ...plan, minutes: 20 })
    expect(await plannedWorkoutMinutes(store)).toBeLessThanOrEqual(20)
    await clearAdaptation(store)
    expect(await plannedWorkoutMinutes(store)).toBe(before)
  })

  it('mbyllja: një stërvitje e përshtatur nuk krahasohet dhe nuk bëhet referenca e radhës', async () => {
    const store = await setup()
    // Një program me të njëjtin plan çdo javë.
    await startTemplate(store, 'upper_lower_4', { program: { upper_lower_4: 'Sipër dhe poshtë' } as never, block: {}, day: {} })
    const week = async (adapted: boolean) => {
      now = new Date(now.getTime() + 7 * 86_400_000)
      const id = await startWorkout(store)
      if (adapted) await applyAdaptation(store, library, { ...plan, minutes: 20 })
      const { plan: today } = (await trainingSnapshot(store))!
      for (const [index, slot] of today.slots.entries()) for (let set = 1; set <= slot.sets; set++) await log(store, index, set)
      await finishWorkout(store, id)
      for (let day = 0; day < 3; day++) await skipWorkout(store)
      return (await sessionSummary(store, id))!.load!
    }
    const full = await week(false)
    expect(full.volumeKg).toBeGreaterThan(0)
    const cut = await week(true)
    expect(cut).toMatchObject({ adapted: true, deltaKg: null })
    expect(cut.volumeKg).toBeLessThan(full.volumeKg)
    const next = await week(false)
    expect(next).toMatchObject({ adapted: false, deltaKg: 0, lastTime: false })
  })

  it('setet e lehta të përshtatjes nuk e ulin peshën e propozuar të së njëjtit ushtrim në plan, por vlejnë për përshtatjen e radhës', async () => {
    const proposed = async (adapted: boolean) => {
      now = NOW
      const store = await setup(false)
      await startTemplate(store, 'upper_lower_4', { program: { upper_lower_4: 'Sipër dhe poshtë' } as never, block: {}, day: {} })
      const rows = async () => (await trainingSnapshot(store))!
      const heavy = async () => {
        const id = await startWorkout(store)
        const today = await rows()
        for (const slot of today.plan.slots) for (let set = 1; set <= slot.sets; set++) await saveSet(store, { sessionId: id, slot, setNumber: set, weightKg: 60, reps: slot.target.kind === 'reps' ? (slot.target.max ?? 10) : 10, rir: 2 })
        await finishWorkout(store, id)
      }
      await heavy()
      await skipWorkout(store)
      // Dita e tretë: vozitja me shufër bëhet e lehtë, me një ushtrim që plani e ka ditën e parë.
      const id = await startWorkout(store)
      if (adapted) {
        await applyAdaptation(store, library, { ...plan, avoid: ['back'] })
        const today = await rows()
        const light = today.plan.slots.filter((slot) => today.swaps[slot.slotId])
        for (const slot of light) for (let set = 1; set <= slot.sets; set++) await saveSet(store, { sessionId: id, slot, setNumber: set, weightKg: 30, reps: 12, rir: null })
        expect(light.length).toBeGreaterThan(0)
      }
      await finishWorkout(store, id)
      await skipWorkout(store)
      const view = (await weekWeightsView(store))!
      return new Map(view.rows.map((row) => [row.slotId, row.weightKg]))
    }
    const [without, withLight] = [await proposed(false), await proposed(true)]
    expect([...withLight.values()]).toEqual([...without.values()])
  })

  it('një zgjedhje që nuk ndryshon asgjë nuk ruan përshtatje', async () => {
    const store = await setup()
    expect(await applyAdaptation(store, library, { ...plan, minutes: 240 })).toBe(false)
    expect((await adaptSource(store))!.current).toBeNull()
  })
})
