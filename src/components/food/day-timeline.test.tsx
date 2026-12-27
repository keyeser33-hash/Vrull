import { cleanup, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Rreshti i stërvitjes te "Dita" (V207): ora kur nisi seanca, dita e ushqimit pas mesnate (V46) dhe "nuk u bë"
// vetëm për një ditë të humbur (V38).
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8) }))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, db: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

/** Nëntor 2026: e hënë 2, 9; e mërkurë 11. */
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 10, day, hours, minutes)

async function onboard(day: number, trainingDays = [1, 2, 4, 5], wakeTime = '07:00') {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  data.clock = at(day, 9)
  data.store = createLocalStore(createDatabase(`day-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  await completeOnboarding(data.store, { weightKg: 80, trainingDays, trainingTime: '18:00', wakeTime, sleepTime: '01:00' }, () => data.clock)
}

async function train(from: Date, to: Date) {
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  data.clock = from
  const sessionId = await startWorkout(data.store)
  const [first] = (await trainingSnapshot(data.store))!.plan.slots
  if (first) await saveSet(data.store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
  data.clock = to
  await finishWorkout(data.store, sessionId)
  return sessionId
}

/** Një stërvitje e lirë (V231) me një set krahësh; pa `to` mbetet e hapur. */
async function trainFree(from: Date, to?: Date) {
  const { addFreeExercise, sessionSnapshot, startFreeSession } = await import('@/data/free-session')
  const { finishWorkout, saveSet } = await import('@/data/training')
  const { loadLibrary } = await import('@/program/library')
  data.clock = from
  const sessionId = await startFreeSession(data.store)
  await addFreeExercise(data.store, sessionId, (await loadLibrary()).find((item) => item.name === 'Barbell Curl')!)
  await saveSet(data.store, { sessionId, slot: (await sessionSnapshot(data.store))!.plan.slots[0], setNumber: 1, weightKg: 30, reps: 10 })
  if (to) {
    data.clock = to
    await finishWorkout(data.store, sessionId)
  }
  return sessionId
}

/** Rreshti i stërvitjes i ditës së ushqimit `date`, ose null. */
const workoutRow = async (date: string) => (await workoutRows(date))[0] ?? null

async function workoutRows(date: string) {
  cleanup()
  const { DayTimeline } = await import('./day-timeline')
  const { nutritionDay } = await import('@/data/nutrition')
  const day = await nutritionDay(data.store, date, data.clock)
  const element = <DayTimeline day={day} now={data.clock} onOpen={() => {}} onToast={() => {}} />
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element }])} />)
  // Vaktet dalin menjëherë; rreshti i stërvitjes pas leximit të vet.
  await screen.findByRole('list')
  await new Promise((resolve) => setTimeout(resolve, 100))
  return screen.queryAllByRole('listitem').filter((item) => /Stërvitja|Workout/.test(item.textContent ?? '') && !/(Para|Pas) stërvitjes/.test(item.textContent ?? ''))
}

describe('ikonat e vaktit (V260e)', () => {
  afterEach(cleanup)
  it('kalojnë në rresht të ri në vend që të mbulojnë numrat', async () => {
    await onboard(8)
    data.clock = at(11, 14)
    for (let i = 0; i < 6; i += 1) await data.store.put('diary_entries', { date: '2026-11-11', meal: 'lunch', kcal: 100, protein_g: 15, name: 'Vezë', logged_at: at(11, 13).toISOString() })
    await workoutRows('2026-11-11')
    const row = screen.getByRole('button', { name: /^Dreka/ })
    expect(row.querySelector('[aria-hidden].flex')).toHaveClass('flex-wrap')
  })
})

describe('rreshti i stërvitjes te "Dita"', () => {
  afterEach(() => {
    cleanup()
    language.set('sq')
  })

  it('merr orën nga nisja e seancës, në ditë pushimi dhe stërvitjeje; anglisht', async () => {
    await onboard(8)
    await train(at(11, 10), at(11, 11))
    await train(at(12, 9, 30), at(12, 10, 30))
    data.clock = at(12, 12)
    expect((await workoutRow('2026-11-11'))!).toHaveTextContent(/^10:00Stërvitja 1.*e bërë/)
    expect((await workoutRow('2026-11-12'))!).toHaveTextContent(/^09:30/)
    language.set('en')
    expect((await workoutRow('2026-11-11'))!).toHaveTextContent(/^10:00Workout 1/)
  })

  it('seanca e nisur pas mesnate i përket ditës së ushqimit që po mbaron, dhe vetëm asaj (V46)', async () => {
    await onboard(8, [1, 2, 5], '08:20')
    await train(at(9, 18), at(9, 19))
    await train(at(10, 18), at(10, 19))
    const { answerMissedDay, readMissedInput } = await import('@/data/missed-day')
    // "Po, tani" e enjte 00:10: dita e ushqimit është ende e mërkura.
    data.clock = at(12, 0, 5)
    await answerMissedDay(data.store, true)
    const id = await train(at(12, 0, 10), at(12, 0, 50))
    const wednesday = (await workoutRow('2026-11-11'))!
    expect(wednesday).toHaveTextContent(/^00:10.*e bërë/)
    expect(within(wednesday).getByRole('link')).toHaveAttribute('href', `/seanca/mbyllja/${id}`)

    data.clock = at(12, 10)
    // Për ditën e humbur vlejnë të dyja datat, ajo e ushqimit dhe ajo e kalendarit (si Sot).
    expect([...(await readMissedInput(data.store)).sessionDates].sort()).toEqual(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'])
    const { todayView } = await import('@/data/today')
    expect((await todayView(data.store)).missed).toBeNull()
    expect((await workoutRow('2026-11-11'))!).toHaveTextContent(/e bërë/)
    // E enjtja është pushim: seanca nuk numërohet edhe aty.
    const { nutritionDay } = await import('@/data/nutrition')
    expect((await nutritionDay(data.store, '2026-11-12', data.clock)).dayType).toBe('rest')
    expect(await workoutRow('2026-11-12')).toBeNull()
  })

  it('pa "Po" edhe: dita e pushimit me seancë pas mesnate bëhet ditë stërvitjeje', async () => {
    await onboard(8, [1, 2, 5], '08:20')
    await train(at(12, 0, 10), at(12, 0, 50))
    data.clock = at(12, 10)
    const { nutritionDay } = await import('@/data/nutrition')
    expect((await nutritionDay(data.store, '2026-11-11', data.clock)).dayType).toBe('training')
    expect((await workoutRow('2026-11-11'))!).toHaveTextContent(/^00:10.*e bërë/)
    expect(await workoutRow('2026-11-12')).toBeNull()
  })

  it('një stërvitje e shënuar më vonë mban orën e planit, jo orën e sajuar ose atë të shënimit', async () => {
    const { saveWorkoutAfter, workoutAfter } = await import('@/data/workout-after')
    await onboard(8)
    // Përdorues i ri pa pesha: setet pa peshë nuk ruhen.
    const rows = async () => (await workoutAfter(data.store))!.rows.map((row) => ({ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: 50 })) }))
    // E martë 10:00: "Dje".
    data.clock = at(10, 10)
    expect(await saveWorkoutAfter(data.store, '2026-11-09', await rows())).toBeTruthy()
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^18:00.*e bërë/)
    // E martë 21:40: "Sot".
    data.clock = at(10, 21, 40)
    expect(await saveWorkoutAfter(data.store, '2026-11-10', await rows())).toBeTruthy()
    expect((await workoutRow('2026-11-10'))!).toHaveTextContent(/^18:00.*e bërë/)
  })

  it('seanca e djeshme e mbyllur sot nga kutia mban orën e planit', async () => {
    const { finishWorkout, saveSet, sessionForNext, trainingSnapshot } = await import('@/data/training')
    await onboard(8)
    data.clock = at(10, 10)
    const sessionId = (await sessionForNext(data.store, '2026-11-09'))!
    const [first] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    await finishWorkout(data.store, sessionId)
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^18:00.*e bërë/)
  })

  it('një seancë e matur e mban orën e vet edhe kur mbyllet pas ndërrimit të ditës së ushqimit', async () => {
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    // E hënë 20:30, "Mbyll stërvitjen" harrohet deri të martën 07:30; po ashtu në ditë pushimi (e mërkurë 20:00).
    await onboard(8)
    for (const [day, hour] of [[9, 20], [11, 20]]) {
      data.clock = at(day, hour)
      const sessionId = await startWorkout(data.store)
      const [first] = (await trainingSnapshot(data.store))!.plan.slots
      data.clock = at(day, hour + 1)
      await saveSet(data.store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
      data.clock = at(day + 1, 7, 30)
      await finishWorkout(data.store, sessionId)
    }
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^20:00.*e bërë/)
    expect((await workoutRow('2026-11-11'))!).toHaveTextContent(/^20:00.*e bërë/)
  })

  it('stërvitja që kalon vetë ndërrimin e ditës së ushqimit mban orën e nisjes', async () => {
    await onboard(8, [1, 2, 4, 5], '10:00')
    await train(at(10, 6, 30), at(10, 7, 45))
    data.clock = at(10, 12)
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^06:30.*e bërë/)
  })

  it('"E bëra sot" para orës së planit mban orën e shënimit, edhe të nesërmen', async () => {
    const { saveWorkoutAfter, workoutAfter } = await import('@/data/workout-after')
    await onboard(8)
    data.clock = at(9, 11)
    const rows = (await workoutAfter(data.store))!.rows.map((row) => ({ ...row, sets: row.sets.map((set) => ({ ...set, weightKg: 50 })) }))
    await saveWorkoutAfter(data.store, '2026-11-09', rows)
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^11:00.*e bërë/)
    data.clock = at(10, 12)
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^11:00.*e bërë/)
  })

  it('kutia pas mesnate për "dje" nuk e merr 12:00 e sajuar si orë të matur', async () => {
    const { saveSet, finishWorkout, sessionForNext, trainingSnapshot } = await import('@/data/training')
    await onboard(8)
    data.clock = at(10, 0, 30)
    const sessionId = (await sessionForNext(data.store, '2026-11-09'))!
    const [first] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    await finishWorkout(data.store, sessionId)
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^18:00.*e bërë/)
  })

  it('"Stërvitja nuk u bë" vetëm për një ditë të humbur: jo para hapave të parë (V38)', async () => {
    await onboard(10)
    data.clock = at(13, 10)
    const before = (await workoutRow('2026-11-09'))!
    expect(before).toHaveTextContent('Stërvitja')
    expect(before).not.toHaveTextContent('nuk u bë')
    expect((await workoutRow('2026-11-12'))!).toHaveTextContent('Stërvitja nuk u bë')
  })

  it('stërvitja e lirë ka rreshtin e vet, dhe ajo e programit mbetet për më vonë, si te Sot (V207, V231c); anglisht', async () => {
    await onboard(8)
    const open = await trainFree(at(9, 10))
    data.clock = at(9, 10, 30)
    const [now, later] = await workoutRows('2026-11-09')
    expect(now).toHaveTextContent(/^10:00Stërvitja.*Krahë · e nisur$/)
    expect(within(now).getByRole('link')).toHaveAttribute('href', '/seanca')
    expect(later).toHaveTextContent(/^18:00Stërvitja 1/)

    const { finishWorkout } = await import('@/data/training')
    data.clock = at(9, 11)
    await finishWorkout(data.store, open)
    data.clock = at(9, 12)
    const rows = await workoutRows('2026-11-09')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/^10:00Stërvitja.*Krahë · e bërë$/)
    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', `/seanca/mbyllja/${open}`)
    expect(rows[1]).toHaveTextContent(/^18:00Stërvitja 1.*pas 6 orë$/)
    expect(within(rows[1]).queryByRole('link')).not.toBeInTheDocument()
    language.set('en')
    const english = await workoutRows('2026-11-09')
    expect(english[0]).toHaveTextContent(/^10:00Workout.*Arms · done$/)
    expect(english[1]).toHaveTextContent(/^18:00Workout 1/)
    language.set('sq')

    // Edhe ajo e programit u bë: të dyja, sipas orës.
    const own = await train(at(9, 18), at(9, 19))
    const both = await workoutRows('2026-11-09')
    expect(both.map((row) => within(row).getByRole('link').getAttribute('href'))).toEqual([`/seanca/mbyllja/${open}`, `/seanca/mbyllja/${own}`])
  })

  it('e lira në ditë pushimi, në një ditë të shtyrë dhe në një ditë që kaloi: vetëm rreshti i saj (V231c)', async () => {
    await onboard(8)
    const { postponeWorkout } = await import('@/data/day-choice')
    data.clock = at(9, 9)
    await postponeWorkout(data.store)
    await trainFree(at(9, 10), at(9, 11))
    await trainFree(at(11, 10), at(11, 11))
    await trainFree(at(12, 10), at(12, 11))
    data.clock = at(11, 12)
    for (const date of ['2026-11-09', '2026-11-11']) {
      const rows = await workoutRows(date)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toHaveTextContent(/^10:00Stërvitja.*Krahë · e bërë$/)
    }
    data.clock = at(13, 12)
    expect(await workoutRows('2026-11-12')).toHaveLength(1)
  })

  it('e kapërcyer dhe pastaj një e lirë: të dyja (V210, V231)', async () => {
    await onboard(8)
    const { skipWorkout } = await import('@/data/training')
    data.clock = at(9, 9)
    await skipWorkout(data.store)
    await trainFree(at(9, 10), at(9, 11))
    const rows = await workoutRows('2026-11-09')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/^10:00.*Krahë · e bërë$/)
    expect(rows[1]).toHaveTextContent(/^18:00Stërvitja 1 u kapërcye$/)
  })

  it('stërvitja e kapërcyer thotë "u kapërcye", jo tjetrën për atë mbrëmje (V210); anglisht', async () => {
    await onboard(8)
    const { skipWorkout } = await import('@/data/training')
    data.clock = at(9, 17, 30)
    await skipWorkout(data.store)
    const row = (await workoutRow('2026-11-09'))!
    expect(row).toHaveTextContent(/^18:00Stërvitja 1 u kapërcye$/)
    language.set('en')
    expect((await workoutRow('2026-11-09'))!).toHaveTextContent(/^18:00Workout 1 skipped$/)
  })

  it('pa program aktiv asnjë ditë nuk quhet e humbur (V38)', async () => {
    await onboard(8)
    for (const row of await data.store.all('programs')) await data.store.remove('programs', row.id)
    data.clock = at(13, 10)
    expect((await workoutRow('2026-11-12'))!).not.toHaveTextContent('nuk u bë')
  })
})
