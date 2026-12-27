import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { UndoNotice } from '@/components/layout/undo-notice'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { undoNotice } from '@/lib/undo-notice'
import { sampleWeek, type TestClock } from './programme-test-setup'

// Pauza (V233) dhe java e lehtë (V234) te ekranet: Programi, Sot, "Peshat e javës" dhe Historiku, mbi një bazë prove.
// Mostra: e diel 8 nëntor 2026, Faza 1 · Java 2 · Stërvitja 1; stërvitje të dielën, të hënën, të martën dhe të enjten.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date(2026, 10, 8, 10, 0) } as TestClock }))

vi.mock('@/lib/webgl', () => ({ webglAvailable: () => false }))
vi.mock('./weekly-check-card', () => ({ WeeklyCheckCard: () => null }))
vi.mock('@/lib/rest-alarm', () => ({ prepareRestNotifications: async () => {}, restNotificationsPrompt: async () => false }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, updater: {}, photos: { timeline: async () => [] }, useAppUpdate: () => ({ status: 'idle' }), useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const at = (day: number, hours = 10) => new Date(2026, 10, day, hours, 0)

beforeEach(async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`pause-light-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock.date })
  await sampleWeek(data.store, data.clock)
  goTo(at(8))
})

afterEach(async () => {
  cleanup()
  undoNotice.clear()
  vi.useRealTimers()
  await act(() => language.set('sq'))
})

/** Ora e store-it dhe e ekraneve. */
function goTo(date: Date) {
  data.clock.date = date
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(date)
}

async function renderAt(path: string) {
  const [{ ProgramPage }, { TodayPage }, { WeekWeightsPage }, { HistoryPage }, { SessionSummaryPage }, { ExercisePage }, { WeekGoalsPage }] = await Promise.all([import('./program'), import('./today'), import('./week-weights'), import('./history'), import('./session-summary'), import('./exercise'), import('./week-goals')])
  const frame = (
    <>
      <Outlet />
      <UndoNotice />
    </>
  )
  const router = createMemoryRouter(
    [
      {
        element: frame,
        children: [
          { path: '/', element: <TodayPage /> },
          { path: '/programi', element: <ProgramPage /> },
          { path: '/programi/peshat', element: <WeekWeightsPage /> },
          { path: '/progresi/historiku', element: <HistoryPage /> },
          { path: '/seanca/mbyllja/:sessionId', element: <SessionSummaryPage /> },
          { path: '/progresi/ushtrimi/:exerciseId', element: <ExercisePage /> },
          { path: '/sot/java', element: <WeekGoalsPage /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const emberButtons = () => screen.queryAllByRole('button').filter((button) => button.className.split(' ').includes('bg-ember'))

describe('pauza', () => {
  const start = async (input: { reason: 'travel' | 'illness' | 'other'; returnsOn: string | null }) => (await import('@/data/pause')).startPause(data.store, input)

  it('"Bëj pauzë" te Programi: arsyeja, kthimi dhe karta; fleta nuk mbetet te adresa', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programi')
    await user.click(await screen.findByRole('button', { name: 'Bëj pauzë' }))
    const sheet = await screen.findByRole('dialog', { name: 'Bëj pauzë' })
    await user.click(within(sheet).getByRole('radio', { name: 'Sëmundje' }))
    await user.click(within(sheet).getByRole('radio', { name: 'Pa datë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Nis pauzën' }))
    const card = await screen.findByRole('region', { name: 'Në pauzë' })
    expect(within(card).getByText('Sëmundje')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(screen.queryByRole('button', { name: 'Bëj pauzë' })).toBeNull()

    await user.click(within(card).getByRole('button', { name: 'Kthehu tani' }))
    expect(await screen.findByRole('button', { name: 'Bëj pauzë' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Zhbëj' }))
    expect(await screen.findByRole('region', { name: 'Në pauzë' })).toBeInTheDocument()
  })

  it('te Sot në vend të kartës së stërvitjes, pa prush; edhe në anglisht', async () => {
    await start({ reason: 'travel', returnsOn: '2026-11-15' })
    await renderAt('/')
    const card = await screen.findByRole('region', { name: 'Në pauzë deri më 15 nëntor' })
    expect(within(card).getByText('Udhëtim')).toBeInTheDocument()
    expect(within(card).getByText(/^Pas kthimit: Stërvitja 1/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Stërvitja e sotme' })).toBeNull()
    expect(emberButtons()).toEqual([])
    await act(() => language.set('en'))
    expect(await screen.findByRole('region', { name: 'Paused until 15 November' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Return now' })).toBeInTheDocument()
  })

  it('një stërvitje e mbyll dje, dhe Sot e thotë një herë', async () => {
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    await start({ reason: 'travel', returnsOn: null })
    goTo(at(12, 17))
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 50, reps: 9 })
    await finishWorkout(data.store, sessionId)
    await renderAt('/')
    await act(() => language.set('en'))
    expect(await screen.findByText('The pause ended, because you trained today.')).toBeInTheDocument()
    await act(() => language.set('sq'))
    const notice = await screen.findByText('Pauza u mbyll, sepse sot u stërvite.')
    await userEvent.setup().click(within(notice.parentElement!).getByRole('button', { name: 'Në rregull' }))
    await waitFor(() => expect(screen.queryByText('Pauza u mbyll, sepse sot u stërvite.')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Kthehu tani' })).toBeNull()
  })

  it('pas fundit të programit karta mbetet te Sot dhe te Programi, me "Kthehu tani"', async () => {
    const { skipWorkout, trainingSnapshot } = await import('@/data/training')
    await start({ reason: 'travel', returnsOn: null })
    while (!(await trainingSnapshot(data.store))!.completed) await skipWorkout(data.store)
    await renderAt('/programi')
    expect(await screen.findByRole('region', { name: 'Në pauzë' })).toBeInTheDocument()
    cleanup()
    await renderAt('/')
    const card = await screen.findByRole('region', { name: 'Në pauzë' })
    expect(emberButtons()).toEqual([])
    await userEvent.setup().click(within(card).getByRole('button', { name: 'Kthehu tani' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Në pauzë' })).toBeNull())
  })

  it('pa program aktiv karta del te Sot dhe te Programi', async () => {
    await start({ reason: 'illness', returnsOn: '2026-11-15' })
    await data.store.put('user_settings', { id: (await data.store.all('user_settings'))[0].id, active_program_id: null })
    for (const path of ['/', '/programi']) {
      await renderAt(path)
      expect(await screen.findByRole('region', { name: 'Në pauzë deri më 15 nëntor' })).toBeInTheDocument()
      cleanup()
    }
  })

  it('te Historiku: ditët me emër në listë', async () => {
    await start({ reason: 'travel', returnsOn: '2026-11-11' })
    goTo(at(20))
    await renderAt('/progresi/historiku')
    expect(await screen.findByText('Pauzë · Udhëtim')).toBeInTheDocument()
    expect(screen.getByText(/3 ditë/)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText('Pause · Travel')).toBeInTheDocument()
  })
})

describe('java e lehtë', () => {
  const TIRED = { mood: 2, energy: 1, sleepMinutes: 300, sleepQuality: 1, soreness: 3, soreGroups: [] } as const
  const tired = async () => {
    const { saveDailyState } = await import('@/data/daily-state')
    for (const date of ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08']) await saveDailyState(data.store, date, { ...TIRED, soreGroups: [] })
  }

  it('Programi e propozon me arsyen; "Zgjidh" e bën kartë me "Hiqe" dhe ul peshat e radhës', async () => {
    const user = userEvent.setup()
    await tired()
    await renderAt('/programi')
    const offer = await screen.findByRole('region', { name: 'Java e lehtë' })
    expect(within(offer).getByText('Gatishmëria ishte e ulët 4 nga 7 ditët e fundit.')).toBeInTheDocument()
    expect(within(offer).getByText(/Vlen për 4 stërvitjet që mbeten këtë javë\.$/)).toBeInTheDocument()
    await user.click(within(offer).getByRole('button', { name: 'Zgjidh' }))
    expect(await screen.findByRole('button', { name: 'Hiqe javën e lehtë: Faza 1 · Java 2' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Java e lehtë' })).toHaveTextContent('mbeten 4 stërvitje')
    // Bench Press 62,5 kg × 4 sete bëhet 55 kg × 3.
    expect(await screen.findByText(/^3 × .*55 kg$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hiqe javën e lehtë: Faza 1 · Java 2' }))
    expect(await screen.findByText(/^4 × .*62,5 kg$/)).toBeInTheDocument()
  })

  it('"Jo tani" e heq propozimin; anglisht', async () => {
    const user = userEvent.setup()
    await tired()
    await act(() => language.set('en'))
    await renderAt('/programi')
    const offer = await screen.findByRole('region', { name: 'Light week' })
    expect(within(offer).getByText('Your readiness was low on 4 of the last 7 days.')).toBeInTheDocument()
    await user.click(within(offer).getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Light week' })).toBeNull())
  })

  it('pa shenjë Programi nuk tregon gjë', async () => {
    await renderAt('/programi')
    await screen.findByRole('button', { name: 'Bëj pauzë' })
    expect(screen.queryByRole('region', { name: 'Java e lehtë' })).toBeNull()
  })

  it('"Peshat e javës": zgjidhet me fletë; rreshtat thonë 90% dhe nuk pyesin; "Hiqe" kthen peshat e plota', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programi/peshat')
    await user.click(await screen.findByRole('button', { name: 'Bëje javë të lehtë' }))
    const sheet = await screen.findByRole('dialog', { name: 'Java e lehtë' })
    expect(within(sheet).getByRole('radio', { name: 'Këtë javë' })).toBeChecked()
    await user.click(within(sheet).getByRole('radio', { name: /Java 3/ }))
    expect(within(sheet).getByText('Faza 1 · Java 3: të gjitha stërvitjet bëhen të lehta.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('radio', { name: 'Këtë javë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Zgjidh' }))

    expect((await screen.findAllByText('90% e peshës së javës · 3 sete')).length).toBeGreaterThan(0)
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('listitem', { name: 'Bench Press: nga 62,5 në 55 kg' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prano peshat' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ndrysho/ })).toBeNull()
    await user.click(await screen.findByRole('button', { name: /^Hiqe javën e lehtë/ }))
    expect(await screen.findByRole('button', { name: 'Prano peshat' })).toBeInTheDocument()
  })

  it('me gatishmëri të ulët "Seanca më e lehtë" nuk ofrohet: stërvitja është tashmë e lehtë', async () => {
    const { chooseLightWeek } = await import('@/data/light-week')
    const { lightWeekView } = await import('@/data/light-week-offer')
    await tired()
    await renderAt('/')
    expect(await screen.findByRole('button', { name: /^Seanca më e lehtë/ })).toBeInTheDocument()
    await act(async () => void (await chooseLightWeek(data.store, (await lightWeekView(data.store))!.choices[0])))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Seanca më e lehtë/ })).toBeNull())
    expect(screen.getAllByText('Java e lehtë · 90% e peshës').length).toBeGreaterThan(0)
  })

  it('shënimi i trajnerit thotë pse pesha e herës tjetër është më e vogël; anglisht', async () => {
    const { chooseLightWeek } = await import('@/data/light-week')
    const { lightWeekView } = await import('@/data/light-week-offer')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 62.5, reps: 9 })
    await finishWorkout(data.store, sessionId)
    await renderAt(`/seanca/mbyllja/${sessionId}`)
    expect(await screen.findByText(/^Herën tjetër: Bench Press /)).toBeInTheDocument()
    await act(async () => void (await chooseLightWeek(data.store, (await lightWeekView(data.store))!.choices.find((choice) => !choice.current)!)))
    expect(await screen.findByText(/^Herën tjetër, javë e lehtë: Bench Press /)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText(/^Next time, light week: Bench Press /)).toBeInTheDocument()
  })

  it('Sot e thotë te "Mirë se u ktheve", ku çelësi i 90% hiqet, dhe te karta e stërvitjes; anglisht', async () => {
    const { chooseLightWeek } = await import('@/data/light-week')
    const { lightWeekView } = await import('@/data/light-week-offer')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    await chooseLightWeek(data.store, (await lightWeekView(data.store))!.choices[0])
    await renderAt('/')
    const back = await screen.findByRole('region', { name: 'Mirë se u ktheve' })
    expect(within(back).getByText('Java e lehtë · 90% e peshës')).toBeVisible()
    expect(within(back).queryByRole('switch', { hidden: false })).toBeNull()
    cleanup()

    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 55, reps: 9 })
    await finishWorkout(data.store, sessionId)
    goTo(at(9))
    await renderAt('/')
    const card = await screen.findByRole('region', { name: 'Stërvitja e sotme' })
    expect(within(card).getByText('Java e lehtë · 90% e peshës')).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText('Light week · 90% of the weight')).toBeInTheDocument()
  })
})

describe('java e lehtë, pauza dhe e lira te ekranet (V261)', () => {
  async function lightSession() {
    const { chooseLightWeek } = await import('@/data/light-week')
    const { lightWeekView } = await import('@/data/light-week-offer')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    await chooseLightWeek(data.store, (await lightWeekView(data.store))!.choices[0])
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 55, reps: 9 })
    await finishWorkout(data.store, sessionId)
    return { sessionId, exerciseId: slot.exerciseId }
  }

  it('mbyllja e quan javën e lehtë dhe nuk e gjykon volumin; anglisht', async () => {
    const { sessionId } = await lightSession()
    await renderAt(`/seanca/mbyllja/${sessionId}`)
    const volume = await screen.findByRole('region', { name: /këtë javë$/ })
    expect(await within(volume).findByText('Java e lehtë')).toBeInTheDocument()
    expect(screen.queryByText('Nën objektiv')).toBeNull()
    expect(screen.getByText(/ · Java e lehtë$/)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText(/ · Light week$/)).toBeInTheDocument()
  })

  it('faqja e ushtrimit e shënon seancën te historia dhe nuk e vizaton te grafiku; anglisht', async () => {
    const { exerciseId } = await lightSession()
    await renderAt(`/progresi/ushtrimi/${exerciseId}`)
    expect(await screen.findByText(/ · Java e lehtë$/)).toBeInTheDocument()
    expect(screen.getByText('Seancat e lehta nuk hyjnë te grafiku.')).toBeInTheDocument()
    // Pikat e grafikut: java e lehtë (Java 2) nuk vizatohet.
    const chart = screen.getByRole('img', { name: /^e1RM sipas javës:/ })
    expect(chart).not.toHaveAccessibleName(/Java 2/)
    await act(() => language.set('en'))
    expect(await screen.findByText('Light sessions are not drawn on the chart.')).toBeInTheDocument()
  })

  it('java dhe Sot e quajnë të lirën "e lirë"; anglisht', async () => {
    const { finishWorkout, saveSet } = await import('@/data/training')
    const { sessionSnapshot, startFreeSession } = await import('@/data/free-session')
    const [exercise] = await data.store.all('exercises')
    // E mërkurë 11 nëntor: s'ka stërvitje programi atë ditë.
    goTo(at(11, 18))
    const sessionId = await startFreeSession(data.store, [{ exerciseId: exercise.id, sets: 1 }])
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10 })
    await finishWorkout(data.store, sessionId)
    await renderAt('/sot/java')
    expect(await screen.findByText('E mërkurë: stërvitje e lirë, jashtë qëllimit të programit.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /e mërkurë e bërë, e lirë/i })).toBeInTheDocument()
    cleanup()
    await renderAt('/')
    expect(await screen.findByText(/E mërkurë: stërvitje e lirë\./)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText(/Wednesday: free workout\./)).toBeInTheDocument()
  })

  it('fleta e pauzës thotë se vetëm stërvitja e programit e mbyll', async () => {
    const user = userEvent.setup()
    await renderAt('/programi')
    await user.click(await screen.findByRole('button', { name: 'Bëj pauzë' }))
    expect(await screen.findByText(/Një stërvitje e programit e mbyll pauzën vetë; një stërvitje e lirë jo\./)).toBeInTheDocument()
  })

  it('"Mirë se u ktheve" pas një stërvitjeje të lirë në pauzë flet për programin; anglisht', async () => {
    const { startPause, endPause } = await import('@/data/pause')
    const { finishWorkout, saveSet } = await import('@/data/training')
    const { sessionSnapshot, startFreeSession } = await import('@/data/free-session')
    const [exercise] = await data.store.all('exercises')
    goTo(at(13))
    await startPause(data.store, { reason: 'travel', returnsOn: null })
    goTo(at(16))
    const sessionId = await startFreeSession(data.store, [{ exerciseId: exercise.id, sets: 1 }])
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10 })
    await finishWorkout(data.store, sessionId)
    goTo(at(22))
    await endPause(data.store)
    await renderAt('/')
    const back = await screen.findByRole('region', { name: 'Mirë se u ktheve' })
    expect(within(back).getByText(/ditë pa programin/)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText(/days away from your programme/)).toBeInTheDocument()
  })

  it('me programin e rinisur, karta nuk thotë se ai pret aty ku u la; anglisht', async () => {
    const { startPause, endPause } = await import('@/data/pause')
    const { finishWorkout, saveSet, restartProgram, trainingSnapshot } = await import('@/data/training')
    const { sessionSnapshot, startFreeSession } = await import('@/data/free-session')
    const [exercise] = await data.store.all('exercises')
    goTo(at(13))
    await startPause(data.store, { reason: 'travel', returnsOn: null })
    goTo(at(16))
    const sessionId = await startFreeSession(data.store, [{ exerciseId: exercise.id, sets: 1 }])
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 10 })
    await finishWorkout(data.store, sessionId)
    goTo(at(22))
    await endPause(data.store)
    await restartProgram(data.store, (await trainingSnapshot(data.store))!.plan.blockId)
    await renderAt('/')
    const back = await screen.findByRole('region', { name: 'Mirë se u ktheve' })
    expect(within(back).getByText(/ditë pa programin\. Ndodh\. Fillo me qetësi\./)).toBeInTheDocument()
    expect(within(back).queryByText(/Programi të pret/)).toBeNull()
    await act(() => language.set('en'))
    expect(await screen.findByText(/days away from your programme\. It happens\. Ease back in\./)).toBeInTheDocument()
  })
})
