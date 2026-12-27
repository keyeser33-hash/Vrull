import { createDatabase } from './db'
import { savedDays } from './program-days'
import { resumableCopy } from './program-start'
import { programList, type TemplateNames } from './program-editor'
import { proposedDays, startProgramme, startTemplate } from './program-start'
import { completeOnboarding } from './profile'
import { createLocalStore, type LocalStore } from './store'
import { closeForgottenSessions, openBeforeSwitch, openSessionStrip, saveSet, startWorkout, trainingSnapshot } from './training'

// Ndërrimi i programit (Vala 24, rishikimi): seanca e hapur e programit të lënë, një shkrim i vetëm për
// programin aktiv dhe ditët, dhe ditët e ruajtura që kthehen siç ishin.

const USER = '11111111-1111-4111-8111-111111111111'
const NAMES = { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as unknown as TemplateNames

async function setup() {
  const clock = { now: new Date('2026-12-07T09:00:00') }
  const store = createLocalStore(createDatabase(`change-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock.now })
  await completeOnboarding(store, { weightKg: 64, trainingDays: [1, 2, 4, 5], trainingTime: '18:30', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-06T08:00:00'))
  const old = (await programList(store)).find((program) => program.name === 'Shortcut to Size')!
  return { store, clock, old: old.id }
}

async function logSet(store: LocalStore, sessionId: string) {
  const slot = (await trainingSnapshot(store))!.plan.slots[0]
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
}

const session = (store: LocalStore, id: string) => store.get('workout_sessions', id)
const pointer = async (store: LocalStore, programId: string) => (await store.where('program_state', 'program_id', programId))[0]
const settings = async (store: LocalStore) => (await store.all('user_settings'))[0]

describe('ndërrimi i programit me një seancë të hapur', () => {
  it('me sete mbyllet si e bërë në orën e setit të fundit dhe treguesi i atij programi ecën', async () => {
    const { store, clock, old } = await setup()
    const id = await startWorkout(store)
    clock.now = new Date('2026-12-07T09:10:00')
    await logSet(store, id)
    expect(await openBeforeSwitch(store, null)).toMatchObject({ sets: 1 })
    const before = await pointer(store, old)

    clock.now = new Date('2026-12-07T11:00:00')
    await startTemplate(store, 'full_body_3', NAMES)

    expect(await session(store, id)).toMatchObject({ status: 'completed', ended_at: new Date('2026-12-07T09:10:00').toISOString() })
    expect((await pointer(store, old)).day_id).not.toBe(before.day_id)
    expect(await openSessionStrip(store)).toBeNull()
  })

  it('pa sete mbetet e hapur te programi i lënë, fleta nuk e përmend dhe treguesi mbetet', async () => {
    const { store, old } = await setup()
    const id = await startWorkout(store)
    expect(await openBeforeSwitch(store, null)).toBeNull()
    const before = await pointer(store, old)
    await startTemplate(store, 'full_body_3', NAMES)
    expect(await session(store, id)).toMatchObject({ status: 'in_progress' })
    expect(await openSessionStrip(store)).toBeNull()
    expect((await pointer(store, old)).day_id).toBe(before.day_id)
  })

  it('pa seancë të hapur, ose për vetë programin, asgjë', async () => {
    const { store, old } = await setup()
    expect(await openBeforeSwitch(store, null)).toBeNull()
    await startWorkout(store)
    expect(await openBeforeSwitch(store, old)).toBeNull()
  })

  it('seancat e mbetura nga versionet e vjetra: rripi nuk i tregon, dhe mbyllen edhe jashtë programit aktiv', async () => {
    const { store, clock, old } = await setup()
    const id = await startWorkout(store)
    await logSet(store, id)
    const other = await startTemplate(store, 'full_body_3', NAMES)
    // Si e linte versioni i vjetër: seanca e programit të lënë ende e hapur.
    await store.put('workout_sessions', { id, status: 'in_progress', ended_at: null })
    expect((await settings(store)).active_program_id).toBe(other)
    // Me sete dhe e nisur para më pak se 12 orësh ajo vjen para programit aktiv (V264c).
    expect((await openSessionStrip(store))?.id).toBe(id)

    clock.now = new Date('2026-12-10T09:00:00')
    await closeForgottenSessions(store)
    expect(await session(store, id)).toMatchObject({ status: 'completed' })
    expect((await pointer(store, old)).day_id).not.toBe((await session(store, id))!.day_id)
  })
})

describe('nisja e programit dhe ditët e tij', () => {
  it('programi aktiv dhe ditët shkruhen bashkë: asnjë çast me programin e ri dhe ditët e të vjetrit', async () => {
    const { store } = await setup()
    const seen: { program: unknown; days: unknown }[] = []
    const put = store.put.bind(store)
    store.put = async (table, values, options) => {
      const row = await put(table, values, options)
      if (table === 'user_settings') seen.push({ program: row.active_program_id, days: row.training_days })
      return row
    }
    const three = await startTemplate(store, 'full_body_3', NAMES)
    expect(seen.filter((entry) => entry.program === three).map((entry) => (entry.days as number[]).length)).not.toContain(4)
  })

  it('ditët e ruajtura kthehen siç ishin, edhe kur numri nuk është ai i programit', async () => {
    expect(proposedDays([1, 3, 5], [2, 4, 6], 4)).toEqual([2, 4, 6])
    const { store, old } = await setup()
    const three = await startTemplate(store, 'full_body_3', NAMES, [1, 3, 5, 6])
    await startProgramme(store, old)
    await startProgramme(store, three)
    expect((await settings(store)).training_days).toEqual([1, 3, 5, 6])
    expect((await savedDays(store, old))!.days).toEqual([1, 2, 4, 5])
  })

  it('një orë e ndryshuar ndërkohë mbetet; vetëm ditët që shtohen marrin orën e ruajtur', async () => {
    const { store, old } = await setup()
    await store.put('user_settings', { id: (await settings(store)).id, training_times: { '1': '18:30', '2': '18:30', '4': '18:30', '5': '07:15' } })
    // Ditët e dhëna: full body pa to do të merrte të hënën, të mërkurën dhe të premten (V224a).
    await startTemplate(store, 'full_body_3', NAMES, [1, 2, 4])
    await store.put('user_settings', { id: (await settings(store)).id, training_times: { '1': '06:00', '2': '06:00', '4': '06:00' } })
    await startProgramme(store, old)
    expect((await settings(store)).training_times).toEqual({ '1': '06:00', '2': '06:00', '4': '06:00', '5': '07:15' })
  })
})

describe('nisja e një shablloni që e ke tashmë (V253e)', () => {
  const copies = async (store: LocalStore) => (await programList(store)).filter((program) => program.template === 'full_body_3')

  it('kopja e nisur ofrohet për "Vazhdo nga …", me ditët e saj', async () => {
    const { store, clock, old } = await setup()
    const first = await startTemplate(store, 'full_body_3', NAMES, [2, 4, 6])
    const sessionId = await startWorkout(store)
    await logSet(store, sessionId)
    clock.now = new Date('2026-12-08T09:00:00')
    await startProgramme(store, old)
    expect(await resumableCopy(store, 'full_body_3')).toMatchObject({ id: first, point: { week: 1, run: 1 }, days: [2, 4, 6] })
    // "Nis nga e para" krijon një tjetër.
    expect(await startTemplate(store, 'full_body_3', NAMES)).not.toBe(first)
    expect(await copies(store)).toHaveLength(2)
  })

  it('një kopje e paprekur ripërdoret, pa një të dytë', async () => {
    const { store, old } = await setup()
    const first = await startTemplate(store, 'full_body_3', NAMES)
    await startProgramme(store, old)
    expect(await resumableCopy(store, 'full_body_3')).toBeNull()
    expect(await startTemplate(store, 'full_body_3', NAMES)).toBe(first)
    expect(await copies(store)).toHaveLength(1)
  })
})
