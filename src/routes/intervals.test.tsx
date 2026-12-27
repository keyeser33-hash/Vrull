import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { intervalSignal } from '@/lib/interval-signals'
import { useKeepAwake } from '@/lib/keep-awake'
import { SAMPLE_PROFILE } from './programme-test-setup'

// Intervalet (V235): zgjedhja, numërimi me orë të imituar, mbrapa, dalja dhe rikthimi, fundi dhe shënimi.
const NOW = new Date(2026, 8, 6, 18, 0)
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  data.store = createLocalStore(createDatabase(`intervals-page-${crypto.randomUUID()}`), { userId: () => 'u', now: () => new Date(2026, 8, 6, 18, 0) })
  return { store: data.store, useLocalQuery: useLocalQueryFor(data.store) }
})
vi.mock('@/lib/interval-signals', () => ({ intervalSignal: vi.fn(), unlockSound: vi.fn() }))
vi.mock('@/lib/keep-awake', () => ({ useKeepAwake: vi.fn() }))

async function open(path = '/kardio/intervale') {
  const { IntervalsPage } = await import('./intervals')
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/kardio/intervale', element: <IntervalsPage /> },
    ],
    { initialEntries: ['/', path], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
/** Sekondë pas sekonde, që çdo goditje të vizatohet si te telefoni. */
async function pass(seconds: number) {
  for (let second = 0; second < seconds; second++) await act(() => vi.advanceTimersByTimeAsync(1000))
}
const timer = () => screen.getByRole('timer')
const signals = () => vi.mocked(intervalSignal).mock.calls.map(([name]) => name)
const start = async (name?: RegExp) => {
  if (name) await user.click(await screen.findByRole('radio', { name }))
  await user.click(await screen.findByRole('button', { name: 'Nis' }))
  await screen.findByRole('timer')
}
const run = async () => (await import('@/data/intervals')).readRun(data.store)
const entries = async () => (await import('@/data/cardio')).cardioDay(data.store, '2026-09-06')

beforeAll(async () => {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => NOW)
})
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW })
  await import('@/data/app-data')
  const { writeRun, writeLastProtocol } = await import('@/data/intervals')
  await writeRun(data.store, null)
  await writeLastProtocol(data.store, 'tabata')
  for (const entry of await entries()) await data.store.remove('cardio_logs', entry.id)
  vi.mocked(intervalSignal).mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  language.set('sq')
})

describe('intervalet', () => {
  it('katër zgjedhje me kohën e tyre; "Të miat" ndryshohet dhe mbahet mend', async () => {
    await open()
    const cards = await screen.findAllByRole('radio')
    expect(cards).toHaveLength(4)
    expect(cards[0]).toHaveTextContent('8 × 20 s punë, 10 s pushim · 3 min 50 s')
    expect(cards[2]).toHaveTextContent('4 × 4 min punë, 3 min lehtë · 25 min')
    await user.click(cards[3])
    await user.click(screen.getByRole('button', { name: 'Puna: më shumë' }))
    expect(screen.getByRole('textbox', { name: 'Puna' })).toHaveValue('45')
    cleanup()
    await open()
    await user.click((await screen.findAllByRole('radio'))[3])
    expect(screen.getByRole('textbox', { name: 'Puna' })).toHaveValue('45')
  })

  it('numëron sipas fazave, me fjalën, sinjalet te 3, 2, 1 dhe ekranin ndezur', async () => {
    await open()
    await start()
    expect(timer()).toHaveTextContent('5')
    expect(screen.getByRole('status')).toHaveTextContent('Gati')
    expect(useKeepAwake).toHaveBeenLastCalledWith(true)
    await pass(5)
    expect(screen.getByRole('status')).toHaveTextContent('Punë, Hera 1 nga 8')
    expect(timer()).toHaveTextContent('20')
    expect(signals()).toEqual(['count', 'count', 'count', 'go'])
    await pass(20)
    expect(screen.getByRole('status')).toHaveTextContent('Pushim')
    expect(signals().slice(-4)).toEqual(['count', 'count', 'count', 'change'])
  })

  it('pauza ndal orën dhe kalimi i fazës shkon te tjetra', async () => {
    await open()
    await start()
    await pass(10)
    await user.click(screen.getByRole('button', { name: 'Pauzë' }))
    await pass(60)
    expect(timer()).toHaveTextContent('15')
    expect(useKeepAwake).toHaveBeenLastCalledWith(false)
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Kaloje fazën' }))
    expect(screen.getByRole('status')).toHaveTextContent('Pushim')
  })

  it('dalja me kronometrin të ndalur: teksti e thotë, ai mbetet i ndalur dhe "Vazhdo" e nis (V262e)', async () => {
    const router = await open()
    await start()
    await pass(5)
    await user.click(screen.getByRole('button', { name: 'Pauzë' }))
    await user.click(screen.getByRole('button', { name: 'Ndalo ose dil' }))
    let sheet = screen.getByRole('dialog', { name: 'Intervalet nuk kanë mbaruar' })
    expect(sheet).toHaveTextContent('Kronometri është i ndalur dhe mbetet i ndalur kur del.')
    expect(sheet).not.toHaveTextContent('ora vazhdon')
    act(() => language.set('en'))
    expect(sheet).toHaveTextContent('The timer is paused and stays paused when you leave.')
    expect(within(sheet).getByRole('button', { name: 'Leave' })).toBeInTheDocument()
    act(() => language.set('sq'))
    await user.click(within(sheet).getByRole('button', { name: 'Vazhdo' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await run())!.pausedAt).toBeNull()
    expect(screen.getByRole('button', { name: 'Pauzë' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Pauzë' }))
    await user.click(screen.getByRole('button', { name: 'Ndalo ose dil' }))
    sheet = screen.getByRole('dialog', { name: 'Intervalet nuk kanë mbaruar' })
    await user.click(within(sheet).getByRole('button', { name: 'Dil' }))
    expect(router.state.location.pathname).toBe('/')
    expect((await run())!.pausedAt).not.toBeNull()
  })

  it('mbrapa pyet; dalja pa ndalur e lë orën të ecë dhe rikthimi gjen fazën', async () => {
    const router = await open()
    await start()
    await pass(2)
    await act(() => router.navigate(-1))
    const sheet = await screen.findByRole('dialog', { name: 'Intervalet nuk kanë mbaruar' })
    await user.click(within(sheet).getByRole('button', { name: 'Dil pa i ndalur' }))
    expect(await screen.findByRole('heading', { name: 'Sot' })).toBeInTheDocument()
    vi.setSystemTime(new Date(NOW.getTime() + 26_000))
    vi.mocked(intervalSignal).mockClear()
    await act(() => router.navigate('/kardio/intervale'))
    expect(await screen.findByRole('timer')).toHaveTextContent('9')
    expect(screen.getByRole('status')).toHaveTextContent('Pushim')
    expect(signals()).toEqual([])
  })

  it('pas një mbylljeje të gjatë del fundi dhe shënohet si kardio e fortë', async () => {
    await open()
    await start(/4 × 4/)
    cleanup()
    vi.setSystemTime(new Date(NOW.getTime() + 3600_000))
    await open()
    expect(await screen.findByRole('heading', { name: 'Mbaroi' })).toBeInTheDocument()
    expect(screen.getByText('25 min të bëra')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Biçikletë' }))
    await user.click(screen.getByRole('button', { name: 'Shënoje si kardio të fortë' }))
    await vi.waitFor(async () => expect(await entries()).toMatchObject([{ kind: 'cycle', minutes: 25, intensity: 'vigorous' }]))
    await vi.waitFor(async () => expect(await run()).toBeNull())
  })

  it('"Ndalo" në mes ofron minutat e bëra; nën gjysmë minute s\'ka shënim', async () => {
    const router = await open()
    await start(/30\/30/)
    await pass(5 + 90)
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', { name: 'Ndalo intervalet' }))
    expect(await screen.findByRole('heading', { name: 'U ndal' })).toBeInTheDocument()
    expect(screen.getByText('2 min të bëra')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mos e shënoje' }))
    await start()
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', { name: 'Ndalo intervalet' }))
    expect(await screen.findByText('Më pak se gjysmë minute: nuk ka çfarë të shënohet.')).toBeInTheDocument()
    expect(await entries()).toEqual([])
  })

  it('një numërim i vjetër pa asgjë për t\'u shënuar nuk e zë faqen: del zgjedhja', async () => {
    const { writeRun } = await import('@/data/intervals')
    const { PRESETS, startRun, stopRun } = await import('@/program/intervals')
    await writeRun(data.store, stopRun(startRun('tabata', PRESETS.tabata, NOW.getTime()), NOW.getTime()))
    await open()
    expect(await screen.findByRole('button', { name: 'Nis' })).toBeInTheDocument()
    expect(await run()).toBeNull()
  })

  it('në anglisht', async () => {
    language.set('en')
    await open()
    await user.click(await screen.findByRole('button', { name: 'Start' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Get ready')
    expect(screen.getByRole('button', { name: 'Skip phase' })).toBeInTheDocument()
  })
})
