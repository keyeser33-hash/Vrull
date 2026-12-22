import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// "Krejt si në plan" te "Mbyll ditën" (V172a–b), të mërkurën 9 dhjetor në 16:00: tre vakteve u ka ardhur ora e pak më
// shumë; secila provë e nis me ditar bosh.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`close-day-all-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const TODAY = '2026-12-09'
const live = async (date = TODAY) => (await data.store.where('diary_entries', 'date', date)).filter((row) => !row.deleted_at)
const eaten = async (date = TODAY) => [...new Set((await live(date)).map((row) => String(row.meal)))].sort()

/** Vaktet që "Krejt si në plan" duhet t'i marrë në këtë çast. */
async function due(date = TODAY) {
  const { nutritionDay } = await import('@/data/nutrition')
  const { plannedDueMeals } = await import('@/nutrition/open-meals')
  const { minutesInFoodDay } = await import('@/nutrition/food-day')
  const day = await nutritionDay(data.store, date, data.store.now())
  return { day, meals: plannedDueMeals(day.meals, date === TODAY ? minutesInFoodDay(data.store.now(), date) : Infinity).map((meal) => meal.meal) }
}

describe('Mbyll ditën · Krejt si në plan', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T16:00:00') })
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  afterAll(() => vi.useRealTimers())
  beforeEach(async () => {
    for (const table of ['diary_entries', 'meal_templates'] as const) for (const row of await data.store.all(table)) await data.store.remove(table, row.id)
    const { setMealSkipped } = await import('@/data/schedule-settings')
    const MEALS = ['breakfast_1', 'breakfast_2', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'bedtime', 'pre_workout', 'post_workout'] as const
    for (const date of [TODAY, '2026-12-08']) for (const meal of MEALS) await setMealSkipped(data.store, date, meal, false)
  })
  afterEach(() => {
    cleanup()
    language.set('sq')
  })

  async function renderPage(entry = '/ushqimi/mbyll') {
    const { CloseDayPage } = await import('./close-day')
    render(<RouterProvider router={createMemoryRouter([{ path: '/ushqimi/mbyll', element: <CloseDayPage /> }], { initialEntries: [entry] })} />)
    await screen.findAllByRole('listitem')
  }

  it('një prekje i regjistron vaktet me orë të ardhur dhe "Zhbëj" heq vetëm ato', async () => {
    const user = userEvent.setup()
    const { meals, day } = await due()
    expect(meals.length).toBeGreaterThanOrEqual(3)
    // Një rresht që ishte aty para prekjes mbetet edhe pas "Zhbëj".
    await data.store.put('diary_entries', { date: TODAY, meal: meals[0], kcal: 100, logged_at: new Date('2026-12-09T08:00:00').toISOString() })
    await renderPage()
    const card = within(screen.getByRole('region', { name: 'Krejt si në plan' }))
    expect(card.getByText(/· [\d\s]+ kcal$/)).toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'Krejt si dje' })).not.toBeInTheDocument()

    await user.dblClick(card.getByRole('button', { name: 'Krejt si në plan' }))
    const rest = meals.slice(1)
    expect(await screen.findByText(`${rest.length} vakte u regjistruan`)).toBeInTheDocument()
    expect(await eaten()).toEqual([...meals].sort())
    // Prekja e dyfishtë nuk dyfishon asnjë rresht.
    const template = (await due()).day.meals.filter((meal) => rest.includes(meal.meal)).reduce((sum, meal) => sum + meal.template.length, 0)
    expect(await live()).toHaveLength(template + 1)
    expect(await data.store.all('supplement_logs')).toHaveLength(0)
    expect(day.meals.some((meal) => !meals.includes(meal.meal))).toBe(true)
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Krejt si në plan' })).not.toBeInTheDocument())
    expect(await screen.findByRole('button', { name: 'U krye' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await live()).toHaveLength(1))
  })

  it('vakti pa ushqime në plan mbetet i hapur dhe butoni poshtë e numëron', async () => {
    const user = userEvent.setup()
    const { day, meals } = await due()
    const { myPlan, saveMyPlanMeal } = await import('@/data/my-plan')
    const current = (await myPlan(data.store, day.dayType, day.meals.map((meal) => meal.meal), null)).meals
    await saveMyPlanMeal(data.store, day.dayType, current, meals[0], [])
    await renderPage()
    expect(screen.getByRole('button', { name: `Mbyll me ${meals.length} vakte të kapërcyera` })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Krejt si në plan' }))
    await screen.findByText(`${meals.length - 1} vakte u regjistruan`)
    expect(await eaten()).toEqual(meals.slice(1).sort())
    expect(await screen.findByRole('button', { name: 'Mbyll me 1 vakt të kapërcyer' })).toBeInTheDocument()
  })

  it('"Krejt si dje" merr vetëm vaktet që kishin diçka dje dhe thotë cilat', async () => {
    const user = userEvent.setup()
    const { meals } = await due()
    const { logTemplateMeal } = await import('@/data/nutrition')
    for (const meal of meals.slice(0, 2)) await logTemplateMeal(data.store, '2026-12-08', meal)
    await renderPage()
    const card = within(screen.getByRole('region', { name: 'Krejt si në plan' }))
    expect(card.getByText(/^Dje ka vetëm për: .+\.$/)).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: 'Krejt si dje' }))
    expect(await screen.findByText('2 vakte u regjistruan')).toBeInTheDocument()
    expect(await eaten()).toEqual(meals.slice(0, 2).sort())
  })

  it('me ?data= dje merr të gjitha vaktet e asaj dite', async () => {
    const user = userEvent.setup()
    const { meals, day } = await due('2026-12-08')
    expect(meals).toHaveLength(day.meals.length)
    await renderPage('/ushqimi/mbyll?data=2026-12-08')
    await user.click(screen.getByRole('button', { name: 'Krejt si në plan' }))
    expect(await screen.findByText(`${meals.length} vakte u regjistruan`)).toBeInTheDocument()
    expect(await eaten('2026-12-08')).toEqual([...meals].sort())
    expect(await live()).toHaveLength(0)
    expect(await screen.findByRole('button', { name: 'U krye' })).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    const { meals } = await due()
    await renderPage()
    expect(screen.getByRole('button', { name: `Close with ${meals.length} meals skipped` })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All as planned' }))
    expect(await screen.findByText(`${meals.length} meals logged`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })
})
