import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Fillimi i stërvitjes (V2-E3-30; bordi "Sot · Fillimi i stërvitjes"): butoni që punon, "Po përgatis
// seancën" pas 3 s, dhe fleta "Njoftimi i pushimit" para kërkesës së parë për lejen.
const data = vi.hoisted(() => ({
  store: null as unknown as LocalStore,
  prompt: false,
  prepare: vi.fn<() => Promise<void>>(async () => {}),
}))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
vi.mock('@/lib/rest-alarm', () => ({ prepareRestNotifications: () => data.prepare(), restNotificationsPrompt: async () => data.prompt }))

const NOW = new Date(2026, 10, 16, 10, 0)

async function renderStart(entries = ['/']) {
  const { useStartWorkout } = await import('./start-workout')
  function Start() {
    const starter = useStartWorkout()
    const location = useLocation()
    return (
      <>
        <span data-testid="at">{location.pathname + location.search}</span>
        <Button variant="primary" size="lg" {...starter.buttonProps}>
          {starter.label('Fillo stërvitjen')}
        </Button>
        <Button variant="outline" size="lg" onClick={() => void starter.start(async () => {})}>
          Po, tani
        </Button>
        {starter.sheet}
      </>
    )
  }
  const router = createMemoryRouter(
    [
      { path: '/', element: <Start /> },
      { path: '/seanca', element: <h1>Seanca</h1> },
      { path: '/progresi', element: <h1>Progresi</h1> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Fillimi i stërvitjes', () => {
  beforeEach(async () => {
    data.prompt = false
    data.prepare = vi.fn(async () => {})
    const { createDatabase } = await import('@/data/db')
    const { createLocalStore } = await import('@/data/store')
    const { completeOnboarding } = await import('@/data/profile')
    data.store = createLocalStore(createDatabase(`start-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => NOW })
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => NOW)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    language.set('sq')
  })

  it('gjatë fillimit butoni nuk zbehet: rrethi që rrotullohet, "Po fillon" me aria-busy, pas 3 s "Po përgatis seancën"', async () => {
    let release = () => {}
    data.prepare = vi.fn(() => new Promise<void>((resolve) => (release = resolve)))
    const router = await renderStart()
    const idle = await screen.findByRole('button', { name: 'Fillo stërvitjen' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    fireEvent.click(idle)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    const button = screen.getByRole('button', { name: 'Po fillon' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toBeEnabled()
    expect(button.querySelector('svg')).toHaveClass('motion-safe:animate-spin')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2900)
    })
    expect(screen.getByRole('button', { name: 'Po fillon' })).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(screen.getByRole('button', { name: 'Po përgatis seancën' })).toHaveAttribute('aria-busy', 'true')
    vi.useRealTimers()
    await act(async () => release())
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
  })

  it('anglisht: "Starting" dhe "Preparing the session"', async () => {
    language.set('en')
    data.prepare = vi.fn(() => new Promise<void>(() => {}))
    await renderStart()
    const idle = await screen.findByRole('button', { name: 'Fillo stërvitjen' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    fireEvent.click(idle)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(screen.getByRole('button', { name: 'Starting' })).toHaveAttribute('aria-busy', 'true')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    expect(screen.getByRole('button', { name: 'Preparing the session' })).toBeInTheDocument()
  })

  it('dy prekje njëra pas tjetrës, para se butoni të vizatohet si i zënë: një seancë e vetme (V217)', async () => {
    const router = await renderStart()
    const button = await screen.findByRole('button', { name: 'Fillo stërvitjen' })
    act(() => {
      button.click()
      button.click()
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(await data.store.all('workout_sessions')).toHaveLength(1)
    expect(data.prepare).toHaveBeenCalledTimes(1)
  })

  it('pa pyetje nga telefoni: nis drejt, pa fletë', async () => {
    const user = userEvent.setup()
    const router = await renderStart()
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(data.prepare).toHaveBeenCalledTimes(1)
  })

  it('para kërkesës së parë: fleta "Njoftimi i pushimit"; "Lejo njoftimet" ruan zgjedhjen, kërkon lejen dhe nis', async () => {
    data.prompt = true
    const user = userEvent.setup()
    const router = await renderStart()
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    const sheet = await screen.findByRole('dialog', { name: 'Njoftimi i pushimit' })
    expect(sheet).toHaveTextContent('Vrull të tregon kur mbaron pushimi mes seteve, edhe me ekran të kyçur.')
    expect(router.state.location.search).toBe('?njoftimi=1')
    expect(data.prepare).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Lejo njoftimet' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(data.prepare).toHaveBeenCalledTimes(1)
    expect(await data.store.readDevice('rest-notify-choice')).toBe('allowed')
    // Mbrapa nga seanca nuk e kthen fletën: hyrja e fletës u zëvendësua.
    await act(async () => router.navigate(-1))
    expect(router.state.location.search).toBe('')
  })

  it('"Jo tani, fillo pa to": nis pa kërkuar lejen, dhe fleta nuk del më', async () => {
    data.prompt = true
    const user = userEvent.setup()
    const router = await renderStart()
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Jo tani, fillo pa to' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(data.prepare).not.toHaveBeenCalled()
    expect(await data.store.readDevice('rest-notify-choice')).toBe('declined')
    await act(async () => router.navigate('/'))
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(data.prepare).not.toHaveBeenCalled()
  })

  it('"Po, tani" me Sot si hyrje e parë: fleta hap hyrjen e vet dhe "Mbyll" kthen te Sot', async () => {
    data.prompt = true
    for (const entries of [['/'], ['/progresi', '/']]) {
      const user = userEvent.setup()
      const router = await renderStart(entries)
      await user.click(await screen.findByRole('button', { name: 'Po, tani' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Mbyll' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(router.state.location.pathname + router.state.location.search).toBe('/')
      cleanup()
    }
  })

  it('mbyllja e fletës nuk nis stërvitjen dhe nuk ruan zgjedhje; anglisht', async () => {
    language.set('en')
    data.prompt = true
    const user = userEvent.setup()
    const router = await renderStart()
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    const sheet = await screen.findByRole('dialog', { name: 'Rest notification' })
    expect(within(sheet).getByRole('button', { name: 'Allow notifications' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/')
    expect(await data.store.readDevice('rest-notify-choice')).toBeUndefined()
  })

  it('dy nisës në një ekran: fleta e mbyllur e të parit nuk del përsëri kur preket i dyti', async () => {
    data.prompt = true
    const user = userEvent.setup()
    const { useStartWorkout } = await import('./start-workout')
    function Start({ name }: { name: string }) {
      const starter = useStartWorkout()
      return (
        <>
          <Button variant="primary" {...starter.buttonProps}>{name}</Button>
          {starter.sheet}
        </>
      )
    }
    const router = createMemoryRouter([{ path: '/', element: <><Start name="I pari" /><Start name="I dyti" /></> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    await user.click(screen.getByRole('button', { name: 'I pari' }))
    await screen.findByRole('dialog')
    await router.navigate(-1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'I dyti' }))
    await screen.findByRole('dialog')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('fleta e mbyllur me butonin mbrapa gjatë fillimit: seanca hapet mbi Sot, jo në vend të ekranit para tij', async () => {
    const user = userEvent.setup()
    const { useStartWorkout } = await import('./start-workout')
    let finish = () => {}
    function Start() {
      const starter = useStartWorkout()
      return (
        <>
          <span data-testid="search">{useLocation().search}</span>
          <Button variant="primary" onClick={() => void starter.start(() => new Promise<void>((resolve) => (finish = resolve)))}>
            Fillo kështu
          </Button>
        </>
      )
    }
    const router = createMemoryRouter(
      [
        { path: '/', element: <Start /> },
        { path: '/seanca', element: <h1>Seanca</h1> },
      ],
      { initialEntries: ['/', '/?pershtate=1'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    await user.click(screen.getByRole('button', { name: 'Fillo kështu' }))
    await waitFor(async () => expect((await data.store.all('workout_sessions')).length).toBe(1))
    await router.navigate(-1)
    await waitFor(() => expect(screen.getByTestId('search')).toBeEmptyDOMElement())
    finish()
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
