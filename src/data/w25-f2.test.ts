import { createDatabase } from './db'
import { sessionCoachNote } from './coach-note'
import { historyOverview, pastSession } from './history'
import { removeOwnMeal, ownMeals, saveOwnMeal } from './own-meals'
import { completeOnboarding } from './profile'
import { addBlock, addDay, addSlot, copyWeek, createProgram, deleteProgram, programEditor, removeBlock, removeDay, removeSlot, setRule, startProgram, updateBlock } from './program-editor'
import { createLocalStore, type LocalStore } from './store'
import { saveSupplement, setSupplementTaken } from './supplements'
import { todayView } from './today'
import { closeForgottenSessions, finishWorkout, openSessionStrip, programModel, saveSet, sessionSummary, startWorkout, switchProgram, trainingSnapshot } from './training'

// Vala 25, ndreqja e dytë (F2): treguesi që mbetet te një vend i fshirë, dhe shkrimet që kanë kuptim vetëm bashkë.

const USER = '11111111-1111-4111-8111-111111111111'
const MONDAY = new Date(2026, 9, 26, 17, 0)

async function setup() {
  const clock = { date: MONDAY }
  const store = createLocalStore(createDatabase(`w25f2-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock.date })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => clock.date)
  return { store, clock }
}

/** Program me `blocks` blloqe (2 javë secili) dhe 3 ditë me nga një ushtrim; aktiv. */
async function program(store: LocalStore, blocks = 2) {
  const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
  const programId = await createProgram(store, 'Prova')
  const blockIds: string[] = []
  for (let index = 0; index < blocks; index++) blockIds.push(await addBlock(store, programId, { name: `Blloku ${index + 1}`, weeks: 2 }))
  const dayIds: string[] = []
  const slotIds: string[] = []
  for (const name of ['A', 'B', 'C']) {
    const day = await addDay(store, programId, name)
    dayIds.push(day)
    slotIds.push(await addSlot(store, day, { exerciseId: bench.id, sets: 2, restSeconds: 90 }))
  }
  await switchProgram(store, programId)
  return { programId, blockIds, dayIds, slotIds }
}

const state = async (store: LocalStore, programId: string) => (await store.where('program_state', 'program_id', programId))[0]

async function move(store: LocalStore, programId: string, values: Record<string, unknown>) {
  await store.put('program_state', { id: (await state(store, programId)).id, ...values })
}

/** Stërvitja e radhës me një set, e mbyllur kur `close`. */
async function train(store: LocalStore, close = true) {
  const snapshot = (await trainingSnapshot(store))!
  const sessionId = await startWorkout(store)
  await saveSet(store, { sessionId, slot: snapshot.plan.slots[0], setNumber: 1, weightKg: 60, reps: 8, rir: 2 })
  if (close) await finishWorkout(store, sessionId)
  return sessionId
}

/** Store-i që "vritet" pas `writes` shkrimesh: çdo shkrim tjetër dështon. */
function cutAfter(store: LocalStore, writes: number): LocalStore {
  let left = writes
  const cut = <A extends unknown[], R>(write: (...args: A) => Promise<R>) => (...args: A) => (left-- > 0 ? write(...args) : Promise.reject(new Error('u vra')))
  return { ...store, put: cut(store.put), insertMany: cut(store.insertMany), updateMany: cut(store.updateMany), remove: cut(store.remove), setDeleted: cut(store.setDeleted), patchKeys: cut(store.patchKeys) }
}

/** Sa shkrime bën `work`, pastaj ai i ndalur pas çdo njërit: `check` mbi bazën e secilit. */
async function everyCut<C extends { store: LocalStore }>(make: () => Promise<C>, work: (context: C, store: LocalStore) => Promise<unknown>, check: (context: C, done: boolean) => Promise<void>) {
  for (let writes = 0; ; writes++) {
    const context = await make()
    let done = true
    await work(context, cutAfter(context.store, writes)).catch((error: Error) => {
      if (error.message !== 'u vra') throw error
      done = false
    })
    await check(context, done)
    if (done) return
  }
}

describe('23: treguesi riparohet në lexim', () => {
  it('dita e fshirë nga telefoni tjetër: dita e parë ende e hapur në atë javë; stërvitja e re e shkruan të saktë', async () => {
    const { store } = await setup()
    const { programId, dayIds } = await program(store)
    await train(store) // A
    await move(store, programId, { day_id: dayIds[2] })
    await store.remove('program_days', dayIds[2])
    expect((await trainingSnapshot(store))!.pointer).toMatchObject({ week: 1, dayId: dayIds[1] })
    await expect(todayView(store)).resolves.toBeTruthy()
    await startWorkout(store)
    expect(await state(store, programId)).toMatchObject({ day_id: dayIds[1], week: 1 })
  })

  it('blloku i fshirë (vetëm, ose bashkë me ditën): blloku i parë, java 1; java jashtë bllokut: java e fundit', async () => {
    const { store } = await setup()
    const { programId, blockIds, dayIds } = await program(store)
    await move(store, programId, { block_id: blockIds[1], week: 2, day_id: dayIds[1] })
    await store.remove('program_blocks', blockIds[1])
    expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[0], week: 1, dayId: dayIds[0] })
    expect(await openSessionStrip(store)).toBeNull()
    await store.remove('program_days', dayIds[1])
    expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[0], week: 1, dayId: dayIds[0] })
    await move(store, programId, { block_id: blockIds[0], week: 7, day_id: dayIds[0] })
    expect((await trainingSnapshot(store))!.pointer).toMatchObject({ week: 2, dayId: dayIds[0] })
    await train(store)
    expect(await state(store, programId)).toMatchObject({ block_id: blockIds[0], week: 2, day_id: dayIds[2] })
  })

  it('program pa asnjë ditë ose pa asnjë bllok: asnjë ekran nuk hedh gabim', async () => {
    for (const table of ['program_days', 'program_blocks'] as const) {
      const { store } = await setup()
      const { programId } = await program(store)
      for (const row of await store.where(table, 'program_id', programId)) await store.remove(table, row.id)
      expect(await trainingSnapshot(store)).toBeNull()
      expect(await openSessionStrip(store)).toBeNull()
      await expect(todayView(store)).resolves.toBeDefined()
      await expect(programEditor(store, programId)).resolves.toBeTruthy()
      await expect(startWorkout(store)).rejects.toThrow('Nuk ka program aktiv')
    }
  })

  it('seanca e mbyllur dhe e hapur me ditën, bllokun dhe slot-in e fshirë: Historiku, përmbledhja, seanca dhe mbyllja vetvetiu', async () => {
    const { store, clock } = await setup()
    const { programId, blockIds, dayIds, slotIds } = await program(store)
    const closed = await train(store)
    const open = await train(store, false) // B, e hapur
    await store.remove('program_slots', slotIds[1])
    expect((await trainingSnapshot(store))!.session?.sets).toHaveLength(1)
    for (const id of [dayIds[0], dayIds[1]]) await store.remove('program_days', id)
    await store.remove('program_blocks', blockIds[0])
    expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[1], week: 1, dayId: dayIds[2] })
    await expect(historyOverview(store)).resolves.toBeTruthy()
    for (const id of [closed, open]) {
      await expect(sessionSummary(store, id)).resolves.toBeTruthy()
      await expect(sessionCoachNote(store, id)).resolves.not.toBeUndefined()
    }
    await expect(pastSession(store, closed)).resolves.toBeTruthy()
    clock.date = new Date(2026, 9, 28, 9, 0)
    await closeForgottenSessions(store)
    expect((await store.get('workout_sessions', open))!.status).toBe('completed')
    await expect(todayView(store)).resolves.toBeTruthy()
    expect((await state(store, programId)).program_id).toBe(programId)
  })

  it.each(['removeBlock', 'removeDay'] as const)('%s i ndalur pas çdo shkrimi: Sot hapet, dhe fshirja është e tëra ose aspak', async (action) => {
    await everyCut(
      async () => {
        const { store } = await setup()
        const made = await program(store)
        await setRule(store, made.slotIds[0], { blockId: made.blockIds[0], week: 1 }, { sets: 4 })
        return { store, ...made }
      },
      ({ blockIds, dayIds }, cut) => (action === 'removeBlock' ? removeBlock(cut, blockIds[0]) : removeDay(cut, dayIds[0])),
      async ({ store, blockIds, dayIds, slotIds }) => {
        await expect(trainingSnapshot(store)).resolves.toBeTruthy()
        const gone = action === 'removeBlock' ? !(await store.get('program_blocks', blockIds[0])) : !(await store.get('program_days', dayIds[0]))
        const rules = await store.where('slot_prescriptions', 'slot_id', slotIds[0])
        expect(rules.length).toBe(gone ? 0 : 1)
        if (action === 'removeDay') expect(!(await store.get('program_slots', slotIds[0]))).toBe(gone)
      },
    )
  })

  it('removeSlot i ndalur: sloti dhe rregullat bashkë', async () => {
    await everyCut(
      async () => {
        const { store } = await setup()
        const made = await program(store)
        await setRule(store, made.slotIds[0], { blockId: null, week: 1 }, { sets: 4 })
        return { store, ...made }
      },
      ({ slotIds }, cut) => removeSlot(cut, slotIds[0]),
      async ({ store, slotIds }) => {
        expect((await store.where('slot_prescriptions', 'slot_id', slotIds[0])).length).toBe((await store.get('program_slots', slotIds[0])) ? 1 : 0)
      },
    )
  })

  it('kur gjithë java është bërë, treguesi vazhdon pas saj: dita e hequr, blloku i hequr, blloku i shkurtuar, fundi', async () => {
    // Java 1 e bllokut 1: A dhe B të bëra, C e hequr te editori ose nga telefoni tjetër.
    for (const remove of [(store: LocalStore, id: string) => removeDay(store, id), (store: LocalStore, id: string) => store.remove('program_days', id)]) {
      const { store } = await setup()
      const { blockIds, dayIds } = await program(store)
      await train(store)
      await train(store)
      await remove(store, dayIds[2])
      expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[0], week: 2, dayId: dayIds[0], completed: false })
    }
    // Blloku 1 i bërë i tëri, blloku 2 i nisur dhe pastaj i hequr: vazhdon te blloku 3, jo nga fillimi.
    for (const remove of [(store: LocalStore, id: string) => removeBlock(store, id), (store: LocalStore, id: string) => store.remove('program_blocks', id)]) {
      const { store } = await setup()
      const { blockIds, dayIds } = await program(store, 3)
      for (let index = 0; index < 7; index++) await train(store)
      expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[1], week: 1, dayId: dayIds[1] })
      await remove(store, blockIds[1])
      expect((await trainingSnapshot(store))!.pointer).toMatchObject({ blockId: blockIds[2], week: 1, dayId: dayIds[0] })
    }
    // Java 1 e bërë, blloku shkurtohet nga dy javë në një.
    {
      const { store } = await setup()
      const { programId, blockIds, dayIds } = await program(store)
      for (let index = 0; index < 4; index++) await train(store)
      await updateBlock(store, blockIds[0], { weeks: 1 })
      expect(await state(store, programId)).toMatchObject({ block_id: blockIds[1], week: 1, day_id: dayIds[0] })
    }
    // Dita e fundit e programit hiqet kur çdo gjë tjetër është bërë: programi është i mbaruar, edhe te baza.
    {
      const { store } = await setup()
      const { programId, dayIds } = await program(store, 1)
      for (let index = 0; index < 5; index++) await train(store)
      await removeDay(store, dayIds[2])
      expect((await trainingSnapshot(store))!.pointer.completed).toBe(true)
      expect((await state(store, programId)).completed_at).toEqual(expect.any(String))
      await expect(todayView(store)).resolves.toBeTruthy()
    }
  })

  it('blloku i shkurtuar te ky telefon mbetet si ishte', async () => {
    const { store } = await setup()
    const { programId, blockIds } = await program(store)
    await move(store, programId, { week: 2 })
    await updateBlock(store, blockIds[0], { weeks: 1 })
    expect((await trainingSnapshot(store))!.pointer.week).toBe(1)
  })
})

describe('26, 28: programi', () => {
  it('deleteProgram i ndalur: i tëri ose aspak', async () => {
    await everyCut(
      async () => {
        const { store } = await setup()
        const made = await program(store)
        await switchProgram(store, await startProgram(store, 'Tjetri'))
        return { store, ...made }
      },
      ({ programId }, cut) => deleteProgram(cut, programId),
      async ({ store, programId }) => {
        const model = await programModel(store, programId)
        if (model) expect([model.engine.blocks.length, model.engine.days.length, model.engine.slots.length]).toEqual([2, 3, 3])
        else expect(await store.where('program_slots', 'program_id', programId)).toEqual([])
      },
    )
  })

  it('copyWeek i ndalur: java e synuar nuk mbetet kurrë pa rregulla', async () => {
    await everyCut(
      async () => {
        const { store } = await setup()
        const made = await program(store)
        const [block] = made.blockIds
        await setRule(store, made.slotIds[0], { blockId: block, week: 1 }, { sets: 5 })
        await setRule(store, made.slotIds[0], { blockId: block, week: 2 }, { sets: 3 })
        await setRule(store, made.slotIds[1], { blockId: block, week: 2 }, { sets: 1 })
        return { store, ...made }
      },
      ({ programId, blockIds: [block] }, cut) => copyWeek(cut, programId, { blockId: block, week: 1 }, { blockId: block, week: 2 }),
      async ({ store, programId }, done) => {
        const target = (await store.where('slot_prescriptions', 'program_id', programId)).filter((row) => row.week === 2).map((row) => row.sets)
        expect(target.sort()).toEqual(done ? [5] : expect.arrayContaining([expect.any(Number)]))
      },
    )
  })
})

describe('27, 29: ushqimi', () => {
  it('vakti im: fshirja dhe "Zhbëj" janë të tëra ose aspak', async () => {
    const make = async () => {
      const { store } = await setup()
      const foodId = (await store.put('foods', { source: 'custom', name: 'Bukë', kcal: 400, protein_g: 10, carbs_g: 5, fat_g: 2 })).id
      const bread = { kind: 'food' as const, sourceId: null, foodId, name: 'Bukë', grams: 100, servings: null, kcal: 400, proteinG: 10, carbsG: 5, fatG: 2 }
      const { id } = (await saveOwnMeal(store, 'Mëngjesi', [bread, bread]))!
      return { store, id }
    }
    await everyCut(
      make,
      ({ id }, cut) => removeOwnMeal(cut, id),
      async ({ store }) => {
        expect((await ownMeals(store)).map((meal) => meal.items.length)).toEqual((await store.all('recipes')).length ? [2] : [])
      },
    )
    const whole = await make()
    const items = (await whole.store.where('recipe_items', 'recipe_id', whole.id)).length
    for (const writes of [1, 2]) {
      const context = await make()
      let left = writes
      const cut = <A extends unknown[], R>(write: (...args: A) => Promise<R>) => (...args: A) => (left-- > 0 ? write(...args) : Promise.reject(new Error('u vra')))
      const store = context.store
      const undo = await removeOwnMeal({ ...store, put: cut(store.put), remove: cut(store.remove), setDeleted: cut(store.setDeleted) }, context.id)
      await undo().catch(() => {})
      const back = await ownMeals(store)
      expect(back.map((meal) => meal.items.length)).toEqual(back.length ? [items] : [])
    }
  })

  it('heqja e shenjës së proteinës i heq shenjën dhe kaloritë bashkë', async () => {
    const entry = { date: '2026-10-26', meal: 'lunch' as const }
    await everyCut(
      async () => {
        const { store } = await setup()
        const id = await saveSupplement(store, { name: 'Whey', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', timing: 'lunch', countsAsFood: true, scoopG: 30, macros: { kcal: 120, proteinG: 24, carbsG: 2, fatG: 1 } } as never)
        await setSupplementTaken(store, { ...entry, supplementId: id }, true)
        expect(await store.all('diary_entries')).toHaveLength(1)
        return { store, id }
      },
      ({ id }, cut) => setSupplementTaken(cut, { ...entry, supplementId: id }, false),
      async ({ store }) => {
        expect((await store.all('diary_entries')).length).toBe((await store.all('supplement_logs')).length)
      },
    )
  })
})
