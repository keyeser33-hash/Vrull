import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { sampleWeek, type TestClock, TODAY } from './programme-test-setup'

// Programi (bordi "Programi", V2-E1-09) dhe stërvitja e një jave, me store të vërtetë dhe mostrën e
// bordeve: e diel 8 nëntor, Faza 1 · Java 2 · Stërvitja 1.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date() } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`program-${crypto.randomUUID()}`), {
    userId: () => '11111111-1111-4111-8111-111111111111',
    now: () => data.clock.date,
  })
  data.store = store
  return {
    store,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})
vi.mock('@/lib/rest-alarm', () => ({ prepareRestNotifications: async () => {}, restNotificationsPrompt: async () => false }))

async function renderAt(path: string) {
  const { ProgramPage, WorkoutPage } = await import('./program')
  const router = createMemoryRouter(
    [
      { path: '/programi', element: <ProgramPage /> },
      { path: '/programi/:blockId/:week/:dayId', element: <WorkoutPage /> },
      { path: '/seanca', element: <h1>Seanca</h1> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

// Para mostrës: baza është ende bosh.
it('pa program: lidhja te programet dhe ngrohja dhe shtrirja, që nuk kërkojnë program (V191, V229)', async () => {
  await renderAt('/programi')
  expect(await screen.findByRole('button', { name: 'Ngrohje dhe shtrirje' })).toBeInTheDocument()
})

describe('Programi', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    await sampleWeek(data.store, data.clock)
  })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(TODAY)
  })
  afterEach(() => {
    vi.useRealTimers()
    act(() => language.set('sq'))
  })

  it('programi aktiv me blloqet, javën dhe stërvitjen e radhës si te bordi', async () => {
    await renderAt('/programi')
    expect(await screen.findByRole('heading', { level: 1, name: 'Shortcut to Size' })).toBeInTheDocument()
    expect(screen.getByText('Programi aktiv · Jim Stoppani')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Biblioteka e ushtrimeve' })).toHaveAttribute('href', '/programi/biblioteka')
    // Ngrohja dhe shtrirja (V229): rreshti i fundit i faqes, me zgjedhjen e tyre.
    expect(screen.getByRole('button', { name: 'Ngrohje dhe shtrirje' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ndrysho programin' })).toHaveAttribute('href', expect.stringMatching(/^\/programi\/editori\//))

    const blocks = screen.getByRole('region', { name: 'Blloqet e programit' })
    expect(blocks).toHaveTextContent('Faza 1 · Java 2')
    expect(blocks).toHaveTextContent('java 2 nga 12')
    expect(within(blocks).getByRole('img')).toHaveAccessibleName(
      'Java 0: 1 javë e bërë nga 1. Faza 1: 1 javë e bërë nga 4. Faza 2: 0 javë të bëra nga 4. Faza 3: 0 javë të bëra nga 4. Tani: Faza 1 · Java 2',
    )

    const week = screen.getByRole('region', { name: 'Java 2 · ditët' })
    expect(week).toHaveTextContent('0 nga 4 të bëra')
    const next = within(week).getByRole('article', { name: 'Stërvitja 1, Gjoks, triceps, pulpa' })
    expect(next).toHaveTextContent('Sot · e diel, 8 nëntor · ~65 min')
    // V160: çdo ushtrim me setet × përsëritjet dhe peshën e javës, kur ka.
    const lines = within(within(next).getByRole('list', { name: 'Ushtrimet e stërvitjes' })).getAllByRole('listitem')
    expect(lines).toHaveLength(9)
    expect(lines[0]).toHaveTextContent('Bench Press4 × 9–11 · 62,5 kg')
    expect(lines[1]).toHaveTextContent('Incline Bench Press3 × 9–11')
    expect(lines[8]).toHaveTextContent('Seated Calf Raise4 × 15–20')
    expect(within(next).getByRole('button', { name: 'Fillo stërvitjen' })).toBeEnabled()

    const rows = within(week).getAllByRole('link', { name: /^Stërvitja [234]/ })
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Stërvitja 2, Shpinë, biceps, bark, E hënë 9',
      'Stërvitja 3, Shpatulla, trapez, pulpa, E martë 10',
      'Stërvitja 4, Këmbë, bark, E enjte 12',
    ])
    expect(rows[0]).toHaveTextContent('Dumbbell Bent-Over Row · Barbell Curl')

    expect(screen.getByRole('link', { name: /Peshat e javës/ })).toHaveTextContent('Faza 1 · Java 2 · vlejnë nëse nuk i ndryshon')
    expect(screen.getByRole('link', { name: 'Shiko të gjitha programet' })).toHaveAttribute('href', '/programet')
    // Një veprim kryesor në ekran.
    expect(document.querySelectorAll('button.bg-ember, a.bg-ember')).toHaveLength(1)
  })

  it('anglisht: emrat e blloqeve dhe datat në anglishten britanike', async () => {
    act(() => language.set('en'))
    await renderAt('/programi')
    expect(await screen.findByText('Active programme · Jim Stoppani')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Warm-up and stretching' }))
    const choices = within(await screen.findByRole('dialog'))
    expect(choices.getByRole('link', { name: /Guided warm-up/ })).toHaveAttribute('href', '/ngrohja')
    expect(choices.getByRole('link', { name: /Whole-body stretching/ })).toHaveAttribute('href', '/shtrirja')
    await userEvent.click(choices.getByRole('button', { name: /close/i }))
    const blocks = screen.getByRole('region', { name: 'Programme blocks' })
    expect(blocks).toHaveTextContent('Phase 1 · Week 2')
    expect(blocks).toHaveTextContent('week 2 of 12')
    const week = screen.getByRole('region', { name: 'Week 2 · days' })
    expect(week).toHaveTextContent('0 of 4 done')
    expect(week).toHaveTextContent('Today · Sunday, 8 November · ~65 min')
    // Emrat e ditëve të Shortcut to Size përkthehen si te bordi "EN · Sot".
    expect(within(week).getByRole('article', { name: 'Workout 1, Chest, triceps, calves' })).toBeInTheDocument()
    expect(within(week).getByRole('list', { name: 'Workout exercises' }).firstElementChild).toHaveTextContent('Bench Press4 × 9–11 · 62.5 kg')
    expect(within(week).getByRole('link', { name: 'Workout 2, Back, biceps, abs, Monday 9' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Week weights/ })).toHaveTextContent('Phase 1 · Week 2 · apply unless you change them')
    expect(screen.getByRole('link', { name: 'See all programmes' })).toBeInTheDocument()
  })

  it('dita e programit: "Fillo stërvitjen" vetëm te stërvitja e radhës, me kur vjen; te të tjerat pa buton (V2-E3-30)', async () => {
    const { programView } = await import('@/data/training')
    const view = (await programView(data.store))!
    const current = view.overview.weeks[2]
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[0].dayId}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitja 1' })).toBeInTheDocument()
    expect(await screen.findByText('E radhës në program: sot, 17:15.')).toBeInTheDocument()
    expect(screen.queryByText(/^Vjen pas/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fillo stërvitjen' })).toBeEnabled()
    // Faqja ka tab-bar: fundi i fiksuar rri mbi të dhe mbi rripin e seancës (V175d).
    expect(screen.getByRole('button', { name: 'Fillo stërvitjen' }).parentElement).toHaveClass('sticky', 'bottom-[calc(var(--spacing-tab-bar)+var(--session-strip,0px)+var(--safe-bottom))]')
  })

  it('dita e programit që nuk është e radhës: data e planifikuar pa "Vjen pas" (V214), pa buton; e bërë: asgjë', async () => {
    const { programView } = await import('@/data/training')
    const view = (await programView(data.store))!
    const current = view.overview.weeks[2]
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[1].dayId}`)
    // Data e parashikuar e hartës (V214).
    expect(await screen.findByText('E planifikuar: e hënë, 9 nëntor')).toBeInTheDocument()
    expect(screen.queryByText(/^Vjen pas/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /stërvitjen/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/^E radhës/)).not.toBeInTheDocument()
    cleanup()
    // Një javë tjetër: njësoj.
    const later = view.overview.weeks[3]
    await renderAt(`/programi/${later.blockId}/${later.week}/${later.days[3].dayId}`)
    expect(await screen.findByText('E planifikuar: e enjte, 19 nëntor')).toBeInTheDocument()
    expect(screen.queryByText(/^Vjen pas/)).not.toBeInTheDocument()
    cleanup()
    const done = view.overview.weeks[1]
    await renderAt(`/programi/${done.blockId}/1/${done.days[0].dayId}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitja 1' })).toBeInTheDocument()
    await screen.findAllByRole('listitem')
    expect(screen.queryByText(/^Vjen pas/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /stërvitjen/ })).not.toBeInTheDocument()
  })

  it('dita e programit në anglisht', async () => {
    act(() => language.set('en'))
    const { programView } = await import('@/data/training')
    const view = (await programView(data.store))!
    const current = view.overview.weeks[2]
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[0].dayId}`)
    expect(await screen.findByText('Next in the programme: today, 17:15.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    cleanup()
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[2].dayId}`)
    expect(await screen.findByText(/^Planned: Tuesday,? 10 November$/)).toBeInTheDocument()
    expect(screen.queryByText(/^Comes after/)).not.toBeInTheDocument()
  })

  it('"Ktheje te radha" te një stërvitje pas asaj të radhës: thotë që vjen në vendin e saj; anglisht', async () => {
    const { programView, restoreSkipped, skipWorkout, workoutRecord } = await import('@/data/training')
    const before = (await programView(data.store))!
    const current = before.overview.weeks[2]
    const place = (index: number) => ({ blockId: current.blockId, week: current.week, dayId: current.days[index].dayId })
    await skipWorkout(data.store)
    await skipWorkout(data.store)
    await restoreSkipped(data.store, (await workoutRecord(data.store, place(0)))!.sessionId!)
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[1].dayId}`)
    expect(await screen.findByText('Kthehet te radha e saj: bëhet pas stërvitjeve para saj.')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('It goes back to its place: you do it after the workouts before it.')).toBeInTheDocument()
  })

  it('"Fillo stërvitjen" nis seancën e radhës', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programi')
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    expect(await screen.findByRole('heading', { name: 'Seanca' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/seanca')
    const { trainingSnapshot } = await import('@/data/training')
    expect((await trainingSnapshot(data.store))?.session).not.toBeNull()
  })

  it('stërvitja e një jave: ushtrimet me setet dhe teknikën e setit të fundit', async () => {
    const { programView } = await import('@/data/training')
    const view = (await programView(data.store))!
    // Java 2, stërvitja e radhës: e bëra tregon setet e veta (V210), jo planin.
    const week = view.overview.weeks[2]
    await renderAt(`/programi/${week.blockId}/2/${week.days[0].dayId}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitja 1' })).toBeInTheDocument()
    expect(screen.getByText('Faza 1 · Java 2 · Gjoks, triceps, pulpa')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(9)
    expect(rows[0]).toHaveTextContent('Bench Press')
    expect(rows[0]).toHaveTextContent('4 × 9–11 · seti i fundit rest-pause')
    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/ushtrimi\/.+\?blloku=/))
  })

  it('stërvitja në anglisht', async () => {
    act(() => language.set('en'))
    const { programView } = await import('@/data/training')
    const view = (await programView(data.store))!
    const week = view.overview.weeks[2]
    await renderAt(`/programi/${week.blockId}/2/${week.days[0].dayId}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Workout 1' })).toBeInTheDocument()
    expect(screen.getByText('Phase 1 · Week 2 · Chest, triceps, calves')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('4 × 9–11 · last set rest-pause')
    expect(screen.getByRole('button', { name: 'Back to programme' })).toBeInTheDocument()
  })

  it('stërvitja e bërë: data, setet që u bënë dhe seanca, jo plani i sotëm (V210)', async () => {
    const { programView } = await import('@/data/training')
    const done = (await programView(data.store))!.overview.weeks[1]
    await renderAt(`/programi/${done.blockId}/1/${done.days[0].dayId}`)
    expect(await screen.findByText('Bërë më e diel, 1 nëntor')).toBeInTheDocument()
    const [only, ...others] = screen.getAllByRole('listitem')
    expect(others).toEqual([])
    expect(only).toHaveTextContent('Bench Press60 kg · 13')
    expect(screen.getByRole('link', { name: 'Hap seancën' })).toHaveAttribute('href', expect.stringMatching(/^\/progresi\/historiku\//))
    act(() => language.set('en'))
    expect(screen.getByText('Done on Sunday, 1 November')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open session' })).toBeInTheDocument()
  })

  it('stërvitja e kapërcyer: "Kapërcyer më", plani dhe "Ktheje te radha" (V210)', async () => {
    const user = userEvent.setup()
    const { programView } = await import('@/data/training')
    const done = (await programView(data.store))!.overview.weeks[1]
    await renderAt(`/programi/${done.blockId}/1/${done.days[1].dayId}`)
    expect(await screen.findByText(/^Kapërcyer më /)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1)
    act(() => language.set('en'))
    expect(screen.getByRole('button', { name: 'Put back as next' })).toBeEnabled()
    act(() => language.set('sq'))
    // V222d: rripi i fundit i thotë lartësinë njoftimit me "Zhbëj", që ai të mos e mbulojë butonin.
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(96)
    cleanup()
    await renderAt(`/programi/${done.blockId}/1/${done.days[1].dayId}`)
    await screen.findByRole('button', { name: 'Ktheje te radha' })
    expect(document.documentElement.style.getPropertyValue('--page-foot')).toBe('96px')
    height.mockRestore()
    await user.click(screen.getByRole('button', { name: 'Ktheje te radha' }))
    expect(await screen.findByRole('button', { name: 'Fillo stërvitjen' })).toBeEnabled()
    expect((await programView(data.store))!.pointer).toMatchObject({ week: 1, dayId: done.days[1].dayId })
  })

  it('"Ktheje te radha" e mbyll "Zhbëj" e fshirjes, që e njëjta stërvitje të mos mbyllet sërish (V222)', async () => {
    const user = userEvent.setup()
    const { programView } = await import('@/data/training')
    const { undoNotice } = await import('@/lib/undo-notice')
    const { skipWorkout } = await import('@/data/training')
    const view = (await programView(data.store))!
    const current = view.overview.weeks[view.overview.currentWeek]
    const next = current.days.find((day) => day.status === 'next')!
    await skipWorkout(data.store)
    await renderAt(`/programi/${current.blockId}/${current.week}/${next.dayId}`)
    const restore = await screen.findByRole('button', { name: 'Ktheje te radha' })
    act(() => undoNotice.show('Stërvitja u fshi', async () => {}))
    await user.click(restore)
    await waitFor(() => expect(undoNotice.current()).toBeNull())
  })

  it('e kapërcyer pa rresht (kthimi humbi në bashkim): faqja ofron "Ktheje te radha"', async () => {
    const { programView, skipWorkout } = await import('@/data/training')
    const view = (await programView(data.store))!
    const current = view.overview.weeks[view.overview.currentWeek]
    const at = current.days.findIndex((day) => day.status === 'next')
    await skipWorkout(data.store)
    for (const row of await data.store.all('workout_sessions')) if (row.status === 'skipped') await data.store.remove('workout_sessions', row.id)
    const user = userEvent.setup()
    await renderAt(`/programi/${current.blockId}/${current.week}/${current.days[at].dayId}`)
    expect(await screen.findByText('Kapërcyer')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ktheje te radha' }))
    await waitFor(async () => expect((await programView(data.store))!.pointer.dayId).toBe(current.days[at].dayId))
  })
})
