import { currentI18n } from '@/i18n'
import { localDate } from '@/lib/calendar'
import { planReminders } from '@/reminders/plan'
import { createDatabase } from './db'
import { postponeWorkout, undoPostpone } from './day-choice'
import { completeOnboarding } from './profile'
import { activeProgramHome, weekReview } from './programme'
import { programmeMap } from './programme-map'
import { reminderInput } from './reminders'
import { createLocalStore, type LocalStore } from './store'
import { todayView } from './today'
import {
  finishWorkout,
  programView,
  restartProgram,
  restoreSkipped,
  saveSet,
  skipWorkout,
  startWorkout,
  trainingSnapshot,
  workoutRecord,
} from './training'
import { weekWeightsView } from './week-weights'
import { weekGoalsView } from './weekly-goals'
import { workoutKey } from './lighter-day'

// Rishikimi i Valës 24 (R4): kapërcimi, kthimi, datat dhe rinisja. Shortcut to Size, stërvitje e hënë, e martë,
// e enjte dhe e premte; nëntor 2026: e hënë 2, 9, 16, e enjte 12, e premte 13.

const at = (day: number, hours = 10, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(2, 9)
let store: LocalStore

beforeEach(async () => {
  clock = at(2, 9)
  store = createLocalStore(createDatabase(`skip-restore-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

const advance = (minutes = 1) => (clock = new Date(clock.getTime() + minutes * 60_000))

async function addSet(sessionId: string) {
  const [first] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
}

async function train() {
  advance()
  const sessionId = await startWorkout(store)
  await addSet(sessionId)
  advance()
  await finishWorkout(store, sessionId)
  return sessionId
}

const pointer = async () => (await programView(store))!.pointer
const place = async () => workoutKey(await pointer())

/** Stërvitjet e javës së parë (Java 0) dhe e para e Fazës 1, sipas radhës. */
async function firstPlaces() {
  const view = (await programView(store))!
  return view.overview.weeks.slice(0, 2).flatMap((week) => week.days.map((day) => ({ blockId: week.blockId, week: week.week, dayId: day.dayId })))
}

const statuses = async (count: number) => (await programView(store))!.overview.weeks.flatMap((week) => week.days.map((day) => day.status)).slice(0, count)

async function restore(index: number) {
  const places = await firstPlaces()
  const record = await workoutRecord(store, places[index])
  if (!record) return null
  advance()
  return restoreSkipped(store, record.sessionId!)
}

describe('rinisja (gjetja 0)', () => {
  async function completeAll() {
    for (let workout = 0; workout < 13 * 4; workout++) await skipWorkout(store)
    return (await trainingSnapshot(store))!.blocks[1].id
  }

  it('dy thirrje njëherësh hapin një xhiro të re, jo dy', async () => {
    const block = await completeAll()
    await Promise.all([restartProgram(store, block), restartProgram(store, block)])
    expect((await pointer()).run).toBe(2)
  })

  it('një prekje e dytë pak sekonda pas së parës nuk bën gjë; një rinisje pas një stërvitjeje po', async () => {
    const block = await completeAll()
    await restartProgram(store, block)
    clock = new Date(clock.getTime() + 100)
    await restartProgram(store, block)
    expect((await pointer()).run).toBe(2)
    await train()
    await restartProgram(store, block)
    expect((await pointer()).run).toBe(3)
  })
})

describe('shtyrja ndjek datën e kalendarit (gjetja 2)', () => {
  beforeEach(async () => {
    clock = at(12, 18)
    await train()
    clock = at(13, 0, 30)
  })

  const manual = async (date: string) => {
    const [row] = await store.where('nutrition_targets', 'date', date)
    return row?.is_manual ? row.day_type : null
  }

  it('në 00:30 të premten shtyhet e premtja; e enjtja e stërvitur nuk preket', async () => {
    await postponeWorkout(store)
    expect([await manual('2026-11-12'), await manual('2026-11-13'), await manual('2026-11-14')]).toEqual([null, 'rest', 'training'])
    expect((await store.where('daily_choices', 'date', '2026-11-12')).length).toBe(0)
    const view = await todayView(store)
    expect([view.mode, view.postponed, view.nextDate]).toEqual(['rest', true, '2026-11-14'])
    clock = at(13, 9)
    expect((await todayView(store)).postponed).toBe(true)
    expect(await undoPostpone(store)).toBe(true)
    expect([await manual('2026-11-13'), await manual('2026-11-14')]).toEqual([null, null])
  })

  it('shtyrja e djeshme (e enjte mbrëma) nuk fshihet nga stërvitja pas mesnate', async () => {
    clock = at(16, 18)
    await postponeWorkout(store)
    clock = at(17, 0, 30)
    const view = await todayView(store)
    expect([view.mode, view.postponed]).toEqual(['train', false])
    expect(await undoPostpone(store)).toBe(false)
    await startWorkout(store)
    expect([await manual('2026-11-16'), await manual('2026-11-17')]).toEqual(['rest', 'training'])
  })
})

describe('pas një pushimi (gjetja 36)', () => {
  it('rinisja nuk e heq uljen: ditët maten nga seanca e fundit dhe karta di që programi u rinis', async () => {
    await train()
    expect((await todayView(store)).welcomeBack).toBeNull()
    clock = at(30 + 7, 10)
    expect((await todayView(store)).welcomeBack).toMatchObject({ days: 35 })
    expect((await todayView(store)).welcomeBack?.restarted).toBeUndefined()
    await restartProgram(store, (await trainingSnapshot(store))!.blocks[1].id)
    expect((await todayView(store)).welcomeBack).toMatchObject({ days: 35, lighter: true, restarted: true })
  })
})

describe('kthimi i disa stërvitjeve (gjetja 37)', () => {
  const ORDERS = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ]

  async function skipThree() {
    for (let day = 0; day < 3; day++) {
      clock = at(2 + day, 10)
      await skipWorkout(store)
    }
    clock = at(5, 10)
  }

  /** Bën gjithçka që vjen deri te e para e Fazës 1; katër stërvitjet e Java 0 duhet të jenë bërë. */
  async function finishWeek() {
    const places = await firstPlaces()
    for (let guard = 0; guard < 6 && (await place()) !== workoutKey(places[4]); guard++) await train()
    expect(await statuses(4)).toEqual(['done', 'done', 'done', 'done'])
  }

  it.each(ORDERS)('radha e kthimit %i, %i, %i nuk humb asnjë', async (...order) => {
    await skipThree()
    for (const index of order) expect(await restore(index)).toBe(true)
    expect(await place()).toBe(workoutKey((await firstPlaces())[0]))
    await finishWeek()
  })

  it.each(ORDERS)('radha %i, %i, %i me stërvitje mes kthimeve', async (...order) => {
    await skipThree()
    for (const index of order) {
      // Kur ajo që u kthye është e radhës, bëhet para kthimit tjetër.
      expect(await restore(index)).toBe(true)
      await train()
    }
    await finishWeek()
  })

  it('një më e vonë me sete bëhet e radhës, dhe ajo që lihet pas mbetet e kapërcyer e kthyeshme', async () => {
    clock = at(2, 10)
    await skipWorkout(store)
    clock = at(3, 10)
    const second = await startWorkout(store)
    await addSet(second)
    await skipWorkout(store)
    clock = at(5, 10)
    expect(await restore(0)).toBe(true)
    expect((await workoutRecord(store, (await firstPlaces())[1]))?.later).toBe(false)
    expect(await restore(1)).toBe(true)
    expect(await place()).toBe(workoutKey((await firstPlaces())[1]))
    expect(await statuses(2)).toEqual(['skipped', 'next'])
    expect((await workoutRecord(store, (await firstPlaces())[0]))?.canRestore).toBe(false)
    advance()
    await finishWorkout(store, second)
    expect(await restore(0)).toBe(true)
    await finishWeek()
  })

  it('kthimi i një më të vonë pa sete e lë treguesin te e hershmja dhe thotë që vjen në radhë', async () => {
    await skipThree()
    expect(await restore(0)).toBe(true)
    const places = await firstPlaces()
    expect((await workoutRecord(store, places[1]))?.later).toBe(true)
    expect(await restore(1)).toBe(true)
    expect(await place()).toBe(workoutKey(places[0]))
    expect(await statuses(3)).toEqual(['next', 'upcoming', 'skipped'])
  })
})

describe('binjakët e dy telefonave (gjetja 38)', () => {
  it('"Ktheje" vazhdon seancën me sete të së njëjtës stërvitje', async () => {
    await skipWorkout(store)
    const [skipped] = await store.all('workout_sessions')
    const twin = await store.put('workout_sessions', {
      program_id: skipped.program_id,
      run: skipped.run,
      block_id: skipped.block_id,
      week: skipped.week,
      day_id: skipped.day_id,
      date: '2026-11-02',
      status: 'in_progress',
      started_at: clock.toISOString(),
    })
    const [exercise] = await store.all('exercises')
    await store.put('set_logs', { session_id: twin.id, exercise_id: exercise.id, set_number: 1, weight_kg: 50, reps: 10, logged_at: clock.toISOString() })
    const record = await workoutRecord(store, (await firstPlaces())[0])
    expect(record?.canRestore).toBe(true)
    expect(await restoreSkipped(store, record!.sessionId!)).toBe(true)
    expect((await trainingSnapshot(store))!.session?.id).toBe(twin.id)
  })
})

describe('"java e parë me stërvitje të hapur" (gjetjet 3, 4, 40, 41)', () => {
  /** Java 0 pa të parën (e kapërcyer), pastaj të gjitha deri te Faza 1 · Java 2; kthehet e para e Java 0. */
  async function backFromLaterWeek() {
    await skipWorkout(store)
    for (let workout = 0; workout < 3 + 4; workout++) await train()
    expect(await restore(0)).toBe(true)
  }

  it('peshat shqyrtojnë javën e parë me stërvitje të hapur, me datën e hartës', async () => {
    await backFromLaterWeek()
    const [weights, review, map] = [await weekWeightsView(store), await weekReview(store, clock), await programmeMap(store, clock)]
    const open = map!.phases[1].weeks[1]
    expect(weights!.week).toEqual({ blockId: map!.phases[1].blockId, week: 2 })
    const home = (await activeProgramHome(store, clock))!
    expect(localDate(home.review!.startsOn!)).toBe(open.from)
    expect(review!.days.map((day) => (day.date ? localDate(day.date) : null))).toEqual(open.days.map((day) => day.date))
  })

  it('brenda një faze: pas kthimit numërohen vetëm të hapurat', async () => {
    for (let workout = 0; workout < 4; workout++) await train()
    await skipWorkout(store)
    for (let workout = 0; workout < 3 + 8; workout++) await train()
    const places = (await programView(store))!.overview.weeks[1]
    const record = await workoutRecord(store, { blockId: places.blockId, week: 1, dayId: places.days[0].dayId })
    await restoreSkipped(store, record!.sessionId!)
    const map = (await programmeMap(store, clock))!
    const last = map.phases[1].to!
    const sunday = new Date(`${last}T12:00:00`)
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7))
    expect((await weekGoalsView(store)).spare?.endsOn).toBe(localDate(sunday))
  })
})

describe('përdoruesi i ri (gjetja 5)', () => {
  it('ditët para hapave të parë nuk janë stërvitje', async () => {
    clock = at(13, 10)
    const fresh = createLocalStore(createDatabase(`fresh-${crypto.randomUUID()}`), { userId: () => '22222222-2222-4222-8222-222222222222', now: () => clock })
    await completeOnboarding(fresh, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
    expect((await todayView(fresh)).week.map((day) => day.state)).toEqual(['rest', 'rest', 'rest', 'rest', 'planned', 'rest', 'rest'])
  })
})

describe('rikujtuesit pas kapërcimit (gjetja 1)', () => {
  it('pas kapërcimit në mëngjes, sot asnjë njoftim stërvitjeje', async () => {
    clock = at(13, 7, 10)
    await skipWorkout(store)
    const items = planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => item.kind === 'training')
    expect(items.filter((item) => localDate(item.at) === '2026-11-13')).toEqual([])
    expect(items.length).toBeGreaterThan(0)
  })
})
