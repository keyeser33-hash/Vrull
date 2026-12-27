import { currentI18n } from '@/i18n'
import { createSessionNotifier, type NotificationState, type SessionNotificationPort } from '@/lib/session-notification'
import { type CheckInAnswers, saveDailyState } from './daily-state'
import { sessionCoachNote } from './coach-note'
import { createDatabase } from './db'
import { liftOutlook } from './exercise-goals'
import { chooseLightWeek, lastLightDate, lightWeekSessions, readLightWeeks, removeLightWeek } from './light-week'
import { dismissLightWeek, lightWeekOffer, lightWeekView } from './light-week-offer'
import { startPause } from './pause'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { createLocalStore, type LocalStore } from './store'
import { todayView } from './today'
import { finishWorkout, saveSet, sessionSummary, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { acceptWeekWeights, weekWeightsView, workoutWeights } from './week-weights'

// Java e lehtë në bazë (V234): Shortcut to Size me katër ditë, të hënën, të martën, të enjten dhe të premten. Java 0 nis
// të hënën 2 nëntor 2026; java 2 e Fazës 1 (9–11 përsëritje) të hënën 16 nëntor.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '18:00') => new Date(`${date}T${time}:00`)

let clock: Date
let store: LocalStore

beforeEach(async () => {
  clock = at('2026-11-01', '09:00')
  store = createLocalStore(createDatabase(`light-week-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

/** Stërvitja e radhës, me nga një set të plotë për dy ushtrimet e para, ose me aq përsëritje sa thuhen. */
async function train(date: string, kg = 50, reps?: number) {
  clock = at(date)
  const sessionId = await startWorkout(store)
  const { plan } = (await trainingSnapshot(store))!
  for (const slot of plan.slots.slice(0, 2)) {
    const min = slot.target.kind === 'reps' ? slot.target.min : 10
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: kg, reps: reps ?? min })
  }
  clock = new Date(clock.getTime() + 45 * 60_000)
  await finishWorkout(store, sessionId)
  return sessionId
}

/** Java 0 dhe java 1 e Fazës 1; treguesi te java 2, e diela 15 nëntor. */
async function beforeWeekTwo() {
  for (const date of ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13']) await train(date)
  clock = at('2026-11-15', '10:00')
}

const placeNow = async () => {
  const { programId, pointer } = (await trainingSnapshot(store))!
  return { programId, run: pointer.run, blockId: pointer.blockId, week: pointer.week }
}
const plan = async () => {
  const { plan } = (await trainingSnapshot(store))!
  return { plan, weights: await workoutWeights(store, plan) }
}
const kgBySlot = async (week?: { blockId: string; week: number }) => Object.fromEntries((await weekWeightsView(store, week))!.rows.map((row) => [row.slotId, row.weightKg]))

describe('java e zgjedhur', () => {
  it('setet, RIR-i dhe pesha ndryshojnë njëlloj te seanca, Sot, Programi, "Peshat e javës" dhe njoftimi', async () => {
    await beforeWeekTwo()
    const full = await plan()
    const [slot] = full.plan.slots
    const kg = full.weights.get(slot.slotId)!.weightKg!
    expect(slot).toMatchObject({ sets: 4, target: { min: 9, max: 11 } })
    await chooseLightWeek(store, await placeNow())

    const light = await plan()
    expect(light.plan).toMatchObject({ light: true })
    expect(light.plan.slots[0]).toMatchObject({ sets: 3, technique: { type: 'none' }, target: { min: 9, max: 11, rir: { min: 3, max: 3 } } })
    expect(light.plan.slots.every((entry) => entry.sets >= 2)).toBe(true)
    const row = light.weights.get(slot.slotId)!
    expect(row.weightKg).toBe(Math.floor((kg * 0.9) / 2.5) * 2.5)
    expect(row).toMatchObject({ weekKg: kg, sets: 3, target: light.plan.slots[0].target })

    clock = at('2026-11-16', '10:00')
    expect((await todayView(store)).workout?.first).toMatchObject({ weightKg: row.weightKg, weekKg: kg, target: light.plan.slots[0].target })
    expect((await activeProgramHome(store, clock))?.next?.first).toMatchObject({ weightKg: row.weightKg, sets: 3 })
    expect((await weekWeightsView(store))!.rows.find((entry) => entry.slotId === slot.slotId)).toMatchObject({ weightKg: row.weightKg, light: { fullKg: kg } })

    await startWorkout(store)
    let shown: NotificationState | null = null
    const port: SessionNotificationPort = { show: async (state) => void (shown = state), hide: async () => {}, pending: async () => [], ack: async () => {}, onAction: () => () => {} }
    await createSessionNotifier({ store, port, rest: () => ({ adopt() {}, skip() {} }), i18n: currentI18n }).sync()
    expect((shown as NotificationState | null)?.steps[0]?.weightKg).toBe(row.weightKg)
  })

  it('peshat e pranuara para saj mbeten të plota: "Prano peshat" nuk e bën 90% peshën e javës', async () => {
    await beforeWeekTwo()
    const week = await placeNow()
    const full = await kgBySlot(week)
    await acceptWeekWeights(store, week)
    await chooseLightWeek(store, week)
    await acceptWeekWeights(store, week)
    await removeLightWeek(store, week)
    expect(await kgBySlot(week)).toEqual(full)
  })

  it('mes jave merren vetëm stërvitjet e pabëra', async () => {
    await beforeWeekTwo()
    await train('2026-11-16')
    await skipWorkout(store)
    clock = at('2026-11-18', '10:00')
    await chooseLightWeek(store, await placeNow())
    const days = (await store.all('program_days')).sort((a, b) => Number(a.position) - Number(b.position)).map((day) => day.id)
    expect((await readLightWeeks(store, (await placeNow()).programId))[0].days.sort()).toEqual([days[2], days[3]].sort())
    expect([...(await lightWeekSessions(store))]).toEqual([])
  })

  it('pas saj peshat vazhdojnë nga ato para javës së lehtë, dhe setet janë sërish të plota', async () => {
    await beforeWeekTwo()
    const week = await placeNow()
    const next = { blockId: week.blockId, week: week.week + 1 }
    const before = await kgBySlot(next)
    await chooseLightWeek(store, week)
    for (const date of ['2026-11-16', '2026-11-17', '2026-11-19', '2026-11-20']) await train(date, 35)
    clock = at('2026-11-22', '10:00')
    expect(await placeNow()).toMatchObject(next)
    expect(await kgBySlot(next)).toEqual(before)
    const after = await plan()
    expect(after.plan.light).toBeUndefined()
    expect(after.plan.slots[0]).toMatchObject({ sets: 4, target: { min: 6, max: 8 } })
    expect(after.plan.slots[0].target).not.toHaveProperty('rir')
  })

  it('setet e saj nuk quhen rënie: as te shënimi i trajnerit, as te volumi i mbylljes, as te Forca', async () => {
    await beforeWeekTwo()
    const place = await placeNow()
    const [slot] = (await plan()).plan.slots
    await train('2026-11-16', 50)
    // Java 2 e Fazës 2 dhe e Fazës 3 kanë të njëjtin interval si java 2 e Fazës 1.
    const skipTo = async (date: string) => {
      do await skipWorkout(store)
      while ((await trainingSnapshot(store))!.plan.dayNumber !== 1 || (await placeNow()).week !== place.week)
      clock = at(date)
    }
    await skipTo('2026-12-14')
    await chooseLightWeek(store, await placeNow())
    const rate = (await liftOutlook(store, slot.exerciseId)).rate
    const light = await train('2026-12-14', 30)
    expect((await sessionCoachNote(store, light))?.progress ?? null).toBeNull()
    expect((await sessionSummary(store, light))?.load).toMatchObject({ previousKg: null, deltaKg: null })
    expect((await liftOutlook(store, slot.exerciseId)).rate).toEqual(rate)
    // Seanca e plotë pas saj krahasohet me të plotën para, jo me të lehtën.
    await skipTo('2027-01-11')
    const after = await train('2027-01-11', 50)
    expect((await sessionCoachNote(store, after))?.progress).toMatchObject({ kind: 'held' })
    expect((await sessionSummary(store, after))?.load).toMatchObject({ deltaKg: 0 })
  })

  it('"Mirë se u ktheve" nuk e ul peshën përsëri', async () => {
    await beforeWeekTwo()
    await chooseLightWeek(store, await placeNow())
    const { plan: today, weights } = await plan()
    clock = at('2026-11-23', '10:00')
    expect((await todayView(store)).welcomeBack?.lighter).toBe(true)
    expect((await workoutWeights(store, today)).get(today.slots[0].slotId)?.weightKg).toBe(weights.get(today.slots[0].slotId)?.weightKg)
  })
})

describe('"Hiqe"', () => {
  it('pa asnjë stërvitje të bërë nuk lë gjurmë', async () => {
    await beforeWeekTwo()
    const full = await plan()
    await chooseLightWeek(store, await placeNow())
    const undo = await removeLightWeek(store, await placeNow())
    expect(await plan()).toEqual(full)
    await undo()
    expect((await plan()).plan.light).toBe(true)
    await removeLightWeek(store, await placeNow())
    expect(Object.keys((await store.all('user_settings'))[0].reminders as object).filter((key) => key.startsWith('light_weeks:'))).toEqual([])
    expect(await lastLightDate(store)).toBeNull()
  })

  it('kthen stërvitjet e pabëra; e bëra mbetet e lehtë dhe jashtë krahasimeve', async () => {
    await beforeWeekTwo()
    await chooseLightWeek(store, await placeNow())
    const done = await train('2026-11-16', 35)
    await removeLightWeek(store, await placeNow())
    expect((await plan()).plan).toMatchObject({ dayNumber: 2 })
    expect((await plan()).plan.light).toBeUndefined()
    expect([...(await lightWeekSessions(store))]).toEqual([done])
  })
})

describe('kur mund të zgjidhet', () => {
  it('jo te Java 0 dhe te java e parë e fazës; java e tanishme dhe ajo pas saj, përndryshe', async () => {
    clock = at('2026-11-02', '10:00')
    expect(await lightWeekView(store)).toEqual({ chosen: [], choices: [], againOn: null })
    for (const date of ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06']) await train(date)
    clock = at('2026-11-08', '10:00')
    // Java 1 e fazës nuk zgjidhet, java 2 po.
    expect((await lightWeekView(store))?.choices).toEqual([expect.objectContaining({ week: 2, current: false, workouts: 4 })])
    for (const date of ['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13', '2026-11-16']) await train(date)
    clock = at('2026-11-16', '21:00')
    expect((await lightWeekView(store))?.choices).toEqual([expect.objectContaining({ week: 2, current: true, workouts: 3 }), expect.objectContaining({ week: 3, current: false, workouts: 4 })])
  })

  it('brenda katër javëve nga e fundit jo, dhe thuhet nga cila ditë', async () => {
    await beforeWeekTwo()
    await chooseLightWeek(store, await placeNow())
    expect(await lightWeekView(store)).toMatchObject({ chosen: [{ week: 2, workouts: 4 }], choices: [], againOn: null })
    for (const date of ['2026-11-16', '2026-11-17', '2026-11-19', '2026-11-20']) await train(date)
    clock = at('2026-11-22', '10:00')
    expect(await lightWeekView(store)).toMatchObject({ chosen: [], choices: [], againOn: '2026-12-18' })
  })
})

describe('propozimi', () => {
  const TIRED: CheckInAnswers = { mood: 2, energy: 1, sleepMinutes: 300, sleepQuality: 1, soreness: 3, soreGroups: [] }
  const tired = async (...dates: string[]) => {
    for (const date of dates) await saveDailyState(store, date, TIRED)
  }

  it('gatishmëri e ulët 4 nga 7 ditët e fundit; "Jo tani" vlen për atë javë', async () => {
    await beforeWeekTwo()
    // 8 nëntori është jashtë shtatë ditëve deri më 15.
    await tired('2026-11-08', '2026-11-10', '2026-11-12', '2026-11-14')
    expect(await lightWeekOffer(store)).toBeNull()
    await tired('2026-11-15')
    const offer = await lightWeekOffer(store)
    expect(offer).toMatchObject({ week: { week: 2, current: true }, reason: { kind: 'readiness', days: 4 } })
    await dismissLightWeek(store, offer!.week)
    expect(await lightWeekOffer(store)).toBeNull()
  })

  it('jo gjatë pauzës dhe jo kur një javë e lehtë është zgjedhur', async () => {
    await beforeWeekTwo()
    await tired('2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15')
    await startPause(store, { reason: 'travel', returnsOn: null })
    expect(await lightWeekOffer(store)).toBeNull()
  })

  it('me një stërvitje të mbetur propozohet java pas saj', async () => {
    await beforeWeekTwo()
    for (const date of ['2026-11-16', '2026-11-17', '2026-11-19']) await train(date)
    await tired('2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19')
    expect((await lightWeekOffer(store))?.week).toMatchObject({ week: 3, current: false })
  })

  it('dy ushtrime kryesore të ngecura', async () => {
    // Shkalla e përsëritjeve e Fazës 1 dhe e njëjta peshë te Faza 2: të gjitha ushtrimet qëndrojnë në vend.
    const LADDER = [50, 60, 70, 77.5, 85, 60, 70, 77.5]
    const monday = new Date('2026-11-02T12:00:00')
    for (const [week, kg] of LADDER.entries()) {
      for (const day of [0, 1, 3, 4]) await train(new Date(monday.getTime() + (week * 7 + day) * 86_400_000).toISOString().slice(0, 10), kg)
    }
    clock = new Date(clock.getTime() + 86_400_000)
    const offer = await lightWeekOffer(store)
    expect(offer).toMatchObject({ reason: { kind: 'stall' }, week: { week: 4 } })
    expect((offer!.reason as { exercises: string[] }).exercises.length).toBeGreaterThanOrEqual(2)
    await chooseLightWeek(store, offer!.week)
    expect(await lightWeekOffer(store)).toBeNull()
  }, 60_000)
})
