import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Progresi te Vala 25 (V218a, V220, V221a, V223), me store të vërtetë. 21.12.2026 është e hënë; hapat e parë u bënë më 1 dhjetor.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`progress-week-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, photos: { timeline: async () => [] }, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function renderPage() {
  const { ProgressPage } = await import('./progress')
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <ProgressPage /> },
      { path: '/sot/java', element: <h1>Java</h1> },
    ],
    { initialEntries: ['/progresi'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const at = (day: number, hour: number, minute = 0) => vi.setSystemTime(new Date(2026, 11, day, hour, minute))
const thisWeek = () => screen.findByRole('link', { name: /^Kjo javë|^This week/ })

describe('Progresi, Vala 25', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    at(21, 12)
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { saveMeasurement } = await import('@/data/progress')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(2026, 11, 1, 8, 0))
    await saveMeasurement(data.store, '2026-11-23', { weight_kg: 81, waist_cm: 85, arm_right_cm: 34, arm_left_cm: 33.5 })
    await saveMeasurement(data.store, '2026-12-14', { weight_kg: 80.4, waist_cm: 84, arm_right_cm: 34.5, arm_left_cm: 34.5, neck_cm: 39, thigh_left_cm: 57 })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  it('matjet: katër rreshta me anën tjetër poshtë; "Të gjitha matjet" hap të tjerat; "Shto matjen" nën grafikun', async () => {
    const user = userEvent.setup()
    await renderPage()
    const section = await screen.findByRole('region', { name: 'Pesha' })
    const arm = await within(section).findByRole('link', { name: /^Krahu/ })
    expect(arm).toHaveTextContent('ana tjetër 34,5 cm · +0,5 cm nga 23 nëntor')
    expect(within(section).queryByRole('link', { name: /^Qafa/ })).toBeNull()
    const links = within(section).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/progresi/weight_kg', '/progresi/matja', '/progresi/waist_cm', '/progresi/arm_right_cm', '/progresi/fotot'])
    await user.click(within(section).getByRole('button', { name: 'Të gjitha matjet' }))
    expect(within(section).getAllByRole('link').map((link) => link.getAttribute('href')).slice(4, -1)).toEqual([
      '/progresi/neck_cm',
      '/progresi/arm_left_cm',
      '/progresi/thigh_left_cm',
    ])
  })

  it('"Shto peshën" hap fletën e peshës dhe ruan peshën e sotme', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    const section = await screen.findByRole('region', { name: 'Pesha' })
    expect(within(section).getByText('kg · pesha e fundit')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Shto peshën' }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha sot' })
    await user.click(within(sheet).getByRole('button', { name: /^Rrit peshën/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect((await data.store.where('body_measurements', 'date', '2026-12-21'))[0]).toMatchObject({ weight_kg: 80.9 })
  })

  it('"Ruaj" pa e prekur peshën e vjetër nuk e mbyll fletën: e thotë dhe ofron "Njësoj"; edhe në anglisht', async () => {
    at(23, 12)
    const user = userEvent.setup()
    const router = await renderPage()
    const section = await screen.findByRole('region', { name: 'Pesha' })
    await user.click(within(section).getByRole('button', { name: 'Shto peshën' }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha sot' })
    // Te Progresi fleta nuk thotë ku është historia.
    expect(sheet).not.toHaveTextContent('te Progresi')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(router.state.location.search).not.toBe('')
    expect(within(sheet).getByRole('alert')).toHaveTextContent(/Sot s’është ruajtur ende asgjë\. Njësoj si herën e fundit, 80,9\skg\?/)
    act(() => language.set('en'))
    expect(within(sheet).getByRole('alert')).toHaveTextContent(/Nothing is saved for today yet\. Same as last time, 80\.9\skg\?/)
    act(() => language.set('sq'))
    expect(await data.store.where('body_measurements', 'date', '2026-12-23')).toEqual([])
    // Roja e prekjes së dyfishtë: butonat e pyetjes presin gjysmë sekonde.
    await new Promise((resolve) => setTimeout(resolve, 600))
    await user.click(within(sheet).getByRole('button', { name: 'Njësoj' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect((await data.store.where('body_measurements', 'date', '2026-12-23'))[0]).toMatchObject({ weight_kg: 80.9 })
    // Me peshën e sotme të ruajtur, "Ruaj" pa ndryshim e mbyll fletën si më parë.
    await user.click(within(section).getByRole('button', { name: 'Shto peshën' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Pesha sot' })).getByRole('button', { name: 'Ruaj' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('"Kjo javë" kërkon vetëm çfarë arrihet ende, në të dyja gjuhët', async () => {
    for (const [day, hour, expected] of [
      [21, 12, 'Hapi i radhës: edhe 4 stërvitje, 5 ditë ushqimi dhe 5 ditë uji për "Javën e plotë".'],
      [23, 12, 'Hapi i radhës: edhe 4 stërvitje, 5 ditë ushqimi dhe 5 ditë uji për "Javën e plotë".'],
      // E premte: 3 ditë; bashkë me ditën rezervë mjaftojnë 3 stërvitje, ushqimi dhe uji jo.
      [25, 12, 'Arrihet ende: stërvitja, edhe 3.'],
      [27, 12, 'Java e re nis të hënën.'],
    ] as const) {
      at(day, hour)
      await renderPage()
      expect(await thisWeek()).toHaveTextContent(expected)
      cleanup()
    }
    // E enjte: stërvitja ende arrihet (4 ditë), ushqimi dhe uji jo (4 ditë për 5).
    at(24, 12)
    language.set('en')
    await renderPage()
    expect(await thisWeek()).toHaveTextContent('Still within reach: workouts, 4 more.')
    // Pas mesnate të së dielës java e re nis e plotë.
    cleanup()
    language.set('sq')
    at(28, 0, 30)
    await renderPage()
    expect(await thisWeek()).toHaveTextContent('edhe 4 stërvitje, 5 ditë ushqimi dhe 5 ditë uji')
  })

  it('e diela 20:30: karta e javës së mbyllur zë vendin e "Kjo javë"', async () => {
    at(27, 20, 30)
    await renderPage()
    const card = await screen.findByRole('link', { name: /21–27 dhjetor/ })
    expect(card).toHaveAttribute('href', '/progresi/java/2026-12-21')
    expect(screen.queryByRole('link', { name: /^Kjo javë/ })).toBeNull()
    expect(screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/progresi/java/'))).toHaveLength(1)
  })
})
