import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Setet për muskul ndër javë (V244) me store të vërtetë: rreshti i muskulit te Progresi hap fletën me 12 javë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`muscle-weeks-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function renderPage() {
  const { TrainingExtras } = await import('./progress-volume')
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <TrainingExtras /> },
      { path: '/progresi/trupi', element: <h1>Trupi</h1> },
    ],
    { initialEntries: ['/progresi'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('12 javët e një muskuli', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T18:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
    const sessionId = await startWorkout(data.store)
    const [bench] = (await trainingSnapshot(data.store))!.plan.slots
    for (let number = 1; number <= 3; number++) await saveSet(data.store, { sessionId, slot: bench, setNumber: number, weightKg: 60, reps: 12 })
    await finishWorkout(data.store, sessionId)
    vi.setSystemTime(new Date('2026-12-16T18:00:00'))
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => act(() => language.set('sq')))

  it('prekja e muskulit hap fletën te adresa, me 12 shtylla, fjalinë dhe fazën', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await user.click(await screen.findByRole('button', { name: /^Gjoksi: 12 javët e fundit/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Gjoksi' })
    expect(router.state.location.search).toBe('?javet=gjoksi')
    const chart = await within(sheet).findByRole('list', { name: 'Gjoksi: sete për javë' })
    expect(within(chart).getAllByRole('listitem')).toHaveLength(12)
    expect(within(chart).getByRole('listitem', { name: 'Java e 7 dhjetor: 3 sete' })).toBeInTheDocument()
    expect(within(chart).getByRole('listitem', { name: 'Java e tanishme, e papërfunduar: 0 sete' })).toBeInTheDocument()
    expect(within(sheet).getByText('Gjoksi: nën objektiv në 1 nga 1 javë')).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Shih te trupi' })).toHaveAttribute('href', '/progresi/trupi?pamja=volumi&muskuli=gjoksi')

    act(() => language.set('en'))
    expect(within(sheet).getByText('Chest: below target in 1 of 1 week')).toBeInTheDocument()
    expect(within(sheet).getByRole('list', { name: 'Chest: sets per week' })).toBeInTheDocument()

    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
