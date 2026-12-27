import { currentI18n } from '@/i18n'
import { pauseKey } from '@/program/pause'
import { planReminders } from '@/reminders/plan'
import { createFakeRemote } from '@/test/fake-remote'
import { addCardio } from './cardio'
import { createDatabase } from './db'
import { postponeWorkout } from './day-choice'
import { readMissedInput } from './missed-day'
import { nutritionDay, planDay, setDayType } from './nutrition'
import { dismissPauseNotice, endPause, pauseNotice, pauseView, readPauses, startPause } from './pause'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { programmeMap } from './programme-map'
import { reminderInput } from './reminders'
import { deleteSession, historyOverview } from './history'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { todayView } from './today'
import { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } from './training'
import { trainingWeeks, weekGoalsView } from './weekly-goals'

// Pauza në bazë (V233). Stërvitjet të hënën, të martën, të enjten dhe të premten, në 18:00; programi nisi të dielën
// 6 dhjetor 2026. E diela 27 dhjetor është dita e shembullit; kthimi të martën 5 janar 2027.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '12:00') => new Date(`${date}T${time}:00`)

let clock: Date
let store: LocalStore

beforeEach(async () => {
  clock = at('2026-12-06', '09:00')
  store = createLocalStore(createDatabase(`pause-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

async function train(date: string, time = '18:00', finish = true) {
  clock = at(date, time)
  const sessionId = await startWorkout(store)
  const [first] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
  if (finish) {
    clock = new Date(clock.getTime() + 45 * 60_000)
    await finishWorkout(store, sessionId)
  }
  return sessionId
}

const travel = async (date: string, returnsOn: string | null, time = '12:00') => {
  clock = at(date, time)
  await startPause(store, { reason: 'travel', returnsOn })
}

const reminders = async () => ((await store.all('user_settings'))[0].reminders ?? {}) as Record<string, unknown>

describe('fillimi dhe fundi', () => {
  it('ruhet si një çelës me ditën e parë, ditën e fundit dhe arsyen', async () => {
    await travel('2026-12-27', '2027-01-05')
    expect((await reminders())[pauseKey('2026-12-27')]).toEqual({ to: '2027-01-04', reason: 'travel', at: clock.toISOString() })
    expect(await pauseView(store)).toMatchObject({ reason: 'travel', from: '2026-12-27', returnsOn: '2027-01-05', planned: false })
  })

  it('pas një stërvitjeje sot, pauza nis nesër', async () => {
    await train('2026-12-28', '10:00')
    await travel('2026-12-28', '2027-01-05')
    expect(await pauseView(store)).toMatchObject({ from: '2026-12-29', planned: true })
    expect((await todayView(store)).mode).toBe('done')
  })

  it('data e kthimit ndryshohet te e njëjta pauzë', async () => {
    await travel('2026-12-27', null)
    clock = at('2026-12-30')
    await startPause(store, { reason: 'illness', returnsOn: '2027-01-08' })
    expect(await readPauses(store)).toEqual([expect.objectContaining({ from: '2026-12-27', to: '2027-01-07', reason: 'illness' })])
  })

  it('"Kthehu tani" e mbyll dje; "Zhbëj" e kthen', async () => {
    await travel('2026-12-27', '2027-01-05')
    clock = at('2026-12-31')
    const undo = await endPause(store)
    expect(await pauseView(store)).toBeNull()
    expect(await readPauses(store)).toEqual([expect.objectContaining({ to: '2026-12-30' })])
    await undo()
    expect(await pauseView(store)).toMatchObject({ returnsOn: '2027-01-05' })
  })

  it('e hequr ditën e parë, ose para se të nisë, nuk lë gjurmë', async () => {
    await travel('2026-12-27', null)
    await endPause(store)
    expect(Object.keys(await reminders()).filter((key) => key.startsWith('pauses:'))).toEqual([])
    await train('2026-12-28', '10:00')
    await travel('2026-12-28', null)
    await endPause(store)
    expect(await readPauses(store)).toEqual([])
  })
})

describe('gjatë pauzës', () => {
  it('Sot: karta e pauzës, pa pyetjen e ditës së humbur dhe pa "Mirë se u ktheve" para kthimit', async () => {
    await train('2026-12-07')
    // E marta 8 humbi; e mërkura do të pyeste, por nis pauza.
    clock = at('2026-12-09')
    expect((await todayView(store)).missed).not.toBeNull()
    await travel('2026-12-09', '2026-12-22')
    let view = await todayView(store)
    expect(view).toMatchObject({ mode: 'rest', missed: null, welcomeBack: null, nextDate: '2026-12-22', paused: { returnsOn: '2026-12-22' } })
    clock = at('2026-12-18')
    view = await todayView(store)
    expect(view.welcomeBack).toBeNull()
    expect(view.week.map((day) => day.state)).toEqual(Array(7).fill('rest'))
    // Kthimi pas 15 ditësh: programi aty ku mbeti dhe seanca më e lehtë e V43.
    clock = at('2026-12-22')
    view = await todayView(store)
    expect(view).toMatchObject({ mode: 'train', paused: null, welcomeBack: { days: 15, lighter: true } })
    expect(view.snapshot!.plan.dayNumber).toBe(2)
    expect(view.missed).toBeNull()
  })

  it('pa datë kthimi: asnjë datë e ardhshme te Sot, Programi, harta dhe qëllimet', async () => {
    await travel('2026-12-27', null)
    expect(await todayView(store)).toMatchObject({ nextDate: null, nextTime: null, paused: { returnsOn: null } })
    const home = (await activeProgramHome(store, clock))!
    expect(home.days.every((day) => day.date === null)).toBe(true)
    expect(home.next!.missedOn).toBeNull()
    expect(home.paused).toMatchObject({ returnsOn: null })
    const map = (await programmeMap(store, clock))!
    expect(JSON.stringify(map)).not.toContain('2027-')
    expect((await weekGoalsView(store)).spare?.endsOn ?? null).toBeNull()
  })

  it('Ushqimi: ditë pushimi edhe të hënën; Plani im tregon ende ditën e stërvitjes', async () => {
    await travel('2026-12-27', '2027-01-11')
    clock = at('2026-12-28')
    expect((await nutritionDay(store, '2026-12-28', clock)).dayType).toBe('rest')
    expect((await planDay(store, 'training', clock)).dayType).toBe('training')
    expect((await planDay(store, 'rest', clock)).dayType).toBe('rest')
  })

  it('shtyrja e djeshme nuk lë një ditë stërvitjeje brenda pauzës; zgjedhja me dorë pas saj vlen te Ushqimi', async () => {
    clock = at('2026-12-28')
    await postponeWorkout(store)
    await travel('2026-12-28', '2027-01-05')
    clock = at('2026-12-29')
    expect((await nutritionDay(store, '2026-12-29', clock)).dayType).toBe('rest')
    expect((await todayView(store)).mode).toBe('rest')
    await setDayType(store, '2026-12-29', 'training')
    expect((await nutritionDay(store, '2026-12-29', clock)).dayType).toBe('training')
    expect((await todayView(store)).paused).not.toBeNull()
  })

  it('rikujtuesit e stërvitjes heshtin deri në kthim; vaktet dhe uji vazhdojnë', async () => {
    await train('2026-12-22')
    await travel('2026-12-27', '2026-12-31')
    const planned = planReminders(await reminderInput(store, clock), currentI18n())
    const days = (kind: string) => planned.filter((item) => item.kind === kind).map((item) => item.at.getDate())
    expect(days('training').every((day) => ![27, 28, 29, 30].includes(day))).toBe(true)
    expect(days('training')).toContain(31)
    expect(days('missed').every((day) => ![28, 29, 30].includes(day))).toBe(true)
    expect(planned.some((item) => item.kind === 'meal' && item.at.getDate() === 28)).toBe(true)
  })

  it('pa datë kthimi nuk ka asnjë njoftim stërvitjeje dhe asnjë "programi të pret"', async () => {
    await train('2026-12-22')
    await travel('2026-12-27', null)
    const kinds = new Set<string>(planReminders(await reminderInput(store, clock), currentI18n()).map((item) => item.kind))
    for (const kind of ['training', 'missed', 'comeback']) expect(kinds.has(kind)).toBe(false)
  })
})

describe('stërvitja gjatë pauzës (V233e)', () => {
  it('seti i parë e mbyll pauzën dje, dhe Sot e thotë një herë', async () => {
    await travel('2026-12-27', '2027-01-05')
    expect(await pauseNotice(store)).toBeNull()
    await train('2026-12-30')
    expect(await readPauses(store)).toEqual([expect.objectContaining({ to: '2026-12-29', endedBy: '2026-12-30' })])
    expect(await pauseView(store)).toBeNull()
    expect(await pauseNotice(store)).toMatchObject({ trainedOn: '2026-12-30' })
    clock = at('2026-12-31')
    expect((await todayView(store)).mode).toBe('train')
    await dismissPauseNotice(store)
    expect(await pauseNotice(store)).toBeNull()
  })

  it('seanca e hapur para pauzës, me setet pas saj, e mbyll', async () => {
    clock = at('2026-12-28', '17:00')
    const sessionId = await startWorkout(store)
    await travel('2026-12-28', '2027-01-10', '17:05')
    const [first] = (await trainingSnapshot(store))!.plan.slots
    clock = at('2026-12-28', '17:20')
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    expect(await pauseView(store)).toBeNull()
    clock = at('2026-12-28', '18:20')
    await finishWorkout(store, sessionId)
    expect(await pauseNotice(store)).toEqual({ from: '2026-12-28', trainedOn: '2026-12-28' })
    // E marta është ditë stërvitjeje.
    clock = at('2026-12-29')
    expect(await pauseView(store)).toBeNull()
    expect((await nutritionDay(store, '2026-12-29', clock)).dayType).toBe('training')
  })

  it('setet e bëra para pauzës, të sjella nga telefoni tjetër, nuk e mbyllin edhe kur seanca mbyllet më vonë', async () => {
    // Ky telefon e nisi pauzën pa i ditur setet: ato erdhën pas saj.
    await travel('2026-12-28', '2027-01-10', '17:05')
    clock = at('2026-12-28', '10:00')
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    clock = at('2026-12-28', '20:00')
    await finishWorkout(store, sessionId)
    expect(await pauseView(store)).toMatchObject({ returnsOn: '2027-01-10' })
    expect(await pauseNotice(store)).toBeNull()
  })

  it('seanca pa asnjë set, kapërcimi dhe kardio nuk e mbyllin', async () => {
    await travel('2026-12-28', '2027-01-05')
    await startWorkout(store)
    await addCardio(store, '2026-12-28', { kind: 'walk', minutes: 30, distanceKm: null, intensity: 'moderate' })
    expect(await pauseView(store)).not.toBeNull()
    await skipWorkout(store)
    expect(await pauseView(store)).not.toBeNull()
  })

  it('stërvitja e fshirë e kthen pauzën', async () => {
    await travel('2026-12-27', '2027-01-05')
    const id = await train('2026-12-30')
    await deleteSession(store, id)
    expect(await pauseView(store)).toMatchObject({ returnsOn: '2027-01-05' })
  })
})

describe('pas fundit të programit', () => {
  it('pauza pa datë tregohet ende te Sot dhe te Programi, dhe "Kthehu tani" e mbyll', async () => {
    await travel('2026-12-27', null)
    while (!(await trainingSnapshot(store))!.completed) await skipWorkout(store)
    clock = at('2026-12-28')
    expect((await nutritionDay(store, '2026-12-28', clock)).dayType).toBe('rest')
    expect(await todayView(store)).toMatchObject({ mode: 'completed', paused: { from: '2026-12-27', returnsOn: null } })
    expect((await activeProgramHome(store, clock))!.paused).toMatchObject({ from: '2026-12-27' })
    await endPause(store)
    expect((await todayView(store)).paused).toBeNull()
    // Pa program për të ndjekur dita mbetet pushim edhe pa pauzë (V253d).
    expect((await nutritionDay(store, '2026-12-28', clock)).dayType).toBe('rest')
  })

  it('edhe pa asnjë program aktiv', async () => {
    await travel('2026-12-27', null)
    await store.put('user_settings', { id: (await store.all('user_settings'))[0].id, active_program_id: null })
    expect(await todayView(store)).toMatchObject({ mode: 'none', paused: { from: '2026-12-27' } })
  })
})

describe('vargu dhe Historiku', () => {
  it('java me pauzë nuk e këput vargun; pauza del te Historiku me ditët e saj deri sot', async () => {
    for (const date of ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18']) await train(date)
    await travel('2026-12-21', null)
    clock = at('2027-01-06')
    // Java e hapur nuk ka ditë stërvitjeje jashtë pauzës, kështu që as qëllim për të humbur.
    expect(await weekGoalsView(store)).toMatchObject({ streak: 2, training: { target: 0, met: null } })
    expect((await trainingWeeks(store)).map((week) => week.met)).toEqual([null, true, true, null, null, null])
    const history = await historyOverview(store)
    expect(history.pauses).toEqual([{ from: '2026-12-21', to: '2027-01-06', open: true, reason: 'travel', days: 17 }])
    expect((await readMissedInput(store)).pauses).toHaveLength(1)
  })
})

describe('dy telefona pa internet', () => {
  it('pauza të nisura në ditë të ndryshme mbeten të dyja, dhe "Kthehu tani" i mbyll bashkë', async () => {
    const remote = createFakeRemote()
    const phone = () => {
      const db = createDatabase(`pause-two-${crypto.randomUUID()}`)
      const own = createLocalStore(db, { userId: () => USER, now: () => clock })
      return { store: own, sync: createSync({ db, remote, userId: () => USER, now: () => clock }) }
    }
    const [a, b] = [phone(), phone()]
    clock = at('2026-12-26')
    await completeOnboarding(a.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
    // Serveri i vërtetë e mbush `reminders` vetë (parazgjedhja e kolonës); i rremi jo.
    await a.store.put('user_settings', { id: (await a.store.all('user_settings'))[0].id, reminders: { meals: true } })
    await a.sync.run()
    await b.sync.run()
    clock = at('2026-12-27')
    await startPause(a.store, { reason: 'travel', returnsOn: '2027-01-05' })
    clock = at('2026-12-28')
    await startPause(b.store, { reason: 'illness', returnsOn: '2027-01-08' })
    for (const device of [a, b, a]) await device.sync.run()
    for (const device of [a, b]) {
      expect((await readPauses(device.store)).map((pause) => pause.from)).toEqual(['2026-12-27', '2026-12-28'])
      expect(await pauseView(device.store)).toMatchObject({ returnsOn: '2027-01-08', reason: 'illness' })
    }
    clock = at('2026-12-30')
    await endPause(a.store)
    await a.sync.run()
    await b.sync.run()
    expect(await pauseView(b.store)).toBeNull()
  })
})
