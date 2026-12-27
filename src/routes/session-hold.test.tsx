import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { holds } from '@/program/hold-clock'

// Kronometri i seteve me kohë (V211) te seanca, dhe sekondat e herës së kaluar (b9). Ora e telefonit është e rreme
// (vetëm `Date`), ndaj sekondat ecin kur i lëviz prova; `setInterval` mbetet i vërtetë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, time: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-hold-${crypto.randomUUID()}`)
  let clock = 0
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(data.time + ++clock) })
  data.store = store
  data.db = db
  return {
    store,
    useAppUpdate: () => ({ status: 'idle' }),
    updater: {},
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const pulses = vi.hoisted(() => ({ target: vi.fn(() => Promise.resolve()) }))
vi.mock('./session-motion', async (importOriginal) => ({ ...(await importOriginal<typeof import('./session-motion')>()), stretchPulse: pulses.target }))

const START = new Date('2026-11-10T18:00:00Z').getTime()

/** Ora shkon përpara; intervali i vërtetë i ekranit e lexon te goditja tjetër. */
function pass(seconds: number) {
  act(() => {
    data.time += seconds * 1000
    vi.setSystemTime(data.time)
  })
}

async function reset() {
  vi.useFakeTimers({ toFake: ['Date'], now: (data.time = START) })
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  pulses.target.mockClear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
}

/** Seanca te stërvitja e parë me Plank (Java 0: 60 s). */
async function atPlank() {
  const { skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  for (let day = 0; day < 8; day++) {
    const snapshot = (await trainingSnapshot(data.store))!
    const slot = snapshot.plan.slots.find((entry) => snapshot.exercises[entry.exerciseId].name === 'Plank')
    if (slot) return { slot, sessionId: await startWorkout(data.store) }
    await skipWorkout(data.store)
  }
  throw new Error('Pa Plank')
}

async function renderApp() {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: ['/seanca'] })
  render(<RouterProvider router={router} />)
  return router
}

async function openExercise(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(await screen.findByRole('button', { name: /^(Ushtrimet e seancës|Session exercises)/ }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name }))
}

async function openPlank(user: ReturnType<typeof userEvent.setup>) {
  await openExercise(user, /Plank/)
  await screen.findByRole('heading', { level: 1, name: 'Plank' })
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const dial = () => screen.getByRole('timer')
const saved = async (sessionId: string) => (await data.store.where('set_logs', 'session_id', sessionId)).map((set) => [set.set_number, set.seconds, set.reps])

describe('kronometri i seteve me kohë (V211)', () => {
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    language.set('sq')
    vi.useRealTimers()
  })

  it('gati → vendosja → mbajtja → synimi → "Ndal" → ruajtja me sekondat që u mbajtën', async () => {
    const { sessionId } = await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    expect(button('Ruaj setin 1')).toBeEnabled()
    await user.click(button(/^Nis · 60\ss$/))
    await waitFor(() => expect(dial()).toHaveTextContent('5Vendosu'))
    expect(screen.getByText('Vendosu, numërimi nis pas 5 sekondash')).toBeInTheDocument()
    expect(button('Pesë sekonda më shumë')).toBeDisabled()
    pass(5)
    await waitFor(() => expect(dial()).toHaveTextContent('0nga 60 s'))
    pass(45)
    await waitFor(() => expect(dial()).toHaveTextContent('45nga 60 s'))
    expect(pulses.target).not.toHaveBeenCalled()
    pass(22)
    await waitFor(() => expect(dial()).toHaveTextContent('67+7 s'))
    expect(screen.getByText('Arrite synimin, 60 s')).toBeInTheDocument()
    expect(pulses.target).toHaveBeenCalledTimes(1)
    await user.click(button('Ndal'))
    expect(screen.getByText('U ndal te 67 s')).toBeInTheDocument()
    expect(button('Nga fillimi')).toBeInTheDocument()
    await user.click(button('Pesë sekonda më pak'))
    expect(dial()).toHaveTextContent('62U mbajt')
    await user.click(button('Ruaj setin 1'))
    await waitFor(async () => expect(await saved(sessionId)).toEqual([[1, 62, null]]))
    expect(holds.read(sessionId)).toBeNull()
  })

  it('"Ndal" gjatë vendosjes e anulon; "Nga fillimi" e kthen te gati', async () => {
    const { sessionId } = await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await user.click(button(/^Nis · 60\ss$/))
    await user.click(button('Ndal'))
    expect(button(/^Nis · 60\ss$/)).toBeInTheDocument()
    expect(holds.read(sessionId)).toBeNull()
    await user.click(button(/^Nis · 60\ss$/))
    pass(25)
    await waitFor(() => expect(dial()).toHaveTextContent('20nga 60 s'))
    await user.click(button('Ndal'))
    await user.click(button('Nga fillimi'))
    expect(button(/^Nis · 60\ss$/)).toBeInTheDocument()
    expect(await saved(sessionId)).toEqual([])
  })

  it('dalja nga seanca dhe rinisja e app-it e mbajnë kronometrin dhe e hapin te ushtrimi i tij; pas 10 minutash ndalet te synimi', async () => {
    await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await user.click(button(/^Nis · 60\ss$/))
    cleanup()
    pass(35)
    await renderApp()
    await screen.findByRole('heading', { level: 1, name: 'Plank' })
    await waitFor(() => expect(dial()).toHaveTextContent('30nga 60 s'))
    cleanup()
    pass(700)
    await renderApp()
    await screen.findByRole('heading', { level: 1, name: 'Plank' })
    expect(dial()).toHaveTextContent('60U mbajt')
    expect(button('Ruaj setin 1')).toBeEnabled()
  })

  it('kalimi te një ushtrim tjetër e fshin', async () => {
    const { sessionId, slot } = await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await user.click(button(/^Nis · 60\ss$/))
    expect(holds.read(sessionId)?.slotId).toBe(slot.slotId)
    const { trainingSnapshot } = await import('@/data/training')
    const snapshot = (await trainingSnapshot(data.store))!
    await openExercise(user, new RegExp(snapshot.exercises[snapshot.plan.slots[0].exerciseId].name))
    await waitFor(() => expect(holds.read(sessionId)).toBeNull())
  })

  it('anglisht', async () => {
    language.set('en')
    await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await user.click(button(/^Start · 60\ss$/))
    expect(screen.getByText('Get set, the count starts in 5 seconds')).toBeInTheDocument()
    pass(12)
    await waitFor(() => expect(dial()).toHaveTextContent('7of 60 s'))
    await user.click(button('Stop'))
    expect(button('Log set 1')).toBeEnabled()
    expect(button('Start over')).toBeInTheDocument()
    expect(dial()).toHaveTextContent('7Held')
  })

  it('b9: "Herën e kaluar" tregon sekondat e mbajtura', async () => {
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const { slot, sessionId } = await atPlank()
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: null, reps: null, seconds: 55 })
    await finishWorkout(data.store, sessionId)
    // E njëjta stërvitje në xhiron tjetër të ditëve, derisa Plank të vijë përsëri.
    const { skipWorkout } = await import('@/data/training')
    let found = false
    for (let day = 0; day < 8 && !found; day++) {
      const snapshot = (await trainingSnapshot(data.store))!
      found = snapshot.plan.slots.some((entry) => snapshot.exercises[entry.exerciseId].name === 'Plank')
      if (!found) await skipWorkout(data.store)
    }
    await startWorkout(data.store)
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    expect(screen.getByText(/^(Herën e kaluar|Java 0).*55\ss/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Setet e ushtrimit' })).getAllByText(/^55\ss$/).length).toBeGreaterThan(0)
  })
})

describe('synimi ndjek ushtrimin e sotëm (V211)', () => {
  beforeEach(reset)
  afterEach(() => vi.useRealTimers())

  it('"Vetëm sot": Plank i ndërruar me një ushtrim me përsëritje nuk mban sekondat, dhe anasjelltas', async () => {
    const { slot, sessionId } = await atPlank()
    const { trainingSnapshot } = await import('@/data/training')
    const { swapToday } = await import('@/data/session-swap')
    const { workoutKey } = await import('@/data/lighter-day')
    const before = (await trainingSnapshot(data.store))!
    const other = before.plan.slots.find((entry) => entry.target.kind === 'reps')!
    const workout = workoutKey(before.pointer)
    await swapToday(data.store, { sessionId, workout, slotId: slot.slotId, exerciseId: other.exerciseId })
    await swapToday(data.store, { sessionId, workout, slotId: other.slotId, exerciseId: slot.exerciseId })
    const after = (await trainingSnapshot(data.store))!
    expect(after.plan.slots.find((entry) => entry.slotId === slot.slotId)!.target).toMatchObject({ kind: 'reps', min: 8, max: 12 })
    expect(after.plan.slots.find((entry) => entry.slotId === other.slotId)!.target).toEqual({ kind: 'timed', seconds: 30 })
  })
})

describe('"Ekrani i ndezur gjatë stërvitjes" (V247)', () => {
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([false, true])('seanca e mban ekranin ndezur vetëm kur është ndezur (%s)', async (on) => {
    const awake = await import('@/lib/keep-awake')
    const used = vi.spyOn(awake, 'useKeepAwake')
    const { saveScreenOn } = await import('@/data/screen-on')
    await saveScreenOn(data.store, on)
    const { startWorkout } = await import('@/data/training')
    await startWorkout(data.store)
    await renderApp()
    await screen.findByRole('button', { name: /^Ushtrimet e seancës/ })
    await waitFor(() => expect(used.mock.calls.some(([value]) => value)).toBe(on))
  })
})
