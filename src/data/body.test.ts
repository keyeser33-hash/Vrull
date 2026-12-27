import { bodyScrubView, bodyView, layersView, shapeView, timeView } from './body'
import { saveMeasurement } from './progress'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { loadLibrary } from '@/program/library'
import { exerciseFromLibrary, finishWorkout, saveSet, startWorkout, trainingSnapshot } from './training'

const USER = '11111111-1111-4111-8111-111111111111'

describe('trupi pas një seance', () => {
  it('harta dhe rikuperimi ndryshojnë: gjoksi i lodhur me setet e javës; pulpat gati pa sete', async () => {
    let clock = Date.parse('2026-12-07T18:00:00')
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date((clock += 60_000)) })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    const before = await bodyView(store, new Date('2026-12-07T17:00:00'))
    expect(before.find((entry) => entry.group.id === 'gjoksi')).toMatchObject({ load: 0, level: 0, recovery: 'gati' })

    const sessionId = await startWorkout(store)
    const snapshot = (await trainingSnapshot(store))!
    const [bench] = snapshot.plan.slots
    for (let number = 1; number <= 3; number++) await saveSet(store, { sessionId, slot: bench, setNumber: number, weightKg: 60, reps: 12 })
    await finishWorkout(store, sessionId)

    const after = await bodyView(store, new Date('2026-12-08T12:00:00'))
    const chest = after.find((entry) => entry.group.id === 'gjoksi')!
    expect(chest).toMatchObject({ load: 3, level: 1, recovery: 'i_lodhur', latin: 'Pectoralis major et minor' })
    expect(chest.hours).toBeGreaterThan(16)
    // Bench Press: kryesor te gjoksi i mesëm, ndihmës te gjoksi i sipërm; pectoralis minor pa sete.
    expect(chest.parts).toEqual([
      { key: 'pectoralis_major_clavicular', load: 1.5 },
      { key: 'pectoralis_major_sternocostal', load: 3 },
      { key: 'pectoralis_minor', load: 0 },
    ])
    expect(after.find((entry) => entry.group.id === 'tricepsi')!.parts).toEqual([{ key: 'triceps_brachii', load: 1.5 }])
    expect(after.find((entry) => entry.group.id === 'pulpat')).toMatchObject({ load: 0, recovery: 'gati' })
    expect(chest.unsplit).toBe(0)
  })

  it('një ushtrim nga biblioteka di vetëm grupin: setet hyjnë te grupi, jo te pjesët', async () => {
    let clock = Date.parse('2026-12-07T18:00:00')
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date((clock += 60_000)) })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    const library = await loadLibrary()
    const arnold = await exerciseFromLibrary(store, library.find((exercise) => exercise.name === 'Arnold Dumbbell Press')!)
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    for (let number = 1; number <= 4; number++) await saveSet(store, { sessionId, slot: { ...bench, exerciseId: arnold }, setNumber: number, weightKg: 8, reps: 15 })
    await finishWorkout(store, sessionId)

    const shoulders = (await bodyView(store, new Date('2026-12-08T12:00:00'))).find((entry) => entry.group.id === 'shpatullat')!
    expect(shoulders).toMatchObject({ load: 4, unsplit: 4 })
    // Biblioteka thotë "shoulders": nuk dihet cila kokë e deltoidit, ndaj asnjë pjesë nuk merr 4 sete.
    expect(shoulders.parts.map((part) => part.load)).toEqual([0, 0, 0])
  })
})

describe('shtresat dhe trupi sipas matjeve', () => {
  async function started() {
    let clock = Date.parse('2026-10-25T17:00:00')
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date((clock += 60_000)) })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [0, 1, 2, 4], trainingTime: '17:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-10-25T08:00:00'))
    return store
  }

  it('Shtresat: ku punon muskuli i thellë te java e programit dhe setet e tij këtë javë', async () => {
    const store = await started()
    const before = await layersView(store, new Date('2026-10-25T16:00:00'))
    // Java 0 · Stërvitja 1 (gjoks, triceps, pulpa): pectoralis minor ndihmës te Cable Crossover.
    expect(before.find((entry) => entry.id === 'pectoralis_minor')).toMatchObject({ load: 0, roles: { primary: [], secondary: ['Cable Crossover'] } })
    expect(before.find((entry) => entry.id === 'soleus')!.roles.primary).toContain('Seated Calf Raise')
    expect(before.map((entry) => entry.id)).toHaveLength(9)

    const sessionId = await startWorkout(store)
    const snapshot = (await trainingSnapshot(store))!
    const crossover = snapshot.plan.slots.find((slot) => snapshot.exercises[slot.exerciseId]?.name === 'Cable Crossover')!
    for (let number = 1; number <= 3; number++) await saveSet(store, { sessionId, slot: crossover, setNumber: number, weightKg: 15, reps: 10 })
    const after = await layersView(store, new Date('2026-10-25T19:00:00'))
    expect(after.find((entry) => entry.id === 'pectoralis_minor')!.load).toBe(1.5)
  })

  it('karta e muskulit (V53): ushtrimet e javës së programit për grupin, kryesorët të parët, pa përsëritje', async () => {
    const store = await started()
    const groups = await bodyView(store, new Date('2026-10-25T16:00:00'))
    const chest = groups.find((entry) => entry.group.id === 'gjoksi')!
    // Java 0 · Stërvitja 1: Bench Press është kryesor te gjoksi, ndaj vjen i pari.
    expect(chest.program[0]).toBe('Bench Press')
    expect(chest.program).toContain('Cable Crossover')
    expect(new Set(chest.program).size).toBe(chest.program.length)
    // Si te Shtresat: i njëjti burim, e njëjta radhë (kryesor, pastaj vetëm ndihmës).
    const calves = groups.find((entry) => entry.group.id === 'pulpat')!
    expect(calves.program).toContain('Seated Calf Raise')
    // Çdo grup e ka listën, edhe kur është bosh.
    for (const entry of groups) expect(Array.isArray(entry.program), entry.group.id).toBe(true)
  })

  it('sipas matjeve: Java 0 nga nisja e programit; matja e re ndryshon trupin', async () => {
    const store = await started()
    expect(await shapeView(store)).toMatchObject({ comparison: null, start: null, scales: {} })
    await saveMeasurement(store, '2026-10-25', { weight_kg: 80, arm_right_cm: 34, chest_cm: 98, waist_cm: 84.5, thigh_right_cm: 56 })
    await startWorkout(store)
    await saveMeasurement(store, '2026-11-01', { arm_right_cm: 34.4, chest_cm: 98.6, waist_cm: 84, thigh_right_cm: 56.3 })
    const view = await shapeView(store)
    expect(view.start).toBe('2026-10-25')
    expect(view.startLabel).toBe('Java 0')
    expect(view.comparison!.changes.map((change) => [change.id, change.delta])).toEqual([
      ['arm', 0.4],
      ['chest', 0.6],
      ['waist', -0.5],
      ['thigh', 0.3],
    ])
    expect(view.scales.chest).toBeCloseTo(98.6 / 98, 6)

    // Matja e re: krahasimi dhe forma e modelit ndjekin vlerat e fundit.
    await saveMeasurement(store, '2026-11-08', { chest_cm: 99.4 })
    const next = await shapeView(store)
    expect(next.comparison!.to).toBe('2026-11-08')
    expect(next.comparison!.changes.find((change) => change.id === 'chest')!.delta).toBe(1.4)
    expect(next.scales.chest).toBeCloseTo(99.4 / 98, 6)
    expect(next.scales.arm).toBeCloseTo(34.4 / 34, 6)
  })
})

describe('matjet para programit aktiv (V262a)', () => {
  async function measured() {
    let clock = Date.parse('2026-12-07T17:00:00')
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date((clock += 60_000)) })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-11-01T08:00:00'))
    await saveMeasurement(store, '2026-11-09', { waist_cm: 92 })
    await saveMeasurement(store, '2026-11-23', { waist_cm: 92.5 })
    await saveMeasurement(store, '2026-12-05', { waist_cm: 93 })
    return store
  }

  it('pas stërvitjes së parë të programit ndalesat mbeten; matja para nisjes mban emrin e tij', async () => {
    const store = await measured()
    await startWorkout(store)
    const view = await timeView(store, new Date('2026-12-07T20:00:00'))
    expect(view.timeline!.stops.filter((stop) => stop.kind === 'measured').map((stop) => stop.date)).toEqual(['2026-11-09', '2026-11-23', '2026-12-05'])
    expect(view.start).toBe('2026-12-05')
    expect(view.startLabel).toBe('Java 0')
    const shape = await shapeView(store)
    expect(shape.comparison).toMatchObject({ from: '2026-11-09', to: '2026-12-05' })
    expect(shape.start).toBe('2026-12-05')
  })

  it('pa stërvitje të parë asnjë ndalesë nuk ka emrin e programit', async () => {
    const store = await measured()
    expect((await timeView(store, new Date('2026-12-07T20:00:00'))).start).toBeNull()
  })
})

describe('rrëshqitësi i kohës (V230)', () => {
  async function trained() {
    let clock = Date.parse('2026-12-07T18:00:00')
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date((clock += 60_000)) })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    for (let number = 1; number <= 3; number++) await saveSet(store, { sessionId, slot: bench, setNumber: number, weightKg: 60, reps: 12 })
    await finishWorkout(store, sessionId)
    return store
  }

  it('gati për nesër: nga tani te ora e stërvitjes së radhës, me gjoksin që gatitet rrugës', async () => {
    const store = await trained()
    // E hënë mbrëma, pas stërvitjes: e radhës është e martën në 18:00.
    const view = await bodyScrubView(store, new Date('2026-12-07T20:00:00'))
    const stops = view.ready.stops
    expect(stops[0].groups).toEqual(view.groups)
    expect(stops.at(-1)!.at).toEqual(new Date('2026-12-08T18:00:00'))
    const chest = (index: number) => stops.at(index)!.groups.find((entry) => entry.group.id === 'gjoksi')!
    expect(chest(0).recovery).toBe('i_lodhur')
    // "para …" numërohet nga tani te çdo ndalesë, jo nga çasti i saj.
    expect(chest(-1).hours).toBe(chest(0).hours)
    expect(view.ready.workout.length).toBeGreaterThan(0)
  })

  it('pa program: 72 orë dhe asnjë stërvitje', async () => {
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER })
    const view = await bodyScrubView(store, new Date('2026-12-07T20:00:00'))
    expect(view.ready.workout).toEqual([])
    expect(view.ready.stops).toHaveLength(13)
  })

  it('java që mbushet: e hëna deri sot, me setet deri atë ditë; e fundit është si tani', async () => {
    const store = await trained()
    const view = await bodyScrubView(store, new Date('2026-12-09T12:00:00'))
    expect(view.week.map((day) => day.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
    expect(view.week.at(-1)!.groups).toEqual(view.groups)
    const load = (date: number) => view.week[date].groups.find((entry) => entry.group.id === 'gjoksi')!.load
    expect([load(0), load(1), load(2)]).toEqual([3, 3, 3])
    const before = await bodyScrubView(store, new Date('2026-12-07T20:00:00'))
    expect(before.week).toHaveLength(1)
  })

  it('makina e kohës: një ndalesë për çdo matje, nga Java 0; pa dy matje, asnjë vijë', async () => {
    const store = await trained()
    expect((await timeView(store, new Date('2026-12-09T12:00:00'))).timeline).toBeNull()
    await saveMeasurement(store, '2026-12-07', { arm_right_cm: 34, chest_cm: 98 })
    await saveMeasurement(store, '2026-12-14', { arm_right_cm: 34.4, chest_cm: 98.6 })
    const view = await timeView(store, new Date('2026-12-14T12:00:00'))
    expect(view.timeline!.stops.map((stop) => [stop.date, stop.kind])).toEqual([
      ['2026-12-07', 'measured'],
      ['2026-12-14', 'measured'],
    ])
    expect(view.start).toBe('2026-12-07')
  })
})

describe('emri i programit te ndalesat (V262a)', () => {
  const fresh = async () => {
    const store = createLocalStore(createDatabase(`body-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date('2026-11-09T08:00:00') })
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-11-09T08:00:00'))
    await startWorkout(store)
    return store
  }

  it('një matje vetëm me yndyrë nuk ia heq emrin shiritit të ditës para nisjes', async () => {
    const store = await fresh()
    await saveMeasurement(store, '2026-11-08', { chest_cm: 98 })
    await saveMeasurement(store, '2026-11-09', { weight_kg: 80, body_fat_pct: 15 })
    await saveMeasurement(store, '2026-11-20', { chest_cm: 99 })
    expect((await timeView(store, new Date('2026-11-21T12:00:00'))).start).toBe('2026-11-08')
  })

  it('një matje shumë para nisjes nuk merr emrin e programit', async () => {
    const store = await fresh()
    await saveMeasurement(store, '2026-08-09', { chest_cm: 96 })
    await saveMeasurement(store, '2026-11-30', { chest_cm: 99 })
    expect((await timeView(store, new Date('2026-12-01T12:00:00'))).start).toBeNull()
    expect((await shapeView(store)).start).toBeNull()
  })
})
