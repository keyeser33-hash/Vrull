import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Rrëshqitësi i kohës te Trupi (V230a, V230b) me orë të ngrirë: e mërkurë 9 dhjetor, pas një stërvitjeje
// gjoksi të hënën në mbrëmje; programi është E hënë, E martë, E enjte, E premte në 18:00.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`body-scrub-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
vi.mock('@/lib/webgl', () => ({ webglAvailable: () => false }))

const slider = (name: string) => screen.getByRole('slider', { name })
const goTo = (name: string, stop: number) => fireEvent.change(slider(name), { target: { value: String(stop) } })
const row = (name: RegExp) => within(screen.getByRole('region', { name: /Muskujt|Muscles/ })).getByRole('button', { name })

describe('rrëshqitësi i kohës te Trupi', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T18:00:00') })
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
    const sessionId = await startWorkout(data.store)
    const [bench] = (await trainingSnapshot(data.store))!.plan.slots
    for (let number = 1; number <= 3; number++) await saveSet(data.store, { sessionId, slot: bench, setNumber: number, weightKg: 60, reps: 12 })
    await finishWorkout(data.store, sessionId)
    vi.setSystemTime(new Date('2026-12-09T12:00:00'))
  })
  afterEach(() => language.set('sq'))
  afterAll(() => vi.useRealTimers())

  async function renderPage(path = '/progresi/trupi') {
    const { BodyPage } = await import('./body')
    render(<RouterProvider router={createMemoryRouter([{ path: '/progresi/trupi', element: <BodyPage /> }], { initialEntries: [path] })} />)
  }

  it('gati për nesër: nga "Tani" te ora e stërvitjes së radhës; modeli, lista dhe fjalia ndjekin ndalesën', async () => {
    await renderPage()
    expect(await screen.findByText(/^Tani: \d+ nga 15 grupe gati$/)).toBeInTheDocument()
    expect(row(/^Gjoksi, /)).toHaveAccessibleName('Gjoksi, I lodhur')
    // E enjte 18:00: e mërkurë 12:00 + 30 orë, me ndalesa 6 orë.
    expect(slider('Koha deri te stërvitja e radhës')).toHaveAttribute('max', '5')
    goTo('Koha deri te stërvitja e radhës', 5)
    expect(slider('Koha deri te stërvitja e radhës')).toHaveAttribute('aria-valuetext', 'E enjte, 18:00, ndalesa 6 nga 6')
    expect(screen.getByText(/^E enjte, 18:00: \d+ nga 15 grupe gati$/)).toBeInTheDocument()
    expect(row(/^Gjoksi, /)).toHaveAccessibleName('Gjoksi, Pothuajse gati')
    expect(screen.getByText(/stërvitjes së radhës/)).toBeInTheDocument()

    fireEvent.click(row(/^Gjoksi, /))
    const sheet = screen.getByRole('dialog', { name: 'Gjoksi' })
    expect(sheet).toHaveTextContent('Rikuperimi · E enjte, 18:00')
    expect(sheet).not.toHaveTextContent('Stërvitja e fundit')
  })

  it('te një ndalesë e ardhme, "para …" në listë numërohet nga tani, jo nga çasti i ndalesës', async () => {
    await renderPage()
    await screen.findByText(/^Tani: /)
    expect(row(/^Gjoksi, /)).toHaveTextContent(/Para\s2\sditësh/)
    goTo('Koha deri te stërvitja e radhës', 5)
    expect(row(/^Gjoksi, /)).toHaveTextContent(/Para\s2\sditësh/)
  })

  it('te një ditë e kaluar e javës, fjalia dhe fleta thonë deri kur janë setet', async () => {
    await renderPage('/progresi/trupi?pamja=volumi')
    await screen.findByRole('region', { name: 'Muskujt' })
    expect(screen.getByText(/^7–13 dhjetor, setet e punës/)).toBeInTheDocument()
    goTo('Dita e javës', 1)
    expect(screen.getByText(/^7–8 dhjetor, setet e punës/)).toBeInTheDocument()
    goTo('Dita e javës', 0)
    expect(screen.getByText(/^7 dhjetor, setet e punës/)).toBeInTheDocument()
    fireEvent.click(row(/^Gjoksi, /))
    const sheet = screen.getByRole('dialog', { name: 'Gjoksi' })
    expect(sheet).toHaveTextContent(/Deri më 7 dhjetor/)
    expect(sheet).not.toHaveTextContent(/Këtë javë|Pjesët këtë javë/)
  })

  it('kur app-i kthehet në plan të parë, "Tani" dhe ndalesat llogariten nga ora e re', async () => {
    await renderPage()
    await screen.findByText(/^Tani: /)
    expect(slider('Koha deri te stërvitja e radhës')).toHaveAttribute('max', '5')
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    vi.setSystemTime(new Date('2026-12-09T19:00:00'))
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    // E mërkurë 19:00 → e enjte 18:00: 23 orë, me ndalesa 6 orë.
    await waitFor(() => expect(slider('Koha deri te stërvitja e radhës')).toHaveAttribute('max', '4'))
    visibility.mockRestore()
    vi.setSystemTime(new Date('2026-12-09T12:00:00'))
  })

  it('java që mbushet: hapet te sot; një ditë për ndalesë, dhe "Luaj javën" e mbush ditë pas dite', async () => {
    await renderPage('/progresi/trupi?pamja=volumi')
    const list = await screen.findByRole('region', { name: 'Muskujt' })
    expect(slider('Dita e javës')).toHaveAttribute('max', '2')
    expect(slider('Dita e javës')).toHaveAttribute('aria-valuetext', 'Sot, ndalesa 3 nga 3')
    expect(row(/^Gjoksi, /)).toHaveAccessibleName('Gjoksi, 3 sete')
    goTo('Dita e javës', 0)
    expect(slider('Dita e javës')).toHaveAttribute('aria-valuetext', 'E hënë, 7 dhjetor, ndalesa 1 nga 3')
    expect(list).toBeInTheDocument()

    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-12-09T12:00:00') })
    fireEvent.click(screen.getByRole('button', { name: 'Luaj javën' }))
    act(() => vi.advanceTimersByTime(550))
    expect(slider('Dita e javës')).toHaveAttribute('aria-valuetext', 'E martë, 8 dhjetor, ndalesa 2 nga 3')
    act(() => vi.advanceTimersByTime(600))
    expect(slider('Dita e javës')).toHaveAttribute('aria-valuetext', 'Sot, ndalesa 3 nga 3')
    expect(screen.getByRole('button', { name: 'Luaj javën' })).toBeInTheDocument()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T12:00:00') })
  })

  it('anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(await screen.findByText(/^Now: \d+ of 15 groups ready$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Weekly volume' }))
    expect(await screen.findByRole('button', { name: 'Play the week' })).toBeInTheDocument()
    expect(slider('Day of the week')).toHaveAttribute('aria-valuetext', 'Today, stop 3 of 3')
  })
})
