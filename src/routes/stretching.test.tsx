import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { useKeepAwake } from '@/lib/keep-awake'
import { SAMPLE_PROFILE, type TestClock } from './programme-test-setup'
import { stretchPulse } from './session-motion'

// Shtrirja (V191): lista nga seanca, heqja, numërimi me orë të imituar, mbrapa, sfondi dhe ruajtja, me store të vërtetë.
const NOW = new Date(2026, 8, 6, 18, 40)
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date(2026, 8, 6, 17, 30) } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  data.store = createLocalStore(createDatabase(`stretching-page-${crypto.randomUUID()}`), { userId: () => 'u', now: () => data.clock.date })
  return { store: data.store, photos: { timeline: async () => [] }, useLocalQuery: useLocalQueryFor(data.store) }
})
vi.mock('./session-motion', async (original) => ({ ...(await original<typeof import('./session-motion')>()), stretchPulse: vi.fn(async () => {}) }))
vi.mock('@/lib/keep-awake', () => ({ useKeepAwake: vi.fn() }))

let sessionId = ''
/** Stërvitja 1 (gjoks, triceps, pulpa) me një set për çdo ushtrim, e mbyllur më 6 shtator. */
async function closedWorkout() {
  if (sessionId) return
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock.date)
  sessionId = await startWorkout(data.store)
  for (const slot of (await trainingSnapshot(data.store))!.plan.slots) await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10, rir: 2 })
  data.clock.date = NOW
  await finishWorkout(data.store, sessionId)
}

async function open(path = `/shtrirja?seanca=${sessionId}`, before: string[] = ['/mbyllja']) {
  const { StretchingPage } = await import('./stretching')
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/mbyllja', element: <h1>Mbyllja</h1> },
      { path: '/shtrirja', element: <StretchingPage /> },
    ],
    { initialEntries: [...before, path], initialIndex: before.length },
  )
  render(<RouterProvider router={router} />)
  return router
}

const user = userEvent.setup()
const list = async () => within(await screen.findByRole('list', { name: 'Shtrirjet' })).getAllByRole('listitem')
/** Heq të gjitha përveç dy të parave: shpatulla (dy anë) dhe një tjetër. */
async function keepTwo() {
  for (const row of (await list()).slice(2)) await user.click(within(row).getByRole('button', { name: /^Hiqe/ }))
  return (await list()).map((row) => within(row).getByRole('button', { expanded: false }).firstChild!.textContent!)
}
async function begin() {
  await user.click(await screen.findByRole('button', { name: 'Nis' }))
  return screen.findByRole('dialog')
}
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))
/** Një hap i tërë: 5 sekonda për t'u vendosur dhe 30 mbajtje. */
const fullStep = () => pass(35)
/** Deri te fundi, më së shumti 20 hapa. */
function toTheEnd(dialog: HTMLElement) {
  for (let step = 0; step < 20 && !within(dialog).queryByRole('button', { name: 'U krye' }); step++) fullStep()
  expect(within(dialog).getByRole('button', { name: 'U krye' })).toBeInTheDocument()
}
const background = (hidden: boolean) =>
  act(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
    document.dispatchEvent(new Event('visibilitychange'))
  })
const held = async () => (await import('@/data/stretching')).stretchSeconds(data.store, '2026-09-06')
const clearHeld = async () => {
  const { settingsRow } = await import('@/data/settings-row')
  const row = await settingsRow(data.store)
  await data.store.patchKeys('user_settings', row!.id, 'reminders', { 'stretch:2026-09-06': undefined })
}

describe('Shtrirja', () => {
  beforeAll(closedWorkout)
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW })
    vi.mocked(stretchPulse).mockClear()
    await clearHeld()
  })
  afterEach(async () => {
    cleanup()
    vi.useRealTimers()
    Reflect.deleteProperty(document, 'visibilityState')
    await act(() => language.set('sq'))
  })

  it('lista vjen nga seanca, me kohën, si bëhet dhe fjalinë e ndershme', async () => {
    await open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Shtrirje' })).toBeInTheDocument()
    const rows = await list()
    expect(rows.length).toBeGreaterThanOrEqual(4)
    expect(rows.map((row) => row.textContent).join()).toMatch(/Gjoksi/)
    expect(rows.map((row) => row.textContent).join()).toMatch(/Tricepsi/)
    expect(screen.getByText(/^Pas stërvitjes · rreth \d min$/)).toBeInTheDocument()
    expect(screen.getByText(/Dhimbjen e muskujve të nesërmen nuk e ul/)).toBeInTheDocument()
    expect(screen.queryByText(/^Këtë javë/)).not.toBeInTheDocument()
    const row = within(rows[0]).getByRole('button', { expanded: false })
    await user.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
  })

  it('pa seancë është për gjithë trupin; "Dy herë" e dyfishon kohën', async () => {
    await open('/shtrirja')
    const once = Number(/\d+/.exec((await screen.findByText(/^Për gjithë trupin · rreth/)).textContent!)![0])
    await user.click(screen.getByRole('radio', { name: 'Dy herë' }))
    const twice = Number(/\d+/.exec(screen.getByText(/^Për gjithë trupin · rreth/).textContent!)![0])
    expect(Math.abs(twice - once * 2)).toBeLessThanOrEqual(1)
  })

  it('një shtrirje hiqet dhe kthehet; pa asnjë nuk nis', async () => {
    await open()
    const total = (await list()).length
    await user.click(within((await list())[0]).getByRole('button', { name: /^Hiqe/ }))
    expect(await list()).toHaveLength(total - 1)
    await user.click(screen.getByRole('button', { name: 'Kthe listën e plotë' }))
    expect(await list()).toHaveLength(total)
    for (const button of screen.getAllByRole('button', { name: /^Hiqe/ })) await user.click(button)
    expect(screen.getByText('Nuk ka mbetur asnjë shtrirje në listë.')).toBeInTheDocument()
    expect(screen.queryByText(/rreth 0 min/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Nis' })).toBeDisabled()
  })

  it('numërimi: vendosja, ana, ndërrimi me dridhje, dhe në fund koha e mbajtur ruhet një herë', async () => {
    const router = await open()
    const [first, second] = await keepTwo()
    const dialog = await begin()
    expect(router.state.location.search).toContain('hapi=1')
    expect(useKeepAwake).toHaveBeenLastCalledWith(true)
    const status = within(dialog).getByRole('status')
    expect(within(dialog).getByRole('heading', { name: first })).toBeInTheDocument()
    expect(status).toHaveTextContent(`${first}, Ana e majtë`)
    expect(within(dialog).getByText('Vendosu')).toBeInTheDocument()
    expect(within(dialog).getByRole('timer')).toHaveTextContent('5')
    expect(status).toHaveTextContent('Vendosu')
    expect(within(dialog).getByText('1 nga 2')).toBeInTheDocument()
    pass(5)
    expect(within(dialog).getByText('Mbaje')).toBeInTheDocument()
    expect(status).toHaveTextContent('Mbaje')
    expect(within(dialog).getByRole('timer')).toHaveTextContent('30')
    // Brenda një hapi lexuesi i ekranit nuk dëgjon gjë të re.
    const spoken = status.textContent
    const changes = vi.fn()
    const observer = new MutationObserver(changes)
    observer.observe(status, { childList: true, characterData: true, subtree: true })
    pass(29)
    await Promise.resolve()
    expect(status.textContent).toBe(spoken)
    expect(changes).not.toHaveBeenCalled()
    expect(stretchPulse).not.toHaveBeenCalled()
    pass(1)
    await Promise.resolve()
    observer.disconnect()
    expect(changes).toHaveBeenCalledTimes(1)
    expect(status).toHaveTextContent(`${first}, Ana e djathtë`)
    // Ana e dytë është e njëjta shtrirje e listës.
    expect(within(dialog).getByText('1 nga 2')).toBeInTheDocument()
    expect(stretchPulse).toHaveBeenCalledTimes(1)
    expect(within(dialog).getByText(`Pastaj: ${second}`)).toBeInTheDocument()
    toTheEnd(dialog)
    expect(useKeepAwake).toHaveBeenLastCalledWith(false)
    const steps = vi.mocked(stretchPulse).mock.calls.length
    expect(status).toHaveTextContent('Shtrirja mbaroi')
    await waitFor(async () => expect(await held()).toBe(steps * 30))
    expect(await within(dialog).findByText(/^Këtë javë 1 herë/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'U krye' }))
    expect(await screen.findByRole('heading', { name: 'Mbyllja' })).toBeInTheDocument()
    expect(await held()).toBe(steps * 30)
  })

  it('"Kapërce" kalon te hapi tjetër pa e numëruar, "Mbrapsht" kthehet', async () => {
    await open()
    const [first] = await keepTwo()
    const dialog = await begin()
    const status = within(dialog).getByRole('status')
    await user.click(within(dialog).getByRole('button', { name: 'Kapërce' }))
    expect(status).toHaveTextContent(`${first}, Ana e djathtë`)
    expect(stretchPulse).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Mbrapsht' }))
    expect(status).toHaveTextContent(`${first}, Ana e majtë`)
    for (let skip = within(dialog).queryByRole('button', { name: 'Kapërce' }); skip; skip = within(dialog).queryByRole('button', { name: 'Kapërce' })) await user.click(skip)
    expect(within(dialog).getByText('Asnjë shtrirje nuk u mbajt e plotë, ndaj nuk u ruajt asgjë.')).toBeInTheDocument()
    expect(await held()).toBe(0)
  })

  it('"Ndalo" dhe sfondi e ndalin; pas kthimit pret "Vazhdo"', async () => {
    await open()
    await keepTwo()
    const dialog = await begin()
    pass(15)
    expect(within(dialog).getByRole('timer')).toHaveTextContent('20')
    await user.click(within(dialog).getByRole('button', { name: 'Pauzë' }))
    expect(useKeepAwake).toHaveBeenLastCalledWith(false)
    pass(60)
    expect(within(dialog).getByText('Në pauzë')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Vazhdo' }))
    // Pas ndalimit: 5 sekonda për t'u vendosur, pastaj 20 që mbetën.
    pass(15)
    expect(within(dialog).getByRole('timer')).toHaveTextContent('10')
    background(true)
    pass(600)
    background(false)
    expect(within(dialog).getByText('Në pauzë')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Vazhdo' })).toBeInTheDocument()
    expect(stretchPulse).not.toHaveBeenCalled()
  })

  it('mbrapa pa asgjë të mbajtur e mbyll menjëherë', async () => {
    const router = await open()
    await keepTwo()
    await begin()
    pass(3)
    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // Lista e zgjedhur mbetet.
    expect(await list()).toHaveLength(2)
  })

  it('mbrapa në mes pyet: "Vazhdo" e mban vendin, "Lëre këtu" ruan atë që u mbajt', async () => {
    const router = await open()
    const [first] = await keepTwo()
    const dialog = await begin()
    fullStep()
    fullStep()
    pass(15)
    await act(() => router.navigate(-1))
    const question = await screen.findByRole('dialog', { name: 'Ta lësh këtu?' })
    expect(within(question).getByText(/^Deri tani u mbajtën 1\smin 10\ss\. Ruhen për sot\.$/)).toBeInTheDocument()
    pass(100)
    await user.click(within(question).getByRole('button', { name: 'Vazhdo' }))
    await waitFor(() => expect(router.state.location.search).toContain('hapi=1'))
    expect(screen.queryByRole('dialog', { name: 'Ta lësh këtu?' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('timer')).toHaveTextContent('5')
    expect(within(dialog).queryByRole('heading', { name: first })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Mbyll numërimin' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Ta lësh këtu?' })).getByRole('button', { name: 'Lëre këtu' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(async () => expect(await held()).toBe(70))
    expect(await screen.findByText(/^Këtë javë 1 herë/)).toBeInTheDocument()
    expect(router.state.location.search).not.toContain('hapi')
  })

  it('një anë e vetme nuk mjafton: nga një shtrirje e plotë e lart', async () => {
    const router = await open()
    await keepTwo()
    await begin()
    fullStep()
    pass(20)
    await act(() => router.navigate(-1))
    const question = await screen.findByRole('dialog', { name: 'Ta lësh këtu?' })
    expect(within(question).getByText(/nuk ruhet asgjë/)).toBeInTheDocument()
    await user.click(within(question).getByRole('button', { name: 'Lëre këtu' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await held()).toBe(0)
  })

  it('app-i në sfond i ruan sekondat, dhe pjesa tjetër shtohet pa u numëruar dy herë', async () => {
    await open()
    await keepTwo()
    const dialog = await begin()
    fullStep()
    fullStep()
    background(true)
    await waitFor(async () => expect(await held()).toBe(60))
    background(false)
    await user.click(within(dialog).getByRole('button', { name: 'Vazhdo' }))
    toTheEnd(dialog)
    const steps = vi.mocked(stretchPulse).mock.calls.length
    await waitFor(async () => expect(await held()).toBe(steps * 30))
  })

  it('adresa e numërimit pa numërim hap listën; pa histori "U krye" shkon te Sot', async () => {
    const router = await open(`/shtrirja?seanca=${sessionId}&hapi=1`, [])
    expect(await list()).not.toHaveLength(0)
    await waitFor(() => expect(router.state.location.search).toBe(`?seanca=${sessionId}`))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await keepTwo()
    const dialog = await begin()
    toTheEnd(dialog)
    await user.click(within(dialog).getByRole('button', { name: 'U krye' }))
    expect(await screen.findByRole('heading', { name: 'Sot' })).toBeInTheDocument()
  })

  it('me lëvizje të reduktuar unaza kalon pa animacion', async () => {
    await open()
    const dialog = await begin()
    pass(10)
    const moving = [...dialog.querySelectorAll('[class*="transition-[stroke"]')]
    expect(moving.length).toBeGreaterThan(0)
    for (const element of moving) expect(element.getAttribute('class')).toContain('motion-reduce:transition-none')
  })

  it('anglisht: lista, numërimi dhe fundi', async () => {
    await act(() => language.set('en'))
    await open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Stretching' })).toBeInTheDocument()
    expect(await screen.findByText(/^After your workout · about \d min$/)).toBeInTheDocument()
    expect(screen.getByText(/does not reduce muscle soreness/)).toBeInTheDocument()
    for (const button of screen.getAllByRole('button', { name: /^Remove/ }).slice(1)) await user.click(button)
    await user.click(screen.getByRole('radio', { name: 'Twice' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('status')).toHaveTextContent('Left side · Round 1')
    expect(within(dialog).getByText('Get ready')).toBeInTheDocument()
    expect(within(dialog).getByText('Next: Right side · Round 1')).toBeInTheDocument()
    for (let step = 0; step < 4; step++) fullStep()
    expect(within(dialog).getByRole('heading', { name: 'Stretching finished' })).toBeInTheDocument()
    expect(within(dialog).getByText(/^You held 2\smin\.$/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })
})
