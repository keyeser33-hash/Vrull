import { currentI18n } from '@/i18n'
import { localDate } from '@/lib/calendar'
import { planReminders } from '@/reminders/plan'
import { summaryTitle } from '@/routes/week-format'
import { widgetSnapshot } from '@/widget/widget-data'
import { createDatabase } from './db'
import { postponeWorkout, undoPostpone } from './day-choice'
import { quizView } from './learn'
import { setDayType } from './nutrition'
import { completeOnboarding } from './profile'
import { activeProgramHome } from './programme'
import { programmeMap } from './programme-map'
import { reminderInput } from './reminders'
import { sessionCloseWeek } from './session-close'
import { createLocalStore, type LocalStore } from './store'
import { todayView } from './today'
import { finishWorkout, restartProgram, saveSet, startWorkout, trainingSnapshot } from './training'
import { weekGoalsView, weekSummary } from './weekly-goals'

// V214 (Vala 24): datat e programit janë ato të Sot te çdo faqe; ditët para nisjes a rinisjes nuk janë të humbura;
// rripi mban javën e stërvitjeve të bëra; Java 0 quhet "Java 0". Shortcut to Size, ditët e hënë, e martë, e enjte,
// e premte; nëntor 2026: e hënë 9, e enjte 12, e premte 13, e shtunë 14.

const at = (day: number, hours = 10, minutes = 0) => new Date(2026, 10, day, hours, minutes)

let clock = at(2, 9)
let store: LocalStore

beforeEach(async () => {
  clock = at(2, 9)
  store = createLocalStore(createDatabase(`dates-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => clock)
})

async function train(day: number) {
  clock = at(day, 18)
  const sessionId = await startWorkout(store)
  const [first] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
  clock = at(day, 19)
  await finishWorkout(store, sessionId)
  return sessionId
}

const iso = (date: Date | null | undefined) => (date ? localDate(date) : null)

/** Data e stërvitjes së radhës sipas çdo faqeje, në çastin e tanishëm. */
async function nextEverywhere(closedSession: string) {
  const [today, home, map, summary, close, input] = await Promise.all([
    todayView(store),
    activeProgramHome(store, clock),
    programmeMap(store, clock),
    // Përmbledhja e javës së kaluar thotë stërvitjen e radhës nga sot.
    weekSummary(store, '2026-11-02'),
    sessionCloseWeek(store, closedSession),
    reminderInput(store, clock),
  ])
  const mapDay = map!.phases.flatMap((phase) => phase.weeks.flatMap((week) => week.days)).find((day) => day.status === 'next')
  const training = planReminders(input, currentI18n()).find((item) => item.kind === 'training' && item.at > clock)
  return {
    today: today.nextDate,
    programme: iso(home!.days.find((day) => day.dayId === home!.next!.dayId)?.date),
    map: mapDay?.date,
    summary: summary!.next?.date,
    close: close!.next?.date,
    reminder: iso(training?.at),
  }
}

const all = (date: string) => ({ today: date, programme: date, map: date, summary: date, close: date, reminder: date })

describe('një burim për datat (e5)', () => {
  let session: string
  beforeEach(async () => {
    session = await train(12)
    clock = at(13, 10)
  })

  it('pas "Shtyje për nesër" të gjitha faqet thonë të shtunën, dhe widget-i pushim', async () => {
    await postponeWorkout(store, '2026-11-13')
    expect(await nextEverywhere(session)).toEqual(all('2026-11-14'))
    const widget = await widgetSnapshot(store, currentI18n())
    expect(widget.frames[0].title).toBe(currentI18n().t('widget.rest'))
    // Nga ndërrimi i ditës së ushqimit të shtunën, stërvitja.
    expect(widget.frames.find((frame) => frame.from > new Date(2026, 10, 14).getTime())?.action).toBe('start')
    const home = (await activeProgramHome(store, clock))!
    expect(home.next!.missedOn).toBeNull()
    // Datat pas saj rrjedhin prej saj: e hëna 16.
    expect(home.days.map((day) => iso(day.date)).filter(Boolean).slice(0, 2)).toEqual(['2026-11-14', '2026-11-16'])

    await undoPostpone(store, '2026-11-13')
    expect((await activeProgramHome(store, clock))!.days.map((day) => iso(day.date)).filter(Boolean)[0]).toBe('2026-11-13')
  })

  it('pas mesnate e shtuna është sot: stërvitja e shtyrë bëhet sot, e hëna është e radhës pas saj', async () => {
    await postponeWorkout(store, '2026-11-13')
    clock = at(14, 0, 30)
    const [today, home] = [await todayView(store), await activeProgramHome(store, clock)]
    expect([today.mode, today.postponed, today.nextDate]).toEqual(['train', false, '2026-11-16'])
    expect(iso(home!.days.find((day) => day.status === 'next')?.date)).toBe('2026-11-14')
  })

  it('një ditë e bërë pushim nga Ushqimi, pa shtyrje, nuk është më datë stërvitjeje', async () => {
    await setDayType(store, '2026-11-13', 'rest')
    expect((await todayView(store)).mode).toBe('rest')
    expect(await nextEverywhere(session)).toEqual(all('2026-11-16'))
  })
})

describe('ditët para nisjes së xhiros (e8)', () => {
  async function restart() {
    await train(2)
    clock = at(13, 10)
    const snapshot = (await trainingSnapshot(store))!
    await restartProgram(store, snapshot.plan.blockId)
  }

  it('pas rinisjes asnjë ditë e humbur dhe pa njoftim; "Mirë se u ktheve" matet nga seanca e fundit', async () => {
    await restart()
    const [today, home, goals] = [await todayView(store), await activeProgramHome(store, clock), await weekGoalsView(store)]
    expect(today.week.map((day) => day.state)).toEqual(['rest', 'rest', 'rest', 'rest', 'planned', 'rest', 'rest'])
    expect(goals.training.days.filter((day) => day.state === 'missed')).toEqual([])
    expect(home!.next!.missedOn).toBeNull()
    expect(today.welcomeBack).toMatchObject({ days: 11, restarted: true })
    expect(planReminders(await reminderInput(store, clock), currentI18n()).filter((item) => item.kind === 'missed' && item.at < at(17))).toEqual([])
  })

  it('dita e rinisjes nuk numërohet as më pas; e hëna pa seancë po', async () => {
    await restart()
    clock = at(16, 10)
    expect((await activeProgramHome(store, clock))!.next!.missedOn).toBeNull()
    expect((await todayView(store)).week.filter((day) => day.state === 'missed')).toEqual([])
    clock = at(17, 10)
    expect((await activeProgramHome(store, clock))!.next!.missedOn).toBe('2026-11-16')
  })

  it('pa çelësin (nisur para këtij versioni) sillet si më parë', async () => {
    await train(2)
    const [settings] = await store.all('user_settings')
    await store.patchKeys('user_settings', settings.id, 'reminders', { programme_start: undefined })
    clock = at(13, 10)
    expect((await activeProgramHome(store, clock))!.next!.missedOn).toBe('2026-11-06')
    expect((await todayView(store)).welcomeBack).toMatchObject({ days: 11 })
  })
})

describe('java e rripit (b13) dhe "Java 0" (a5)', () => {
  it('pas stërvitjes së fundit të javës kreu mban javën e bërë deri të dielën', async () => {
    for (const day of [2, 3, 5, 6]) await train(day)
    clock = at(7, 10)
    const saturday = await todayView(store)
    expect([saturday.programWeek?.blockName, saturday.snapshot!.plan.blockName]).toEqual(['Java 0', 'Faza 1'])
    clock = at(9, 10)
    expect((await todayView(store)).programWeek?.blockName).toBe('Faza 1')
  })

  it('java që s\'ka mbaruar nuk quhet e mbyllur, dhe Java 0 mban emrin', async () => {
    await train(2)
    await train(3)
    const open = (await weekSummary(store, '2026-11-02'))!
    expect(summaryTitle(currentI18n(), open)).toBe('Java u mbyll')
    await train(5)
    await train(6)
    const closed = (await weekSummary(store, '2026-11-02'))!
    expect(summaryTitle(currentI18n(), closed)).toBe('Java 0 u mbyll')
    clock = at(8, 20, 30)
    expect((await quizView(store))!.programWeek).toBe(0)
  })
})
