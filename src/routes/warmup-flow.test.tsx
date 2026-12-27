import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { useKeepAwake } from '@/lib/keep-awake'
import { SAMPLE_PROFILE, type TestClock } from './programme-test-setup'
import { stretchPulse } from './session-motion'

// Ngrohja me hapa (V229): lista nga plani i seancës së hapur, heqja, numërimi me orë të imituar, dhimbja, mbrapa.
const NOW = new Date(2026, 8, 6, 17, 30)
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date(2026, 8, 6, 17, 30) } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  data.store = createLocalStore(createDatabase(`warmup-flow-${crypto.randomUUID()}`), { userId: () => 'u', now: () => data.clock.date })
  return { store: data.store, photos: { timeline: async () => [] }, useLocalQuery: useLocalQueryFor(data.store) }
})
vi.mock('./session-motion', async (original) => ({ ...(await original<typeof import('./session-motion')>()), stretchPulse: vi.fn(async () => {}) }))
vi.mock('@/lib/keep-awake', () => ({ useKeepAwake: vi.fn() }))

let sessionId = ''
/** Stërvitja 1 (gjoks, triceps, pulpa), e nisur dhe pa asnjë set. */
async function openWorkout() {
  if (sessionId) return
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { startWorkout } = await import('@/data/training')
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock.date)
  sessionId = await startWorkout(data.store)
}

async function open(path = `/ngrohja?seanca=${sessionId}`) {
  const { WarmupFlowPage } = await import('./warmup-flow')
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/seanca', element: <h1>Seanca</h1> },
      { path: '/ngrohja', element: <WarmupFlowPage /> },
    ],
    { initialEntries: ['/seanca', path], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const user = userEvent.setup()
const list = async () => within(await screen.findByRole('list', { name: 'Lëvizjet e ngrohjes' })).getAllByRole('listitem')
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))

describe('Ngrohja me hapa', () => {
  beforeAll(openWorkout)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW })
    vi.mocked(stretchPulse).mockClear()
  })
  afterEach(async () => {
    cleanup()
    vi.useRealTimers()
    await act(() => language.set('sq'))
  })

  it('lista vjen nga plani i seancës, me lëvizjen e lehtë të parën dhe burimin', async () => {
    await open()
    const rows = await list()
    expect(rows[0]).toHaveTextContent('Lëvizje e lehtë3 minuta')
    expect(rows.length).toBeGreaterThanOrEqual(5)
    expect(rows.map((row) => row.textContent).join()).toMatch(/Gjoksi/)
    expect(rows.map((row) => row.textContent).join()).toMatch(/Tricepsi/)
    expect(screen.getByText(/^Para stërvitjes · rreth \d min$/)).toBeInTheDocument()
    expect(screen.getByText(/79% të matjeve/)).toBeInTheDocument()
    const toggle = within(rows[1]).getByRole('button', { expanded: false })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  it('anglisht, pa seancë: gjithë trupi, 6 lëvizje', async () => {
    act(() => language.set('en'))
    await open('/ngrohja')
    expect(await screen.findByText('Whole body · about 6 min')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Warm-up moves' })).getAllByRole('listitem')).toHaveLength(7)
    await user.click(screen.getAllByRole('button', { name: /^Remove / })[0])
    expect(screen.getByText('Whole body · about 6 min')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Restore the full list' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(within(await screen.findByRole('dialog')).getByRole('heading', { name: 'Easy movement' })).toBeInTheDocument()
  })

  it('numërimi: 3 minuta lehtë, pastaj 30 sekonda secila, "Kaloje", ndalimi dhe fundi pa ruajtje', async () => {
    const router = await open('/ngrohja')
    await list()
    const before = (await data.store.all('set_logs')).length
    await user.click(screen.getByRole('button', { name: 'Nis' }))
    const dialog = await screen.findByRole('dialog')
    expect(router.state.location.search).toContain('hapi=1')
    expect(useKeepAwake).toHaveBeenLastCalledWith(true)
    const view = within(dialog)
    expect(view.getByText('1 nga 7')).toBeInTheDocument()
    pass(5)
    expect(view.getByRole('timer')).toHaveTextContent('3:00')
    pass(180)
    expect(view.getByText('2 nga 7')).toBeInTheDocument()
    expect(stretchPulse).toHaveBeenCalledTimes(1)
    pass(5)
    expect(view.getByRole('timer')).toHaveTextContent('30')
    // Dy fotot ndërrohen vetë.
    const frames = () => dialog.querySelector('[data-frame]')!.getAttribute('data-frame')
    const first = frames()
    pass(1)
    expect(frames()).not.toBe(first)
    await user.click(view.getByRole('button', { name: 'Ndalo' }))
    pass(20)
    expect(view.getByRole('timer')).toHaveTextContent('29')
    await user.click(view.getByRole('button', { name: 'Vazhdo' }))
    for (let skip = view.queryByRole('button', { name: 'Kaloje' }); skip; skip = view.queryByRole('button', { name: 'Kaloje' })) await user.click(skip)
    expect(view.getByRole('heading', { name: 'Ngrohja mbaroi' })).toBeInTheDocument()
    // Pa seancë nuk ka sete që presin.
    expect(view.queryByText('Vazhdo me setet e para.')).toBeNull()
    expect((await data.store.all('set_logs')).length).toBe(before)
    await user.click(view.getByRole('button', { name: 'Gati' }))
    expect(await screen.findByRole('heading', { name: 'Seanca' })).toBeInTheDocument()
  })

  it('nga seanca, fundi thotë të vazhdosh me setet', async () => {
    await open()
    await list()
    await user.click(screen.getByRole('button', { name: 'Nis' }))
    const view = within(await screen.findByRole('dialog'))
    for (let skip = view.queryByRole('button', { name: 'Kaloje' }); skip; skip = view.queryByRole('button', { name: 'Kaloje' })) await user.click(skip)
    expect(view.getByText('Vazhdo me setet e para.')).toBeInTheDocument()
  })

  it('mbrapa gjatë numërimit pyet; "Dil" mbetet te lista', async () => {
    const router = await open()
    await list()
    await user.click(screen.getByRole('button', { name: 'Nis' }))
    await screen.findByRole('dialog')
    pass(20)
    await act(() => router.navigate(-1))
    const sheet = await screen.findByRole('dialog', { name: 'Të ndalet ngrohja?' })
    await user.click(within(sheet).getByRole('button', { name: 'Dil' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await list()).not.toHaveLength(0)
  })

  it('kur dhemb supi, lëvizjet e supit nuk dalin', async () => {
    const { rememberAvoid } = await import('@/data/session-adapt')
    await rememberAvoid(data.store, ['shoulder'])
    await open('/ngrohja')
    const rows = await list()
    expect(rows.map((row) => row.textContent).join()).not.toMatch(/Arm Circles|Dynamic Chest|Shoulder Circles/)
    expect(screen.getByText(/Pa lëvizjet që ngarkojnë vendin që dhemb: supi/)).toBeInTheDocument()
    await rememberAvoid(data.store, [])
  })
})
