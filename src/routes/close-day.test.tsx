import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// "Mbyll ditën" (V70, V71) me store të vërtetë, të mërkurën 9 dhjetor në 21:30 (ditë pushimi, 80 kg, ngrihet 07:00):
// shtatë vakte, asnjëri i shënuar.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`close-day-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    store,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const TODAY = '2026-12-09'
const rows = async (meal: string) => (await data.store.where('diary_entries', 'date', TODAY)).filter((row) => !row.deleted_at && row.meal === meal)

function Probe() {
  const location = useLocation()
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>
}

describe('Mbyll ditën', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T21:30:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  async function renderPage(entry = '/ushqimi/mbyll') {
    const { CloseDayPage } = await import('./close-day')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi/mbyll', element: <CloseDayPage /> },
        { path: '/ushqimi', element: <Probe /> },
        { path: '/ushqimi/shto/:meal', element: <Probe /> },
      ],
      { initialEntries: [entry] },
    )
    render(<RouterProvider router={router} />)
    // Kreu del që te skeleti: prit vaktet.
    await screen.findAllByRole('listitem')
    return router
  }
  const card = (name: string) => screen.getByRole('heading', { name }).closest('li') as HTMLElement

  it('tregon çdo vakt të ditës me katër veprimet dhe sa mbeten', async () => {
    await renderPage()
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    const lunch = within(card('Dreka'))
    expect(lunch.getByText('Pa shënuar')).toBeInTheDocument()
    expect(lunch.getByRole('button', { name: 'Si në plan: Dreka' })).toBeEnabled()
    // Dje nuk ka asgjë: "Si dje" është i fikur.
    expect(lunch.getByRole('button', { name: 'Si dje: Dreka' })).toBeDisabled()
    expect(lunch.getByRole('link', { name: 'Tjetër: Dreka' })).toHaveAttribute('href', '/ushqimi/shto/lunch')
    expect(lunch.getByRole('button', { name: 'E kapërceva: Dreka' })).toBeEnabled()
    // V146 (17): katër butonat në dy rreshta me nga dy.
    expect(lunch.getByRole('button', { name: 'E kapërceva: Dreka' }).parentElement).toHaveClass('grid-cols-2')
    // Ora 21:30: gjashtë vakte u ka ardhur ora, "Para gjumit" vjen më vonë.
    expect(screen.getByRole('button', { name: 'Mbyll me 6 vakte të kapërcyera' })).toBeInTheDocument()
    expect(screen.getByText('1 vakt vjen më vonë')).toBeInTheDocument()
    expect(screen.getByText('0 nga 7')).toBeInTheDocument()
  })

  it('"Si në plan" e regjistron vaktin dhe "E kapërceva" e mbyll pa ushqim', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(within(card('Dreka')).getByRole('button', { name: 'Si në plan: Dreka' }))
    await waitFor(async () => expect((await rows('lunch')).length).toBeGreaterThan(0))
    await waitFor(() => expect(within(card('Dreka')).getByRole('link', { name: 'Ndrysho: Dreka' })).toBeInTheDocument())
    expect(within(card('Dreka')).getByText(/kcal · \d+ g proteinë/)).toBeInTheDocument()

    await user.click(within(card('Darka')).getByRole('button', { name: 'E kapërceva: Darka' }))
    await waitFor(() => expect(within(card('Darka')).getByRole('button', { name: 'Hape sërish: Darka' })).toBeInTheDocument())
    expect(await rows('dinner')).toHaveLength(0)
    expect(screen.getByText('2 nga 7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mbyll me 4 vakte të kapërcyera' })).toBeInTheDocument()

    // Hapet sërish.
    await user.click(within(card('Darka')).getByRole('button', { name: 'Hape sërish: Darka' }))
    await waitFor(() => expect(within(card('Darka')).getByText('Pa shënuar')).toBeInTheDocument())
  })

  it('në anglisht, dhe "U krye" kthen te Ushqimi', async () => {
    language.set('en')
    const user = userEvent.setup()
    const { CloseDayPage } = await import('./close-day')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi/mbyll', element: <CloseDayPage /> },
        { path: '/ushqimi', element: <Probe /> },
      ],
      { initialEntries: ['/ushqimi/mbyll'] },
    )
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole('heading', { name: 'Close the day' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Skipped it: Dinner' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Close with \d meals skipped$/ }))
    expect(await screen.findByTestId('where')).toHaveTextContent('/ushqimi')
  })

  it('me ?data= të djeshme mbyll ditën e djeshme, edhe me "Tjetër" te ajo ditë; një datë më e vjetër bie te sot', async () => {
    const user = userEvent.setup()
    await renderPage('/ushqimi/mbyll?data=2026-12-08')
    expect(screen.getByRole('heading', { name: 'Mbyll dje' })).toBeInTheDocument()
    const lunch = within(card('Dreka'))
    expect(lunch.getByRole('link', { name: 'Tjetër: Dreka' })).toHaveAttribute('href', '/ushqimi/shto/lunch?data=2026-12-08')
    await user.click(lunch.getByRole('button', { name: 'E kapërceva: Dreka' }))
    await waitFor(() => expect(within(card('Dreka')).getByRole('button', { name: 'Hape sërish: Dreka' })).toBeInTheDocument())
    const { readSchedule, skippedOn } = await import('@/data/schedule-settings')
    expect(skippedOn((await readSchedule(data.store)).plan, '2026-12-08')).toContain('lunch')
  })

  it('një datë më e vjetër se dje bie te sot', async () => {
    await renderPage('/ushqimi/mbyll?data=2026-12-01')
    expect(screen.getByRole('heading', { name: 'Mbyll ditën' })).toBeInTheDocument()
  })

  it('"U krye" kapërcen vaktet e mbetura të ditës (V96a), ushqimi përputhet, dhe pa vakte të hapura vetëm kthen mbrapa', async () => {
    const user = userEvent.setup()
    const { CloseDayPage } = await import('./close-day')
    const { nutritionDay } = await import('@/data/nutrition')
    const { setMealSkipped } = await import('@/data/schedule-settings')
    function State() {
      const location = useLocation()
      return <p data-testid="state">{JSON.stringify(location.state)}</p>
    }
    const open = async (date: string) => (await nutritionDay(data.store, date, data.store.now())).meals.filter((meal) => meal.status !== 'done' && meal.status !== 'skipped')
    const run = async (entry: string) => {
      const router = createMemoryRouter(
        [
          { path: '/ushqimi/mbyll', element: <CloseDayPage /> },
          { path: '/ushqimi', element: <State /> },
        ],
        { initialEntries: [entry] },
      )
      render(<RouterProvider router={router} />)
      await screen.findAllByRole('listitem')
      await user.click(screen.getByRole('button', { name: /^(U krye|Mbyll me \d vakt.*)$/ }))
      return screen.findByTestId('state')
    }
    // Të djeshmen: vakte të hapura ka (ose Dreka u kapërcye më parë, jo e gjithë dita).
    expect((await open('2026-12-08')).length).toBeGreaterThan(0)
    const state = JSON.parse((await run('/ushqimi/mbyll?data=2026-12-08')).textContent ?? 'null') as { skippedAll: { date: string; meals: string[] } }
    expect(state.skippedAll.date).toBe('2026-12-08')
    expect(state.skippedAll.meals.length).toBeGreaterThan(0)
    expect(await open('2026-12-08')).toHaveLength(0)
    cleanup()
    for (const meal of ['breakfast_1', 'breakfast_2', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'bedtime', 'pre_workout', 'post_workout'] as const) await setMealSkipped(data.store, TODAY, meal, false)
    // Sot: e njëjta gjë; pastaj "Zhbëj" (e njëjta thirrje si te Ushqimi) i kthen.
    const today = JSON.parse((await run('/ushqimi/mbyll')).textContent ?? 'null') as { skippedAll: { date: string; meals: string[] } }
    expect(today.skippedAll.date).toBe(TODAY)
    // Vaktet që s'u ka ardhur ora (para gjumit) mbeten të hapura, si te rikujtuesi i mbrëmjes (V96b).
    const { minutesInFoodDay } = await import('@/nutrition/food-day')
    const later = (await open(TODAY)).map((meal) => meal.meal)
    expect(later).toContain('bedtime')
    expect(today.skippedAll.meals).not.toContain('bedtime')
    for (const meal of await open(TODAY)) expect(meal.minutes).toBeGreaterThan(minutesInFoodDay(data.store.now(), TODAY))
    for (const meal of today.skippedAll.meals) await setMealSkipped(data.store, TODAY, meal as never, false)
    expect((await open(TODAY)).length).toBe(today.skippedAll.meals.length + later.length)
    cleanup()
    // Të gjitha ato që u ka ardhur ora të shënuara: vetëm kthen mbrapa, pa njoftim.
    await run('/ushqimi/mbyll')
    cleanup()
    expect((await open(TODAY)).map((meal) => meal.meal)).toEqual(later)
    expect(JSON.parse((await run('/ushqimi/mbyll')).textContent ?? 'null')).toBeNull()
  })

  // I fundit: ndryshon planin. Me katër vakte ka vetëm një mëngjes, dhe ai del pa numër si te Ushqimi (V145, 21).
  it('me një mëngjes të vetëm karta thotë "Mëngjesi", jo "Mëngjesi 1"', async () => {
    const { saveFoodSetup } = await import('@/data/schedule-settings')
    await saveFoodSetup(data.store, { meals: 4, logging: 'day' }, '2026-12-08')
    await renderPage()
    expect(screen.getByRole('heading', { name: 'Mëngjesi' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Mëngjesi 1' })).not.toBeInTheDocument()
  })
})
