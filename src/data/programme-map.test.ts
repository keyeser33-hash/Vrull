import { sampleWeek, TODAY, type TestClock } from '@/routes/programme-test-setup'
import { createDatabase } from './db'
import { phaseReview, programmeMap, programmeResult } from './programme-map'
import { createLocalStore, type LocalStore } from './store'
import { activeProgram, finishWorkout, restartProgram, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'

// Harta e programit (V183), pasqyra e fazës (V184) dhe rezultati (V185) mbi bazën: Shortcut to Size.

const clock: TestClock = { date: TODAY }
let store: LocalStore
beforeEach(async () => {
  store = createLocalStore(createDatabase(`map-${crypto.randomUUID()}`), { userId: () => 'u', now: () => clock.date })
  await sampleWeek(store, clock)
})

/** Mbyll stërvitjen e radhës me një set të ushtrimit të parë. */
async function train(weightKg: number, reps: number) {
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg, reps, rir: null })
  await finishWorkout(store, sessionId)
}

describe('programmeMap', () => {
  it('fazat me javët, datat e vërteta të shkuara dhe të parashikuara sipas ditëve të stërvitjes', async () => {
    const map = (await programmeMap(store, TODAY))!
    expect(map.phases.map((phase) => [phase.name, phase.state, phase.weeks.length])).toEqual([
      ['Java 0', 'done', 1],
      ['Faza 1', 'current', 4],
      ['Faza 2', 'ahead', 4],
      ['Faza 3', 'ahead', 4],
    ])
    expect([map.weekNumber, map.totalWeeks, map.completed, map.pastRuns]).toEqual([2, 12, false, []])
    const [technique, first] = map.phases
    expect([technique.from, technique.hasReview]).toEqual(['2026-10-25', true])
    const [one, two, three] = first.weeks
    expect(one).toMatchObject({ finished: true, current: false, from: '2026-11-01' })
    // Stërvitja e kapërcyer nuk ka datë; ajo e bërë ka datën e seancës.
    expect(one.days.map((day) => [day.status, day.date])).toEqual([['done', '2026-11-01'], ['skipped', null], ['skipped', null], ['skipped', null]])
    expect(two).toMatchObject({ current: true, from: '2026-11-08', to: '2026-11-12' })
    expect(two.days.map((day) => day.date)).toEqual(['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-12'])
    expect(three.from).toBe('2026-11-15')
    // 11 javë nga e diela 8 nëntor: e fundit bie të enjten e javës së 11-të.
    expect(map.endsOn).toBe('2027-01-21')
    expect(two.target.main).toEqual({ min: 9, max: 11 })
  })

  it('pa ditë stërvitjeje nuk shpik data', async () => {
    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, training_days: [] })
    const map = (await programmeMap(store, TODAY))!
    expect(map.phases[1].weeks[1].days.every((day) => day.date === null)).toBe(true)
    expect(map.phases[2]).toMatchObject({ from: null, to: null, hasReview: false })
  })
})

describe('phaseReview', () => {
  it('faza e tanishme: stërvitjet e bëra nga 16 dhe çfarë vjen pas saj', async () => {
    const block = (await programmeMap(store, TODAY))!.phases[1]
    await train(66, 11)
    const review = (await phaseReview(store, block.blockId))!
    expect(review).toMatchObject({ name: 'Faza 1', done: 2, planned: 16, weeks: 4, finished: false, first: '2026-11-01', last: '2026-11-08' })
    expect(review.stronger.map((lift) => lift.name)).toEqual(['Bench Press'])
    expect(review.next).toMatchObject({ name: 'Faza 2', weeks: 4 })
    expect(review.next!.target.main).not.toBeNull()
    expect(review.next!.before.main).toEqual({ min: 12, max: 15 })
  })

  it('një fazë e pabërë ose që nuk është në program nuk ka pasqyrë', async () => {
    const map = (await programmeMap(store, TODAY))!
    expect(await phaseReview(store, map.phases[2].blockId)).toBeNull()
    expect(await phaseReview(store, 'mungon')).toBeNull()
  })
})

describe('programmeResult', () => {
  it('në fund: e gjithë xhiroja, me matjet në nisje dhe në fund; pas rinisjes mbetet te xhiroja e parë', async () => {
    await store.put('body_measurements', { date: '2026-10-26', weight_kg: 80, arm_left_cm: 36, arm_right_cm: 37 })
    let week = 0
    while (!(await activeProgram(store))!.pointer.completed) {
      clock.date = new Date(2026, 10, 8 + 7 * week++, 18, 0)
      await train(60 + week, 10)
      for (let day = 0; day < 3; day++) await skipWorkout(store)
    }
    await store.put('body_measurements', { date: '2027-01-17', weight_kg: 82.4, arm_left_cm: 37, arm_right_cm: 38 })
    const map = (await programmeMap(store, clock.date))!
    expect(map).toMatchObject({ completed: true, endsOn: '2027-01-17' })
    const result = (await programmeResult(store))!
    expect(result).toMatchObject({ run: 1, completed: true, weeks: 12, done: 13, planned: 52 })
    expect(result.body).toEqual([
      { key: 'weight', from: 80, to: 82.4 },
      { key: 'arm', from: 36.5, to: 37.5 },
    ])
    await restartProgram(store, map.phases[1].blockId)
    expect(await programmeResult(store)).toBeNull()
    expect((await programmeMap(store, clock.date))!.pastRuns).toEqual([1])
    expect((await programmeResult(store, 1))!.done).toBe(13)
    // Xhiroja e dytë nis nga Faza 1: java e teknikës nuk numërohet te plani.
    await train(70, 10)
    expect(await programmeResult(store)).toMatchObject({ run: 2, completed: false, done: 1, planned: 48 })
  })
})
