import { createDatabase } from './db'
import { programList, type TemplateNames } from './program-editor'
import { savedDays } from './program-days'
import { deleteProgram } from './program-editor'
import { daysForTemplate, proposedDays, resumePoint, startProgramme, startTemplate } from './program-start'
import { completeOnboarding, readProfile } from './profile'
import { createLocalStore } from './store'
import { trainingSnapshot } from './training'

// Nisja e një shablloni si programi aktiv (V102, V103): kopja jo-draft, aktive te java 1, ditët e
// stërvitjes sa ditët e programit; programi i mëparshëm mbetet me treguesin e vet.

const USER = '11111111-1111-4111-8111-111111111111'
const NAMES: TemplateNames = {
  program: {
    shortcut_to_size: 'Shortcut to Size',
    full_body_3: 'Full body 3 ditë',
    upper_lower_4: 'Upper/Lower 4 ditë',
    home_basics_3: 'Bazat në shtëpi',
    full_body_glutes_3: 'Full body me theks te këmbët dhe vithet',
    ppl_6: 'Push/Pull/Legs',
    upper_lower_glutes_4: 'Upper/Lower me theks poshtë',
    ppl_periodized_6: 'Push/Pull/Legs me periodizim',
    powerbuilding_5: 'Powerbuilding',
    glutes_legs_5: 'Këmbët dhe vithet, 5 ditë',
  },
  block: { base: 'Bazat', strength: 'Forca', volume: 'Vëllimi', peak: 'Kulmi', deload: 'Ulja' },
  day: { fullA: 'Dita A', fullB: 'Dita B', fullC: 'Dita C', squat: 'Squat' },
}

async function setup(trainingDays = [1, 2, 4, 5]) {
  const store = createLocalStore(createDatabase(`start-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-12-06T09:00:00') })
  await completeOnboarding(store, { weightKg: 64, trainingDays, trainingTime: '18:30', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-06T08:00:00'))
  return store
}

describe('nisja e një shablloni', () => {
  it('kopja bëhet aktive, jo draft, te blloku i parë, java 1, dita e parë', async () => {
    const store = await setup()
    const programId = await startTemplate(store, 'full_body_glutes_3', NAMES)
    const list = await programList(store)
    expect(list.find((program) => program.id === programId)).toMatchObject({ name: 'Full body me theks te këmbët dhe vithet', active: true, draft: false, template: 'full_body_glutes_3' })
    expect(list.find((program) => program.name === 'Shortcut to Size')).toMatchObject({ active: false })
    const snapshot = await trainingSnapshot(store)
    expect(snapshot).toMatchObject({ programName: 'Full body me theks te këmbët dhe vithet', pointer: { week: 1 }, plan: { dayNumber: 1, blockName: 'Bazat' } })
    expect(snapshot!.plan.slots.map((slot) => snapshot!.exercises[slot.exerciseId].name)).toEqual(['Goblet Squat', 'Barbell Hip Thrust', 'Wide-Grip Pulldown', 'Dumbbell Bench Press', 'Thigh Abductor', 'Plank'])
    // "Wide-Grip Pulldown" është ushtrimi i Shortcut to Size me të njëjtën ID të bibliotekës: historia mbetet bashkë.
  })

  it('ditët bëhen sa ditët e programit; ora e stërvitjes mbetet', async () => {
    const store = await setup([1, 2, 4, 5])
    await startTemplate(store, 'full_body_glutes_3', NAMES)
    expect(await readProfile(store)).toMatchObject({ trainingDays: [1, 3, 5], trainingTime: '18:30' })
  })

  it('ditët e zgjedhura me dorë fitojnë', async () => {
    const store = await setup([1, 2, 4, 5])
    await startTemplate(store, 'powerbuilding_5', NAMES, [1, 2, 3, 5, 6])
    expect((await readProfile(store)).trainingDays).toEqual([1, 2, 3, 5, 6])
  })

  it('daysForTemplate: mbeten kur përputhen, përshtaten kur jo', () => {
    expect(daysForTemplate('upper_lower_4', [1, 2, 4, 5])).toEqual([1, 2, 4, 5])
    expect(daysForTemplate('ppl_6', [1, 3, 5])).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('ndërrimi i programit ruan ditët e tua (V215)', () => {
  const settings = async (store: Awaited<ReturnType<typeof setup>>) => (await store.all('user_settings'))[0]
  const shortcut = async (store: Awaited<ReturnType<typeof setup>>) => (await programList(store)).find((program) => program.name === 'Shortcut to Size')!

  it('nga 4 ditë te 3 dhe mbrapa: të katërta, me orën e secilës', async () => {
    const store = await setup([1, 2, 4, 5])
    const row = await settings(store)
    await store.put('user_settings', { id: row.id, training_times: { '1': '18:30', '2': '18:30', '4': '18:30', '5': '07:15' } })
    const old = await shortcut(store)
    const three = await startTemplate(store, 'full_body_3', NAMES)
    expect((await readProfile(store)).trainingDays).toHaveLength(3)
    expect(await savedDays(store, old.id)).toEqual({ days: [1, 2, 4, 5], times: { '1': '18:30', '2': '18:30', '4': '18:30', '5': '07:15' } })
    await startProgramme(store, old.id)
    expect((await settings(store)).training_days).toEqual([1, 2, 4, 5])
    expect((await settings(store)).training_times).toEqual({ '1': '18:30', '2': '18:30', '4': '18:30', '5': '07:15' })
    expect(await savedDays(store, three)).toMatchObject({ days: [1, 3, 5] })
  })

  it('pa kujtesë ditët përshtaten; të ruajturat kthehen siç ishin, edhe me numër tjetër', () => {
    expect(proposedDays([1, 2, 4], null, 4)).toEqual([1, 2, 4, 5])
    expect(proposedDays([1, 3, 5], [2, 3, 6, 7], 4)).toEqual([2, 3, 6, 7])
    expect(proposedDays([1, 3, 5], [2, 4, 6], 4)).toEqual([2, 4, 6])
  })

  it('"Vazhdo nga" vetëm kur programi ishte nisur dhe s\'ka mbaruar', async () => {
    const store = await setup()
    const old = await shortcut(store)
    expect(await resumePoint(store, old.id)).toBeNull()
    const [state] = await store.where('program_state', 'program_id', old.id)
    await store.put('program_state', { id: state.id, started_at: '2026-12-06T09:00:00Z' })
    expect(await resumePoint(store, old.id)).toMatchObject({ blockName: 'Java 0', week: 1, run: 1 })
    await store.put('program_state', { id: state.id, completed_at: '2026-12-06T10:00:00Z' })
    expect(await resumePoint(store, old.id)).toBeNull()
  })

  it('programi i hequr i mban ditët e tij të ruajtura, për "Zhbëj" dhe për telefonin që e nisi (V264a)', async () => {
    const store = await setup()
    const old = await shortcut(store)
    await startTemplate(store, 'full_body_3', NAMES)
    expect(await savedDays(store, old.id)).not.toBeNull()
    await deleteProgram(store, old.id)
    expect(await savedDays(store, old.id)).not.toBeNull()
  })
})
