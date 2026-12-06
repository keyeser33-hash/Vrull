import { createDatabase } from './db'
import { programList, type TemplateNames } from './program-editor'
import { daysForTemplate, startTemplate } from './program-start'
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
    expect(await readProfile(store)).toMatchObject({ trainingDays: [1, 2, 4], trainingTime: '18:30' })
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
