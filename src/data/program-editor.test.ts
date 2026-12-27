import { planSession } from '@/program/engine'
import { weightFor } from '@/program/loads'
import { workoutMinutes } from '@/program/week-plan'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { createDatabase } from './db'
import {
  addBlock,
  addDay,
  addSlot,
  addSlotFromLibrary,
  copyBlock,
  copyDay,
  copyWeek,
  createProgram,
  deleteProgram,
  duplicateProgram,
  editSlot,
  linkSlotToPrevious,
  moveDay,
  programEditor,
  programList,
  removeBlock,
  removeDay,
  removeSlot,
  renameProgram,
  reorderSlots,
  setRule,
  setSlotExercise,
  startProgram,
  unlinkSlot,
  updateBlock,
} from './program-editor'
import { createLocalStore } from './store'
import { ensureShortcutToSize, programModel, switchProgram, trainingSnapshot } from './training'

const USER = '11111111-1111-4111-8111-111111111111'

function setup() {
  const store = createLocalStore(createDatabase(`editor-${crypto.randomUUID()}`), { userId: () => USER })
  return store
}

/** Plani i çdo stërvitjeje, me emrat e ushtrimeve në vend të id-ve, për krahasim. */
function plans(program: Parameters<typeof planSession>[0], exerciseName: (id: string) => string | undefined) {
  const blocks = [...program.blocks].sort((a, b) => a.position - b.position)
  const days = [...program.days].sort((a, b) => a.position - b.position)
  return blocks.flatMap((block) =>
    Array.from({ length: block.weeks }, (_, index) =>
      days.map((day) => {
        const plan = planSession(program, { run: 1, blockId: block.id, week: index + 1, dayId: day.id, completed: false })
        return {
          at: `${block.name} · ${index + 1} · ${day.name}`,
          slots: plan.slots.map((slot) => ({ ...slot, slotId: undefined, position: undefined, exerciseId: exerciseName(slot.exerciseId) })),
        }
      }),
    ).flat(),
  )
}

describe('editori i programeve (TH-11)', () => {
  it('Shortcut to Size i rikrijuar nga zero me editorin del i njëjtë me programin e gatshëm', async () => {
    const store = setup()
    const definition = SHORTCUT_TO_SIZE.program
    const exerciseIds = new Map<string, string>()
    for (const exercise of SHORTCUT_TO_SIZE.exercises) {
      const row = await store.put('exercises', {
        name: exercise.name,
        equipment: exercise.equipment,
        tracking: exercise.tracking,
        primary_muscles: exercise.primary,
        secondary_muscles: exercise.secondary,
      })
      exerciseIds.set(exercise.id, row.id)
    }

    const programId = await createProgram(store, 'Shortcut to Size nga editori')
    const blockIds = new Map<string, string>()
    for (const block of [...definition.blocks].sort((a, b) => a.position - b.position)) {
      blockIds.set(block.id, await addBlock(store, programId, { name: block.name, weeks: block.weeks }))
    }
    const dayIds = new Map<string, string>()
    for (const day of [...definition.days].sort((a, b) => a.position - b.position)) {
      dayIds.set(day.id, await addDay(store, programId, day.name))
    }
    const slotIds = new Map<string, string>()
    for (const slot of [...definition.slots].sort((a, b) => a.position - b.position)) {
      slotIds.set(
        slot.id,
        await addSlot(store, dayIds.get(slot.dayId)!, { exerciseId: exerciseIds.get(slot.exerciseId)!, sets: slot.sets, restSeconds: slot.restSeconds }),
      )
    }
    for (const rule of definition.overrides) {
      await setRule(
        store,
        slotIds.get(rule.slotId)!,
        { blockId: rule.blockId ? blockIds.get(rule.blockId)! : null, week: rule.week },
        {
          ...(rule.exerciseId ? { exerciseId: exerciseIds.get(rule.exerciseId)! } : {}),
          ...(rule.sets ? { sets: rule.sets } : {}),
          ...(rule.restSeconds ? { restSeconds: rule.restSeconds } : {}),
          ...(rule.prescription ? { prescription: rule.prescription } : {}),
          ...(rule.technique ? { technique: rule.technique } : {}),
        },
      )
    }

    const model = (await programModel(store, programId))!
    const nameOf = (id: string) => model.exercises[id]?.name
    const expected = plans(definition, (id) => id)
    expect(plans(model.engine, nameOf)).toEqual(expected)
    expect(expected).toHaveLength(52)
  })

  it('një program 5/3/1 i thjeshtë: %1RM sipas javës dhe seti AMRAP', async () => {
    const store = setup()
    const squat = await store.put('exercises', { name: 'Squat', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['rectus_femoris'] })
    const programId = await createProgram(store, '5/3/1')
    const block = await addBlock(store, programId, { name: 'Cikli 1', weeks: 3 })
    const day = await addDay(store, programId, 'Këmbë')
    const slot = await addSlot(store, day, { exerciseId: squat.id, sets: 3, restSeconds: 180 })
    await setRule(store, slot, { blockId: null, week: null }, {
      prescription: {
        type: 'percent_1rm',
        weeks: [
          { percent: 85, reps: 5, amrap: true },
          { percent: 90, reps: 3, amrap: true },
          { percent: 95, reps: 1, amrap: true },
        ],
      },
    })
    await switchProgram(store, programId)
    const snapshot = (await trainingSnapshot(store))!
    expect(snapshot).toMatchObject({ programName: '5/3/1', label: 'Cikli 1 · Java 1' })
    const [planned] = snapshot.plan.slots
    expect(planned.target).toEqual({ kind: 'percent_1rm', percent: 85, reps: 5, amrap: true })
    const proposal = weightFor({ exerciseId: planned.exerciseId, target: planned.target, exercise: { equipment: 'barbell', tracking: 'weight_reps' }, history: [], now: new Date(), override: { oneRmKg: 140, setAt: '2026-01-01T00:00:00.000Z' } })
    expect(proposal.weightKg).toBe(117.5)
    const model = (await programModel(store, programId))!
    expect(planSession(model.engine, { run: 1, blockId: block, week: 3, dayId: day, completed: false }).slots[0].target).toMatchObject({ percent: 95, reps: 1 })
  })

  it('kopjo bllokun: rregullat e bllokut kalojnë te blloku i ri, që del menjëherë pas tij', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const incline = await store.put('exercises', { name: 'Incline Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const first = await addBlock(store, programId, { name: 'Faza 1', weeks: 4 })
    const last = await addBlock(store, programId, { name: 'Faza 3', weeks: 4 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: first, week: null }, { exerciseId: incline.id })
    await setRule(store, slot, { blockId: first, week: 2 }, { sets: 5 })

    const copy = await copyBlock(store, first, 'Kopje e bllokut')
    await updateBlock(store, copy, { name: 'Faza 2' })
    const model = (await programModel(store, programId))!
    expect([...model.engine.blocks].sort((a, b) => a.position - b.position).map((block) => block.name)).toEqual(['Faza 1', 'Faza 2', 'Faza 3'])
    const plan = (week: number) => planSession(model.engine, { run: 1, blockId: copy, week, dayId: day, completed: false }).slots[0]
    expect(plan(1).exerciseId).toBe(incline.id)
    expect(plan(2).sets).toBe(5)
    expect(planSession(model.engine, { run: 1, blockId: last, week: 1, dayId: day, completed: false }).slots[0].exerciseId).toBe(bench.id)
  })

  it('kopjo javën: rregullat e një jave kalojnë te një javë tjetër, edhe në një bllok tjetër', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const one = await addBlock(store, programId, { name: 'Faza 1', weeks: 4 })
    const two = await addBlock(store, programId, { name: 'Faza 2', weeks: 4 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: one, week: 3 }, { technique: { type: 'drop_set' }, sets: 4 })
    await copyWeek(store, programId, { blockId: one, week: 3 }, { blockId: two, week: 1 })
    const model = (await programModel(store, programId))!
    expect(planSession(model.engine, { run: 1, blockId: two, week: 1, dayId: day, completed: false }).slots[0]).toMatchObject({
      sets: 4,
      technique: { type: 'drop_set' },
    })
  })

  it('heqja e një blloku heq rregullat e tij; treguesi kalon te një bllok që ekziston', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const one = await addBlock(store, programId, { name: 'Faza 1', weeks: 2 })
    const two = await addBlock(store, programId, { name: 'Faza 2', weeks: 2 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: one, week: null }, { sets: 6 })
    await switchProgram(store, programId)
    await removeBlock(store, one)
    expect(await store.where('slot_prescriptions', 'slot_id', slot)).toHaveLength(0)
    expect(await trainingSnapshot(store)).toMatchObject({ plan: { blockId: two, week: 1 } })
  })

  it('ditët ndërrojnë radhën; një slot i hequr del nga plani', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    await addBlock(store, programId, { name: 'Blloku 1', weeks: 1 })
    const a = await addDay(store, programId, 'A')
    await addDay(store, programId, 'B')
    await moveDay(store, a, 1)
    const slot = await addSlot(store, a, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await removeSlot(store, slot)
    const model = (await programModel(store, programId))!
    expect([...model.engine.days].sort((x, y) => x.position - y.position).map((day) => day.name)).toEqual(['B', 'A'])
    expect(model.engine.slots).toHaveLength(0)
  })

  it('rregullat e të njëjtit fushëveprim bashkohen; null heq një fushë, dhe rregulli bosh fshihet', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    const planned = async () => {
      const model = (await programModel(store, programId))!
      return planSession(model.engine, { run: 1, blockId: block, week: 2, dayId: day, completed: false }).slots[0]
    }
    await setRule(store, slot, { blockId: null, week: 2 }, { sets: 5 })
    await setRule(store, slot, { blockId: null, week: 2 }, { restSeconds: 60 })
    expect(await planned()).toMatchObject({ sets: 5, restSeconds: 60 })
    await setRule(store, slot, { blockId: null, week: 2 }, { sets: null })
    expect(await planned()).toMatchObject({ sets: 3, restSeconds: 60 })
    await setRule(store, slot, { blockId: null, week: 2 }, { restSeconds: null })
    expect(await store.where('slot_prescriptions', 'slot_id', slot)).toHaveLength(0)
  })

  it('kopjo javën zëvendëson rregullat që kishte java e synuar', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: block, week: 1 }, { technique: { type: 'drop_set' } })
    await setRule(store, slot, { blockId: block, week: 2 }, { sets: 6 })
    await copyWeek(store, programId, { blockId: block, week: 1 }, { blockId: block, week: 2 })
    const model = (await programModel(store, programId))!
    expect(planSession(model.engine, { run: 1, blockId: block, week: 2, dayId: day, completed: false }).slots[0]).toMatchObject({
      sets: 3,
      technique: { type: 'drop_set' },
    })
  })

  it('treguesi te një javë e mëvonshme e bllokut të hequr kthehet te java 1 e bllokut tjetër', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const one = await addBlock(store, programId, { name: 'Faza 1', weeks: 3 })
    const two = await addBlock(store, programId, { name: 'Faza 2', weeks: 3 })
    const day = await addDay(store, programId, 'A')
    await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await switchProgram(store, programId)
    const [state] = await store.where('program_state', 'program_id', programId)
    await store.put('program_state', { id: state.id, week: 3 })
    await removeBlock(store, one)
    expect(await trainingSnapshot(store)).toMatchObject({ plan: { blockId: two, week: 1 } })
  })

  it('pas heqjes së një sloti, sloti i ri shtohet në fund dhe radha mbetet e qartë', async () => {
    const store = setup()
    const names = ['A1', 'A2', 'A3', 'A4']
    const ids = await Promise.all(names.map(async (name) => (await store.put('exercises', { name, equipment: 'barbell' })).id))
    const programId = await createProgram(store, 'Prova')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 1 })
    const day = await addDay(store, programId, 'A')
    const slots = []
    for (const id of ids.slice(0, 3)) slots.push(await addSlot(store, day, { exerciseId: id, sets: 3, restSeconds: 90 }))
    await removeSlot(store, slots[1])
    await addSlot(store, day, { exerciseId: ids[3], sets: 3, restSeconds: 90 })
    const rows = await store.where('program_slots', 'day_id', day)
    expect(new Set(rows.map((row) => row.position)).size).toBe(3)
    const model = (await programModel(store, programId))!
    const order = planSession(model.engine, { run: 1, blockId: block, week: 1, dayId: day, completed: false }).slots.map((slot) => model.exercises[slot.exerciseId]?.name)
    expect(order).toEqual(['A1', 'A3', 'A4'])
  })

  it('ndryshimi për gjithë programin shkon te sloti vetë; në një nivel tjetër bëhet rregull', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Prova')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: null, week: null }, { sets: 4, prescription: { type: 'timed', seconds: 30 } })
    await editSlot(store, slot, { blockId: null, week: null }, { sets: 5 })
    expect(await store.get('program_slots', slot)).toMatchObject({ sets: 5 })
    const [base] = await store.where('slot_prescriptions', 'slot_id', slot)
    expect(base).toMatchObject({ sets: null, prescription: { type: 'timed', seconds: 30 } })
    await editSlot(store, slot, { blockId: block, week: 2 }, { sets: 6 })
    const view = (await programEditor(store, programId))!
    expect(view.rules(slot, { blockId: block, week: 2 }).sets).toEqual({ value: 6, from: { blockId: block, week: 2 } })
    expect(view.rules(slot, { blockId: block, week: 1 }).sets).toEqual({ value: 5, from: null })
  })

  it('rregulli i progresit (V9) ruhet në nivelin e zgjedhur dhe e lexon motori', async () => {
    const store = setup()
    const press = await store.put('exercises', { name: 'Dumbbell Shoulder Press', equipment: 'dumbbell' })
    const programId = await createProgram(store, 'Sipër/poshtë')
    const one = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const two = await addBlock(store, programId, { name: 'Blloku 2', weeks: 2 })
    const day = await addDay(store, programId, 'Sipër')
    const slot = await addSlot(store, day, { exerciseId: press.id, sets: 3, restSeconds: 90 })
    await editSlot(store, slot, { blockId: null, week: null }, { progression: { minRir: 2, incrementKg: 2.5 } })
    await editSlot(store, slot, { blockId: two, week: null }, { progression: { minRir: 1, incrementKg: 2 } })
    const view = (await programEditor(store, programId))!
    expect(view.plan(one, 2, day).slots[0].progression).toEqual({ minRir: 2, incrementKg: 2.5 })
    expect(view.plan(two, 1, day).slots[0].progression).toEqual({ minRir: 1, incrementKg: 2 })
    expect(view.rules(slot, { blockId: two, week: 1 }).progression.from).toEqual({ blockId: two, week: null })
  })

  it('kopja e programit dhe një ndryshim tjetër në të njëjtin nivel e mbajnë rregullin e progresit', async () => {
    const store = setup()
    const press = await store.put('exercises', { name: 'Dumbbell Shoulder Press', equipment: 'dumbbell' })
    const programId = await createProgram(store, 'Sipër/poshtë')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const day = await addDay(store, programId, 'Sipër')
    const slot = await addSlot(store, day, { exerciseId: press.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: block, week: null }, { progression: { minRir: 2, incrementKg: 2.5 } })
    await setRule(store, slot, { blockId: block, week: null }, { sets: 4 })
    const copy = await duplicateProgram(store, programId, 'Kopje')
    const view = (await programEditor(store, copy))!
    expect(view.plan(view.blocks[0].id, 1, view.days[0].id).slots[0]).toMatchObject({ sets: 4, progression: { minRir: 2, incrementKg: 2.5 } })
  })

  it('kopja e një programi shablloni mban shabllonin, që emrat të përkthehen; e një programi vetjak jo', async () => {
    const store = setup()
    const own = await createProgram(store, 'Push')
    expect((await store.get('programs', await duplicateProgram(store, own, 'Kopje')))!.template ?? null).toBeNull()
    await store.put('programs', { id: own, template: 'ppl_6' })
    expect((await store.get('programs', await duplicateProgram(store, own, 'Kopje 2')))!.template).toBe('ppl_6')
  })

  it('programi i ri ka një bllok dhe një ditë; lista tregon cili është aktiv', async () => {
    const store = setup()
    const first = await startProgram(store, '  Upper lower ')
    const second = await startProgram(store, 'PPL')
    const third = await startProgram(store, 'Arnold split')
    await switchProgram(store, first)
    const view = (await programEditor(store, second))!
    expect(view).toMatchObject({ name: 'PPL', active: false })
    expect(view.blocks.map((block) => [block.name, block.weeks])).toEqual([['Blloku 1', 4]])
    expect(view.days.map((day) => [day.name, day.number])).toEqual([['Dita 1', 1]])
    const pointer = { blockName: 'Blloku 1', blockWeeks: 4, week: 1, run: 1, weekOfProgram: 1, completed: false }
    const summary = { draft: false, template: null, description: null, blocks: 1, days: 1, weeks: 4 }
    expect(await programList(store)).toEqual([
      { id: first, name: 'Upper lower', active: true, ...summary, pointer },
      { id: third, name: 'Arnold split', active: false, ...summary, pointer: null },
      { id: second, name: 'PPL', active: false, ...summary, pointer: null },
    ])
  })

  it('Shortcut to Size i krijuar para shablloneve (pa `template`) njihet si shablloni i tij te lista', async () => {
    const store = setup()
    const sts = await ensureShortcutToSize(store)
    expect(sts.template ?? null).toBeNull()
    const own = await startProgram(store, 'Imi')
    const list = await programList(store)
    expect(list.find((row) => row.id === sts.id)?.template).toBe('shortcut_to_size')
    expect(list.find((row) => row.id === own)?.template).toBeNull()
  })

  it('ushtrimi nga biblioteka: pushim 60 s për barkun dhe pulpat, pa dyfishuar një ushtrim me të njëjtin emër', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Prova')
    const existing = await store.put('exercises', { name: 'Barbell Squat', equipment: 'barbell' })
    const view = (await programEditor(store, programId))!
    const day = view.days[0].id
    const squat = await addSlotFromLibrary(store, day, { id: 'Barbell_Squat', name: 'Barbell Squat', equipment: 'barbell', primary: ['quadriceps'], secondary: [] })
    const crunch = await addSlotFromLibrary(store, day, { id: 'Crunches', name: 'Crunches', equipment: 'bodyweight', primary: ['abdominals'], secondary: [] })
    const after = (await programEditor(store, programId))!
    expect(after.days[0].slots.map((slot) => [slot.id, slot.name, slot.sets, slot.restSeconds])).toEqual([
      [squat, 'Barbell Squat', 3, 90],
      [crunch, 'Crunches', 3, 60],
    ])
    expect(after.days[0].slots[0].exerciseId).toBe(existing.id)
    expect(await store.all('exercises')).toHaveLength(2)
  })

  it('programi mban të paktën një bllok dhe një ditë', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Prova')
    const view = (await programEditor(store, programId))!
    await expect(removeBlock(store, view.blocks[0].id)).rejects.toThrow('të paktën një bllok')
    await expect(removeDay(store, view.days[0].id)).rejects.toThrow('të paktën një ditë')
    const day = await addDay(store, programId, 'B')
    await removeDay(store, day)
    expect((await programEditor(store, programId))!.days.map((entry) => entry.name)).toEqual(['Dita 1'])
  })

  it('kur blloku shkurtohet, treguesi kalon te java e tij e fundit', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Prova')
    await switchProgram(store, programId)
    const [state] = await store.where('program_state', 'program_id', programId)
    await store.put('program_state', { id: state.id, week: 4 })
    await updateBlock(store, String(state.block_id), { weeks: 2 })
    expect(await trainingSnapshot(store)).toMatchObject({ plan: { week: 2, blockWeeks: 2 } })
  })

  it('ushtrimi i ri për një nivel vjen nga biblioteka', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Prova')
    const view = (await programEditor(store, programId))!
    const slot = await addSlotFromLibrary(store, view.days[0].id, { id: 'Barbell_Squat', name: 'Barbell Squat', equipment: 'barbell', primary: ['quadriceps'], secondary: [] })
    await setSlotExercise(store, slot, { blockId: view.blocks[0].id, week: 2 }, { id: 'Front_Squat', name: 'Front Squat', equipment: 'barbell', primary: ['quadriceps'], secondary: [] })
    const after = (await programEditor(store, programId))!
    const exercise = after.rules(slot, { blockId: view.blocks[0].id, week: 2 }).exerciseId.value
    expect(after.exercises[exercise]?.name).toBe('Front Squat')
    expect(after.days[0].slots[0].name).toBe('Barbell Squat')
  })

  it('kopjo programin, riemërtoje dhe fshije; programi aktiv nuk fshihet', async () => {
    const store = setup()
    const bench = await store.put('exercises', { name: 'Bench Press', equipment: 'barbell' })
    const programId = await createProgram(store, 'Origjinali')
    const block = await addBlock(store, programId, { name: 'Blloku 1', weeks: 2 })
    const day = await addDay(store, programId, 'A')
    const slot = await addSlot(store, day, { exerciseId: bench.id, sets: 3, restSeconds: 90 })
    await setRule(store, slot, { blockId: block, week: 2 }, { sets: 5 })

    const copyId = await duplicateProgram(store, programId, 'Kopja')
    await renameProgram(store, copyId, 'Kopja ime')
    const copy = (await programModel(store, copyId))!
    expect(copy.row.name).toBe('Kopja ime')
    const [copyBlockRow] = copy.engine.blocks
    expect(planSession(copy.engine, { run: 1, blockId: copyBlockRow.id, week: 2, dayId: copy.engine.days[0].id, completed: false }).slots[0].sets).toBe(5)
    expect(copyBlockRow.id).not.toBe(block)

    await switchProgram(store, programId)
    await expect(deleteProgram(store, programId)).rejects.toThrow('Programi aktiv nuk fshihet')
    await deleteProgram(store, copyId)
    // Del vetëm nga lista; rreshtat mbeten (V264a).
    expect((await programList(store)).map((row) => row.id)).toEqual([programId])
    expect(await programModel(store, copyId)).not.toBeNull()
  })
})

describe('kohëzgjatja e ditës te Struktura (V144)', () => {
  it('del nga java e tanishme e programit, si te Sot dhe Programi, jo nga Java 0', async () => {
    const store = setup()
    const program = await ensureShortcutToSize(store)
    await switchProgram(store, program.id)
    const [state] = await store.where('program_state', 'program_id', program.id)
    const blocks = (await store.where('program_blocks', 'program_id', program.id)).sort((a, b) => Number(a.position) - Number(b.position))
    const minutesOf = async () => {
      const view = (await programEditor(store, program.id))!
      const snapshot = (await trainingSnapshot(store))!
      const day = view.days.find((candidate) => candidate.id === snapshot.plan.dayId)!
      return { structure: view.dayMinutes(day.id), today: workoutMinutes(snapshot.plan.slots), java0: workoutMinutes(view.plan(blocks[0].id, 1, day.id).slots) }
    }
    // Java 0 ka më pak sete: koha e saj është një tjetër.
    expect(await minutesOf()).toMatchObject({ structure: (await minutesOf()).today })
    await store.put('program_state', { id: state.id, block_id: blocks[1].id, week: 2 })
    const later = await minutesOf()
    expect(later.structure).toBe(later.today)
    expect(later.structure).toBeGreaterThan(later.java0)
  })

  it('programi pa tregues ose i mbaruar: blloku i parë, java 1', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Prova')
    const view = (await programEditor(store, programId))!
    expect(view.current).toEqual({ blockId: view.blocks[0].id, week: 1 })
  })
})

describe('superset-et dhe qarqet te editori (V110)', () => {
  /** Një ditë me `count` slote; kthen id-të sipas radhës. */
  async function dayWith(count: number) {
    const store = setup()
    const programId = await createProgram(store, 'Prova')
    await addBlock(store, programId, { name: 'Blloku 1', weeks: 1 })
    const day = await addDay(store, programId, 'A')
    const slots: string[] = []
    for (let index = 0; index < count; index++) {
      const exercise = await store.put('exercises', { name: `Ushtrimi ${index + 1}`, equipment: 'cable' })
      slots.push(await addSlot(store, day, { exerciseId: exercise.id, sets: 3, restSeconds: 60 + index * 30 }))
    }
    return { store, programId, day, slots }
  }
  const groups = async (store: ReturnType<typeof setup>, day: string) => (await store.where('program_slots', 'day_id', day)).sort((a, b) => Number(a.position) - Number(b.position)).map((row) => row.superset_group ?? null)
  const rests = async (store: ReturnType<typeof setup>, day: string) => (await store.where('program_slots', 'day_id', day)).sort((a, b) => Number(a.position) - Number(b.position)).map((row) => row.rest_seconds)

  it('lidhja e dy sloteve u jep një numër të ri dhe pushimin e të parit', async () => {
    const { store, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    const [first, second, third] = await groups(store, day)
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(third).toBeNull()
    expect(await rests(store, day)).toEqual([60, 60, 120])
  })

  it('sloti i parë nuk lidhet; një slot i lidhur bashkohet me grupin e mëparshëm', async () => {
    const { store, day, slots } = await dayWith(3)
    await expect(linkSlotToPrevious(store, slots[0])).rejects.toThrow()
    await linkSlotToPrevious(store, slots[1])
    await linkSlotToPrevious(store, slots[2])
    const [a, b, c] = await groups(store, day)
    expect(new Set([a, b, c]).size).toBe(1)
    expect(a).not.toBeNull()
    expect(await rests(store, day)).toEqual([60, 60, 60])
  })

  it('një slot që është vetë në superset hyn me gjithë superset-in e vet; mbi 4 refuzohet', async () => {
    const { store, day, slots } = await dayWith(6)
    await linkSlotToPrevious(store, slots[2]) // B–C
    await linkSlotToPrevious(store, slots[1]) // A me B–C: A–B–C
    const [a, b, c] = await groups(store, day)
    expect(a).not.toBeNull()
    expect([b, c]).toEqual([a, a])
    expect((await rests(store, day)).slice(0, 3)).toEqual([60, 60, 60])
    await linkSlotToPrevious(store, slots[4]) // D–E
    await expect(linkSlotToPrevious(store, slots[3])).rejects.toThrow() // 3 + 2 > 4
    expect((await groups(store, day)).slice(3, 5).every((group) => group !== null && group !== a)).toBe(true)
  })

  it('grupi i mëparshëm me 4 slote nuk pranon të pestin', async () => {
    const { store, day, slots } = await dayWith(5)
    for (const id of slots.slice(1, 4)) await linkSlotToPrevious(store, id)
    await expect(linkSlotToPrevious(store, slots[4])).rejects.toThrow()
    expect((await groups(store, day))[4]).toBeNull()
  })

  it('shkëputja e një sloti të grupit prej dy e shpërndan grupin; te qarku mbetet çifti', async () => {
    const { store, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    await unlinkSlot(store, slots[1])
    expect(await groups(store, day)).toEqual([null, null, null])
    await linkSlotToPrevious(store, slots[1])
    await linkSlotToPrevious(store, slots[2])
    await unlinkSlot(store, slots[2])
    const [a, b, c] = await groups(store, day)
    expect(a).not.toBeNull()
    expect(b).toBe(a)
    expect(c).toBeNull()
  })

  it('shkëputja e slotit në mes të qarkut lë dy slote vetëm', async () => {
    const { store, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    await linkSlotToPrevious(store, slots[2])
    await unlinkSlot(store, slots[1])
    expect(await groups(store, day)).toEqual([null, null, null])
  })

  it('pushimi i një sloti në grup ndryshon gjithë grupin, edhe në një nivel bllok', async () => {
    const { store, programId, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    await editSlot(store, slots[1], { blockId: null, week: null }, { restSeconds: 75 })
    expect(await rests(store, day)).toEqual([75, 75, 120])
    const view = (await programEditor(store, programId))!
    await editSlot(store, slots[0], { blockId: view.blocks[0].id, week: null }, { restSeconds: 45 })
    expect(view.rules(slots[0], { blockId: null, week: null }).restSeconds.value).toBe(75)
    const after = (await programEditor(store, programId))!
    const scope = { blockId: view.blocks[0].id, week: null }
    expect(after.rules(slots[1], scope).restSeconds.value).toBe(45)
    expect(after.rules(slots[2], scope).restSeconds.value).toBe(120)
  })

  it('radha e re shkruhet e tëra përnjëherë: asnjë çast me dy ushtrime në të njëjtin vend', async () => {
    const { store, day, slots } = await dayWith(6)
    const seen: Promise<number[]>[] = []
    // Ekrani lexon pas çdo njoftimi: një shkrim rresht për rresht do t'i jepte për një çast dy ushtrime me vendin 0.
    const stop = store.subscribe(() => seen.push(store.where('program_slots', 'day_id', day).then((rows) => rows.map((row) => Number(row.position)).sort((a, b) => a - b))))
    const next = [slots[5], ...slots.slice(0, 5)]
    await reorderSlots(store, day, next)
    stop()
    expect(await Promise.all(seen)).toEqual([[0, 1, 2, 3, 4, 5]])
    const rows = await store.where('program_slots', 'day_id', day)
    expect(rows.sort((a, b) => Number(a.position) - Number(b.position)).map((row) => row.id)).toEqual(next)
  })

  it('lëvizja jashtë grupit e shkëput: numri që mbetet vetëm bëhet null', async () => {
    const { store, day, slots } = await dayWith(4)
    await linkSlotToPrevious(store, slots[1])
    // Sloti 1 shkon në fund: sloti 0 mbetet vetëm, sloti 1 është vetëm te fundi.
    await reorderSlots(store, day, [slots[0], slots[2], slots[3], slots[1]])
    expect(await groups(store, day)).toEqual([null, null, null, null])
  })

  it('dy pjesë të ndara të të njëjtit numër marrin numra të ndryshëm', async () => {
    const { store, day, slots } = await dayWith(5)
    await linkSlotToPrevious(store, slots[1])
    await linkSlotToPrevious(store, slots[2])
    await linkSlotToPrevious(store, slots[3])
    // Një slot i pestë futet në mes: A B [E] C D → numri i përbashkët ndahet në dy çifte.
    await reorderSlots(store, day, [slots[0], slots[1], slots[4], slots[2], slots[3]])
    const [a, b, , c, d] = await groups(store, day)
    expect(a).not.toBeNull()
    expect(b).toBe(a)
    expect(c).not.toBeNull()
    expect(d).toBe(c)
    expect(c).not.toBe(a)
  })

  it('heqja e një sloti nga një çift e lë tjetrin vetëm', async () => {
    const { store, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    await removeSlot(store, slots[0])
    expect(await groups(store, day)).toEqual([null, null])
  })

  it('pamja e editorit jep numrin e grupit të çdo sloti dhe kopja e ditës e mban', async () => {
    const { store, programId, day, slots } = await dayWith(3)
    await linkSlotToPrevious(store, slots[1])
    const view = (await programEditor(store, programId))!
    expect(view.days[0].slots.map((slot) => slot.supersetGroup !== null)).toEqual([true, true, false])
    expect(view.days[0].slots[0].supersetGroup).toBe(view.days[0].slots[1].supersetGroup)
    const copy = await copyDay(store, day, 'B')
    expect(await groups(store, copy)).toEqual(await groups(store, day))
  })
})

describe('sekondat dhe përsëritjet kur ndërrohet ushtrimi (V211)', () => {
  const library = (id: string, name: string) => ({ id, name, equipment: 'bodyweight' as const, primary: ['abdominals'], secondary: [] })

  it('një ushtrim me përsëritje që zë vendin e Plank-ut për gjithë programin merr 8–12, jo sekonda', async () => {
    const store = setup()
    const plank = await store.put('exercises', { name: 'Plank', equipment: 'bodyweight', tracking: 'timed', primary_muscles: ['rectus_abdominis'], secondary_muscles: [] })
    const programId = await startProgram(store, 'Imi')
    const view = (await programEditor(store, programId))!
    const slotId = await addSlot(store, view.days[0].id, { exerciseId: plank.id, sets: 3, restSeconds: 60 })
    await editSlot(store, slotId, { blockId: null, week: null }, { prescription: { type: 'timed', seconds: 45 } })
    await setSlotExercise(store, slotId, { blockId: null, week: null }, library('Crunches', 'Crunches'))
    const after = (await programEditor(store, programId))!
    const slot = planSession(after.engine, { run: 1, blockId: after.blocks[0].id, week: 1, dayId: after.days[0].id, completed: false }).slots[0]
    expect(slot.target).toMatchObject({ kind: 'reps', min: 8, max: 12 })
  })
})
