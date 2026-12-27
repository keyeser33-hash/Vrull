import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { saveGym, saveGymStep, readGym } from './gym'
import { hiddenExercises, setExerciseHidden } from './hidden-exercises'
import { removedExercises, setExerciseRemoved } from './own-exercises'
import { createLocalStore } from './store'
import { rememberKeep, rememberSwap } from './swap-memory'
import { createSync } from './sync'

// V262(g): dy telefona pa rrjet nuk ia humbin njëri-tjetrit zërat brenda një liste.

const USER = '11111111-1111-4111-8111-111111111111'

function device(remote: FakeRemote, start: string) {
  const db = createDatabase(`maps-${crypto.randomUUID()}`)
  let clock = Date.parse(start)
  const now = () => new Date((clock += 1000))
  return {
    store: createLocalStore(db, { userId: () => USER, now }),
    sync: createSync({ db, remote, userId: () => USER, now }),
    later: (minutes: number) => {
      clock += minutes * 60_000
    },
  }
}

async function twoPhones(seed: (store: ReturnType<typeof device>['store']) => Promise<unknown> = async () => {}) {
  const remote = createFakeRemote()
  const a = device(remote, '2026-11-30T08:00:00.000Z')
  await a.store.put('user_settings', { wake_time: '07:00', reminders: {}, weight_steps: { barbell: 2.5, dumbbell: 2, cable: 5, machine: 5 } })
  await seed(a.store)
  await a.sync.run()
  const b = device(remote, '2026-11-30T09:00:00.000Z')
  await b.sync.run()
  return { a, b }
}

const settle = async (...phones: ReturnType<typeof device>[]) => {
  for (const phone of [...phones, ...phones]) await phone.sync.run()
}
const reminders = async (phone: ReturnType<typeof device>) => (await phone.store.all('user_settings'))[0].reminders as Record<string, unknown>

describe('listat e cilësimeve bashkohen zë për zë (V262g)', () => {
  it('fshehura, hequra, ndërrimet dhe pajisjet e dy telefonave mbeten të gjitha', async () => {
    const { a, b } = await twoPhones()
    await setExerciseHidden(a.store, 'Barbell_Squat', true)
    await setExerciseRemoved(a.store, 'ex-a', true)
    await rememberSwap(a.store, { slotId: 's1', sessionId: 'n1', exerciseId: 'e1' })
    await rememberSwap(a.store, { slotId: 's3', sessionId: 'n1', exerciseId: 'e1' })
    await rememberKeep(a.store, 's1', 'e1', 'no')
    await saveGym(a.store, { maxDumbbellKg: 30 })
    await saveGymStep(a.store, 'cable', 2.5)
    b.later(5)
    await setExerciseHidden(b.store, 'Deadlift', true)
    await setExerciseRemoved(b.store, 'ex-b', true)
    await rememberSwap(b.store, { slotId: 's2', sessionId: 'n2', exerciseId: 'e2' })
    await rememberSwap(b.store, { slotId: 's3', sessionId: 'n2', exerciseId: 'e2' })
    await rememberKeep(b.store, 's2', 'e2', 'yes')
    await saveGym(b.store, { plates: [20, 10, 5] })
    await saveGymStep(b.store, 'machine', 10)

    await settle(a, b)

    for (const phone of [a, b]) {
      expect(Object.keys(await hiddenExercises(phone.store)).sort()).toEqual(['Barbell_Squat', 'Deadlift'])
      expect(Object.keys(await removedExercises(phone.store)).sort()).toEqual(['ex-a', 'ex-b'])
      expect((await reminders(phone)).swap_log).toEqual({ s1: [['n1', 'e1']], s2: [['n2', 'e2']], s3: [['n1', 'e1'], ['n2', 'e2']] })
      expect((await reminders(phone)).swap_keep).toEqual({ 's1:e1': 'no', 's2:e2': 'yes' })
      expect(await readGym(phone.store)).toEqual({ plates: [20, 10, 5], maxDumbbellKg: 30 })
      expect((await phone.store.all('user_settings'))[0].weight_steps).toMatchObject({ cable: 2.5, machine: 10 })
    }
  })

  it('një zë i hequr nga lista mbetet i hequr, edhe kur telefoni tjetër shton një tjetër', async () => {
    const { a, b } = await twoPhones((store) => setExerciseHidden(store, 'Barbell_Squat', true))
    await setExerciseHidden(a.store, 'Barbell_Squat', false)
    b.later(5)
    await setExerciseHidden(b.store, 'Deadlift', true)

    await settle(a, b)

    for (const phone of [a, b]) expect(Object.keys(await hiddenExercises(phone.store))).toEqual(['Deadlift'])
  })

  it('i hequr pasi telefoni tjetër sinkronizoi i pari: heqja nuk kthehet', async () => {
    const { a, b } = await twoPhones((store) => setExerciseRemoved(store, 'ex-a', true))
    await setExerciseRemoved(a.store, 'ex-a', false)
    b.later(5)
    await setExerciseRemoved(b.store, 'ex-b', true)

    await settle(b, a)

    for (const phone of [a, b]) expect(Object.keys(await removedExercises(phone.store))).toEqual(['ex-b'])
  })

  it('shënja e pajisjeve (hapi i ndryshuar) nuk ia mbishkruan disqet telefonit tjetër', async () => {
    const { a, b } = await twoPhones()
    await saveGym(a.store, { plates: [20, 10] })
    b.later(5)
    await saveGymStep(b.store, 'cable', 2.5)

    await settle(a, b)

    for (const phone of [a, b]) expect(await readGym(phone.store)).toEqual({ plates: [20, 10], maxDumbbellKg: null })
  })

  it('kthimi te vlera e mëparshme, më i ri se ndryshimi i telefonit tjetër, fiton (V249a)', async () => {
    const { a, b } = await twoPhones((store) => saveGym(store, { maxDumbbellKg: 30 }))
    await saveGym(b.store, { maxDumbbellKg: 40 })
    await setExerciseHidden(b.store, 'Deadlift', true)
    await b.sync.run()
    a.later(180)
    await saveGym(a.store, { maxDumbbellKg: 35 })
    await saveGym(a.store, { maxDumbbellKg: 30 })
    await setExerciseHidden(a.store, 'Deadlift', true)
    await setExerciseHidden(a.store, 'Deadlift', false)

    await settle(a, b)

    for (const phone of [a, b]) {
      expect((await readGym(phone.store)).maxDumbbellKg).toBe(30)
      expect(Object.keys(await hiddenExercises(phone.store))).toEqual([])
    }
  })
})
