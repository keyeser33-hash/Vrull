import { planSession } from '@/program/engine'
import { loadLibrary } from '@/program/library'
import { createDatabase } from './db'
import { addSlot, addSlotFromLibrary, programEditor, type ProgramEditorView, setSlotExercise, startProgram } from './program-editor'
import { createLocalStore, type LocalStore } from './store'
import { ensureShortcutToSize, exerciseFromLibrary, programModel, switchProgram, upgradeHeldExercises } from './training'

// Ushtrimet me kohë (V211, rishikimi i Valës 24): asnjë ndërrim nuk fshin sekondat, dhe Plank e mbajtjet e
// tjera statike të bibliotekës shtohen me kohë.

const USER = '11111111-1111-4111-8111-111111111111'
const BASE = { blockId: null, week: null }
const setup = () => createLocalStore(createDatabase(`hold-${crypto.randomUUID()}`), { userId: () => USER })

const entry = async (id: string) => (await loadLibrary()).find((candidate) => candidate.id === id)!

function targets(view: ProgramEditorView, slotId: string) {
  const day = view.days.find((candidate) => candidate.slots.some((slot) => slot.id === slotId))!
  return view.blocks.flatMap((block) =>
    Array.from({ length: block.weeks }, (_, index) =>
      planSession(view.engine, { run: 1, blockId: block.id, week: index + 1, dayId: day.id, completed: false }).slots.find((slot) => slot.slotId === slotId)!.target,
    ),
  )
}

/** Sloti i Plank-ut te Shortcut to Size, me Side Plank në javë të tjera. */
async function shortcutPlank(store: LocalStore) {
  const program = await ensureShortcutToSize(store)
  await switchProgram(store, program.id)
  const model = (await programModel(store, program.id))!
  const slot = model.engine.slots.find((candidate) => model.exercises[candidate.exerciseId].name === 'Plank')!
  return { programId: program.id, slotId: slot.id, plankId: slot.exerciseId }
}

describe('asnjë ndërrim nuk fshin sekondat', () => {
  it('Shortcut to Size: Plank i ndërruar për gjithë programin dhe i kthyer mban sekondat e çdo jave', async () => {
    const store = setup()
    const { programId, slotId } = await shortcutPlank(store)
    const view = async () => (await programEditor(store, programId))!
    const before = targets(await view(), slotId)
    const plank = (await loadLibrary()).find((candidate) => candidate.id === 'Plank')!
    await setSlotExercise(store, slotId, BASE, await entry('Russian_Twist'))
    const swapped = targets(await view(), slotId)
    // Javët me Side Plank mbajnë sekondat; javët e Russian Twist kanë përsëritje.
    before.forEach((target, index) => {
      if (swapped[index].kind === 'timed') expect(swapped[index]).toEqual(target)
    })
    expect(swapped.some((target) => target.kind === 'timed')).toBe(true)
    expect(swapped[0].kind).toBe('reps')
    await setSlotExercise(store, slotId, BASE, plank)
    expect(targets(await view(), slotId)).toEqual(before)
  })

  it('program i vetë: Plank 45 s te Crunch dhe mbrapa', async () => {
    const store = setup()
    const programId = await startProgram(store, 'Imi')
    const dayId = (await programEditor(store, programId))!.days[0].id
    const slotId = await addSlot(store, dayId, { exerciseId: await exerciseFromLibrary(store, await entry('Plank')), sets: 3, restSeconds: 60 })
    const { editSlot } = await import('./program-editor')
    await editSlot(store, slotId, BASE, { prescription: { type: 'timed', seconds: 45 } })
    const view = async () => (await programEditor(store, programId))!
    await setSlotExercise(store, slotId, BASE, await entry('Crunches'))
    expect(targets(await view(), slotId)[0]).toMatchObject({ kind: 'reps', min: 8, max: 12 })
    await setSlotExercise(store, slotId, BASE, await entry('Plank'))
    expect(targets(await view(), slotId)[0]).toEqual({ kind: 'timed', seconds: 45 })
  })
})

describe('mbajtjet statike shtohen me kohë', () => {
  it.each(['Plank', 'Side_Bridge', 'Isometric_Chest_Squeezes', 'Isometric_Neck_Exercise_-_Front_And_Back', 'Isometric_Neck_Exercise_-_Sides'])('%s', async (id) => {
    const store = setup()
    const programId = await startProgram(store, 'Imi')
    const dayId = (await programEditor(store, programId))!.days[0].id
    const slotId = await addSlotFromLibrary(store, dayId, await entry(id))
    const view = (await programEditor(store, programId))!
    expect(view.exercises[view.days[0].slots[0].exerciseId].tracking).toBe('timed')
    expect(targets(view, slotId)[0]).toEqual({ kind: 'timed', seconds: 30 })
  })

  it('rreshti i vjetër me përsëritje ndreqet, dhe setet e tij mbeten', async () => {
    const store = setup()
    const row = await store.put('exercises', { name: 'Plank', library_id: 'Plank', equipment: 'bodyweight', tracking: 'bodyweight_reps', primary_muscles: [], secondary_muscles: [] })
    const set = await store.put('set_logs', { session_id: crypto.randomUUID(), exercise_id: row.id, set_number: 1, reps: 40 })
    expect(await exerciseFromLibrary(store, await entry('Plank'))).toBe(row.id)
    expect((await store.get('exercises', row.id))!.tracking).toBe('timed')
    expect(await store.get('set_logs', set.id)).toMatchObject({ reps: 40 })

    await store.put('exercises', { id: row.id, tracking: 'bodyweight_reps' })
    await upgradeHeldExercises(store)
    expect((await store.get('exercises', row.id))!.tracking).toBe('timed')
  })

  it('shablloni me Plank me kohë ndreq rreshtin e vjetër', async () => {
    const store = setup()
    const row = await store.put('exercises', { name: 'Plank', library_id: 'Plank', equipment: 'bodyweight', tracking: 'bodyweight_reps', primary_muscles: [], secondary_muscles: [] })
    const { createFromTemplate } = await import('./program-editor')
    await createFromTemplate(store, 'full_body_3', { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as never)
    expect((await store.get('exercises', row.id))!.tracking).toBe('timed')
  })
})
