import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { at, trainedWeeks, USER } from './week-test-setup'

// Qëllimet e javës (V43, SPEC §0.3c, bordi "Qëllimet"; /sot/java): e diela 8 nëntor 2026, java 2–8
// nëntor me 3 nga 4 stërvitje (e diela është sot), 400 kcal sot dhe pa ujë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 10, 0) }))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function freshStore() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = at(8, 11)
  data.store = createLocalStore(createDatabase(`week-goals-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  return { store: data.store, setClock: (date: Date) => (data.clock = date) }
}

async function renderGoals() {
  const { WeekGoalsPage } = await import('./week-goals')
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/sot/java', element: <WeekGoalsPage /> },
    ],
    { initialEntries: ['/', '/sot/java'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const region = (name: string) => screen.getByRole('region', { name })

describe('Qëllimet e javës', () => {
  afterEach(() => act(() => language.set('sq')))

  it('ditët e çdo qëllimi, rregulli, dita rezervë dhe vargu; edhe në anglisht', async () => {
    await trainedWeeks(await freshStore())
    await renderGoals()
    expect(await screen.findByText('Kjo javë · 2–8 nëntor · Faza 1')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/Java [0-9]/)
    expect(screen.getByRole('heading', { level: 1, name: 'Qëllimet e javës' })).toBeInTheDocument()

    const training = region('Stërvitja')
    expect(training).toHaveTextContent('3 nga 4')
    expect(within(training).getByRole('img', { name: 'E hënë e bërë, e martë e bërë, e mërkurë pushim, e enjte e bërë, e premte pushim, e shtunë pushim, e diel sot' })).toHaveTextContent(
      '4 stërvitjet e programit',
    )

    const food = region('Ushqimi')
    expect(food).toHaveTextContent('0 nga 5 ditë')
    expect(within(food).getByRole('img', { name: /^E hënë nën kufi, 0%, .*, e diel sot, \d+% deri tani$/ })).toHaveTextContent('5 ditë nga 7')
    expect(within(food).getByText(/^Dita numërohet kur regjistron të paktën 60% të kalorive të saj\. Sot: \d+%\.$/)).toBeInTheDocument()
    // Uji: objektivi i peshës 80 kg, 3,25 L në ditë stërvitjeje dhe 2,75 L në pushim.
    expect(within(region('Uji')).getByText(/^Dita numërohet kur arrin objektivin e saj: 3,25 L në ditë stërvitjeje, 2,75 L në pushim\. Sot: 0%\.$/)).toBeInTheDocument()

    const spare = screen.getByRole('complementary', { name: 'Dita rezervë · e lirë' })
    expect(spare).toHaveTextContent(/^Dita rezervë · e lirëPo të mbyllej java sot, ajo do ta plotësonte qëllimin e stërvitjes\./)
    expect(screen.getByRole('complementary', { name: 'Vargu: 2 javë' })).toHaveTextContent('Javë rresht me qëllimin e stërvitjes.')

    act(() => language.set('en'))
    expect(screen.getByRole('heading', { level: 1, name: 'Weekly goals' })).toBeInTheDocument()
    expect(screen.getByText('This week · 2–8 Nov · Phase 1')).toBeInTheDocument()
    expect(within(region('Workouts')).getByRole('img', { name: 'Monday done, Tuesday done, Wednesday rest day, Thursday done, Friday rest day, Saturday rest day, Sunday today' })).toHaveTextContent(
      '4 programme workouts',
    )
    expect(region('Food')).toHaveTextContent('0 of 5 days')
    expect(within(region('Food')).queryByText(/3\.25 L/)).toBeNull()
    expect(screen.getByText(/3\.25 L on training days, 2\.75 L on rest days/)).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Spare day · free' })).toHaveTextContent('If the week ended today, it would complete your training goal.')
    expect(screen.getByRole('complementary', { name: 'Streak: 2 weeks' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[ëç]/)
  })

  it('dita rezervë pa asnjë stërvitje: s\'premton javën dhe nuk thotë "0 nga 0"', async () => {
    const { completeOnboarding } = await import('@/data/profile')
    // E enjte 24.12 (hënë, martë, premte: mbetet një ditë) dhe e diel 27.12 (nuk mbetet asnjë).
    for (const [day, target] of [[24, 1], [27, 0]]) {
      const context = await freshStore()
      context.setClock(at(day, 12, 21))
      await completeOnboarding(context.store, { weightKg: 80, trainingDays: [1, 2, 5], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => at(day, 12, 21))
      await renderGoals()
      expect(await screen.findByRole('region', { name: 'Stërvitja' })).toHaveTextContent(target === 0 ? 'pa stërvitje' : '0 nga 1')
      if (target === 0) expect(screen.getByRole('region', { name: 'Stërvitja' })).not.toHaveTextContent(/0/)
      const spare = screen.getByRole('complementary', { name: 'Dita rezervë · e lirë' })
      expect(spare).toHaveTextContent(/^Dita rezervë · e lirëNjë për fazë\./)
      expect(spare).not.toHaveTextContent(/0 nga|do ta plotësonte/)
      act(() => language.set('en'))
      expect(screen.getByRole('complementary', { name: 'Spare day · free' })).toHaveTextContent(/^Spare day · freeOne per phase\./)
      act(() => language.set('sq'))
      cleanup()
    }
  })

  it('pa program aktiv edhe të lirat numërohen, dhe rregulli nuk flet për programin (V231c); anglisht', async () => {
    const context = await freshStore()
    await trainedWeeks(context)
    const { closeBefore, startFreeSession } = await import('@/data/free-session')
    const [settings] = await context.store.all('user_settings')
    await context.store.put('user_settings', { id: settings.id, active_program_id: null })
    // E hënë 9 nëntor, java pas programit: një e lirë me një set.
    context.setClock(at(9, 11, 9))
    const sessionId = await startFreeSession(context.store)
    const [exercise] = await context.store.all('exercises')
    await context.store.put('set_logs', { session_id: sessionId, exercise_id: exercise.id, slot_id: null, position: 0, set_number: 1, weight_kg: 30, reps: 10, seconds: null, rir: null, is_warmup: false, technique: 'none', segments: [], logged_at: at(9, 11, 9).toISOString() })
    await closeBefore(context.store, sessionId)
    await renderGoals()
    const training = await screen.findByRole('region', { name: 'Stërvitja' })
    expect(training).toHaveTextContent('1 nga 4')
    expect(within(training).getByRole('img')).toHaveTextContent(/^4 stërvitje(?!t)/)
    act(() => language.set('en'))
    expect(within(region('Workouts')).getByRole('img')).toHaveTextContent(/^4 workouts/)
  })

  it('"Sot" kthehet aty nga erdhi përdoruesi', async () => {
    await trainedWeeks(await freshStore())
    const router = await renderGoals()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Mbrapa te Sot' }))
    expect(router.state.location.pathname).toBe('/')
  })
})
