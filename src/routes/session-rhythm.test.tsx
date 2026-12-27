import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Karta e setit (V227a, b, V228): shufra me disqet, ritmi dhe recetat "Kohë". Vetëm `Date` është e rreme.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, time: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-rhythm-${crypto.randomUUID()}`)
  let clock = 0
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(data.time + ++clock) })
  data.store = store
  data.db = db
  return { store, useAppUpdate: () => ({ status: 'idle' }), updater: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const pulses = vi.hoisted(() => ({ light: vi.fn(() => Promise.resolve()), strong: vi.fn(() => Promise.resolve()) }))
vi.mock('./session-motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./session-motion')>()),
  savePulse: pulses.light,
  recordPulse: pulses.strong,
}))

function pass(seconds: number) {
  act(() => {
    data.time += seconds * 1000
    vi.setSystemTime(data.time)
  })
}

async function reset() {
  vi.useFakeTimers({ toFake: ['Date'], now: (data.time = new Date('2026-11-10T18:00:00Z').getTime()) })
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
}

async function benchSlot() {
  const { trainingSnapshot } = await import('@/data/training')
  const snapshot = (await trainingSnapshot(data.store))!
  return { plan: snapshot.plan, slot: snapshot.plan.slots.find((slot) => snapshot.exercises[slot.exerciseId].name === 'Bench Press')! }
}

async function start(prepare?: () => Promise<void>) {
  const { startWorkout } = await import('@/data/training')
  await prepare?.()
  return startWorkout(data.store)
}

async function renderApp() {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: ['/seanca'] })
  return render(<RouterProvider router={router} />)
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const circle = () => button('Ndal ritmin')

describe('karta e setit', () => {
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    language.set('sq')
    vi.useRealTimers()
  })

  it('shufra me disqet: prekja hap "Shufra dhe disqet", me shufrën, numrin e çdo disku dhe lidhjen te pajisjet', async () => {
    await start()
    const user = userEvent.setup()
    await renderApp()

    await user.click(await screen.findByRole('button', { name: /^Shkruaj peshën/ }))
    const keypad = screen.getByRole('dialog', { name: 'Pesha' })
    await user.keyboard('110')
    await user.click(within(keypad).getByRole('button', { name: 'Gati' }))
    await user.click(await screen.findByRole('button', { name: 'Për anë: 25 + 20' }))
    let sheet = screen.getByRole('dialog', { name: 'Shufra dhe disqet' })
    expect(sheet).toHaveTextContent('1 × 25 kg')
    expect(sheet).toHaveTextContent('1 × 20 kg')
    expect(within(sheet).getByRole('link', { name: 'Pajisjet e palestrës' })).toHaveAttribute('href', '/cilesimet/pajisjet')
    await user.click(within(sheet).getByRole('radio', { name: 'Pa shufër' }))
    await waitFor(() => expect(sheet).toHaveTextContent('2 × 25 kg'))
    await user.click(within(sheet).getByRole('radio', { name: /^20.kg$/ }))
    await waitFor(() => expect(sheet).toHaveTextContent('1 × 20 kg'))

    act(() => language.set('en'))
    sheet = screen.getByRole('dialog', { name: 'Bar and plates' })
    expect(sheet).toHaveTextContent('Plates on one side')
  })

  it('dumbbell-i më i rëndë i palestrës: propozimi ndalet te ai dhe karta e thotë (V227d)', async () => {
    await start(async () => {
      const { saveGym } = await import('@/data/gym')
      const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
      await saveGym(data.store, { maxDumbbellKg: 20 })
      // Java 0 e kapërcyer: Incline Dumbbell Flye është te Stërvitja 1 e fazës.
      for (let day = 0; day < 4; day++) await skipWorkout(data.store)
      const first = await startWorkout(data.store)
      const snapshot = (await trainingSnapshot(data.store))!
      const slot = snapshot.plan.slots.find((entry) => snapshot.exercises[entry.exerciseId].name === 'Incline Dumbbell Flye')!
      await saveSet(data.store, { sessionId: first, slot, setNumber: 1, weightKg: 30, reps: 12 })
      await finishWorkout(data.store, first)
      for (let day = 0; day < 3; day++) await skipWorkout(data.store)
    })
    const user = userEvent.setup()
    await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Incline Dumbbell Flye/ }))

    expect(await screen.findByText('Dumbbell-i më i rëndë i palestrës: shto përsëritje')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shkruaj peshën, 20 kg' })).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('Heaviest dumbbell in the gym: add reps')).toBeInTheDocument()
  })

  it('"Ritmi": 3, 2, 1, fazat dhe numërimi; mbijeton rivizatimin, ndalimi e çon numrin te stepper-i dhe asgjë nuk ruhet', async () => {
    const sessionId = await start()
    const user = userEvent.setup()
    const view = await renderApp()

    await user.click(await screen.findByRole('button', { name: 'Ritmi' }))
    expect(circle()).toHaveTextContent('3Gati')
    // Shtypja nis me uljen (udhëzuesi: 2 s ulje, 1 s ngritje).
    pass(3)
    await waitFor(() => expect(circle()).toHaveTextContent('0Ule'))
    expect(button('Ruaj setin')).toBeInTheDocument()
    pass(2)
    await waitFor(() => expect(circle()).toHaveTextContent('0Ngrije'))
    pass(1)
    await waitFor(() => expect(circle()).toHaveTextContent('1Ule'))

    view.unmount()
    await renderApp()
    pass(9)
    await waitFor(() => expect(circle()).toHaveTextContent('4Ule'))
    await user.click(circle())
    expect(screen.getByRole('button', { name: 'Shkruaj përsëritjet, 4' })).toBeInTheDocument()
    expect(await data.store.where('set_logs', 'session_id', sessionId)).toHaveLength(0)
  })

  it('"Ruaj setin" sa numëron vetëm e ndal; tempo ndryshohet dhe mbahet për ushtrimin; tingulli i fikur; anglisht', async () => {
    const sessionId = await start()
    const { slot } = await benchSlot()
    const user = userEvent.setup()
    await renderApp()

    // Java 0 pa histori: pa peshë "Ruaj setin" është i çaktivizuar.
    await user.click(await screen.findByRole('button', { name: 'Rrit peshën me 2,5 kg' }))
    await user.click(button('Ritmi'))
    expect(button('Tingulli')).toHaveAttribute('aria-pressed', 'false')
    await user.click(button('Ulja: një sekondë më shumë'))
    await waitFor(async () => expect(await data.store.readDevice(`tempo:${slot.exerciseId}`)).toEqual({ downS: 3, upS: 1 }))
    pass(3 + 4 + 4)
    await waitFor(() => expect(circle()).toHaveTextContent('2Ule'))
    act(() => language.set('en'))
    expect(button('Stop the rhythm')).toHaveTextContent('2Lower')
    act(() => language.set('sq'))

    await user.click(button('Ruaj setin'))
    expect(screen.getByRole('button', { name: 'Shkruaj përsëritjet, 2' })).toBeInTheDocument()
    expect(await data.store.where('set_logs', 'session_id', sessionId)).toHaveLength(0)
    await user.click(button('Ruaj setin'))
    await waitFor(async () => expect((await data.store.where('set_logs', 'session_id', sessionId)).map((set) => set.reps)).toEqual([2]))
  })

  it('një recetë "Kohë" e vënë vetë hap kronometrin dhe seti ruhet me sekonda (V228e)', async () => {
    const sessionId = await start(async () => {
      const { editSlot } = await import('@/data/program-editor')
      const { plan, slot } = await benchSlot()
      await editSlot(data.store, slot.slotId, { blockId: plan.blockId, week: plan.week }, { prescription: { type: 'timed', seconds: 30 } })
    })
    const user = userEvent.setup()
    await renderApp()

    expect(await screen.findByRole('button', { name: /^Nis · 30\ss$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ritmi' })).not.toBeInTheDocument()
    await user.click(button('Ruaj setin 1'))
    await waitFor(async () => expect((await data.store.where('set_logs', 'session_id', sessionId)).map((set) => [set.seconds, set.reps])).toEqual([[30, null]]))
  })

  it('ritmi i harruar mbaron vetë, dhe numri i tij nuk shkon te stepper-i', async () => {
    await start()
    const user = userEvent.setup()
    await renderApp()
    await user.click(await screen.findByRole('button', { name: 'Rrit peshën me 2,5 kg' }))
    const before = screen.getByRole('button', { name: /^Shkruaj përsëritjet/ }).getAttribute('aria-label')
    await user.click(button('Ritmi'))
    pass(600)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ndal ritmin' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Shkruaj përsëritjet/ })).toHaveAttribute('aria-label', before!)
    expect(button('Ritmi')).toBeInTheDocument()
    expect(Object.keys(localStorage).filter((key) => key.startsWith('th:rhythm:'))).toEqual([])
  })
})
