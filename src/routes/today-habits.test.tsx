import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Zakonet te Sot (V122): rreshti "2 nga 3 zakone", fleta e ditës me shenjë me një prekje (done false kur hiqet), pa rresht
// pa zakone sot, dhe anglishtja. Sot është e diela 8 nëntor 2026 (dita ISO 7), 10:00.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 10, 0) }))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const USER = '11111111-1111-4111-8111-111111111111'
const at = (day: number, month: number, hours = 10) => new Date(2026, month - 1, day, hours, 0)
const PROFILE = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }
const DAY = '2026-11-08'

async function setup() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = at(25, 10, 9)
  data.store = createLocalStore(createDatabase(`habits-ui-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, PROFILE, () => data.clock)
  data.clock = at(8, 11)
  return data.store
}

async function renderRow() {
  const { useLocalQuery, store } = await import('@/data/app-data')
  const { todayView } = await import('@/data/today')
  const { TodayHabits } = await import('./today-habits')
  function Host() {
    const view = useLocalQuery(() => todayView(store), [])
    return view ? <TodayHabits view={view} /> : null
  }
  const router = createMemoryRouter([{ path: '/', element: <Host /> }], { initialEntries: ['/'] })
  render(<RouterProvider router={router} />)
  return router
}

async function seed() {
  const { addHabit, setHabitDone } = await import('@/data/habits')
  const sugar = (await addHabit(data.store, { name: 'Pa sheqer', days: [1, 2, 3, 4, 5, 6, 7] }))!
  const stretch = (await addHabit(data.store, { name: 'Shtrirje 10 min', days: [7] }))!
  const weekday = (await addHabit(data.store, { name: 'Hapa', days: [1, 2] }))!
  await setHabitDone(data.store, sugar, DAY, true)
  return { sugar, stretch, weekday }
}

describe('zakonet te Sot', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  it('pa zakone nuk del asnjë rresht', async () => {
    await setup()
    await renderRow()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText(/zakon/)).toBeNull()
  })

  it('numëron vetëm zakonet e sotme; prekja i shënon dhe i heq (done false)', async () => {
    const user = userEvent.setup()
    await setup()
    const ids = await seed()
    await renderRow()
    const row = await screen.findByRole('button', { name: /1 nga 2 zakone/ })
    await user.click(row)
    const sheet = await screen.findByRole('dialog', { name: 'Zakonet e ditës' })
    // Lista e fletës vjen pas të dhënave: së pari prit zakonin e sotëm, pastaj kontrollo që mungon ai i së hënës.
    const stretch = await within(sheet).findByRole('checkbox', { name: 'Shtrirje 10 min' })
    expect(within(sheet).queryByRole('checkbox', { name: 'Hapa' })).toBeNull()
    expect(stretch).toHaveAttribute('aria-checked', 'false')
    await user.click(stretch)
    await waitFor(() => expect(within(sheet).getByRole('checkbox', { name: 'Shtrirje 10 min' })).toHaveAttribute('aria-checked', 'true'))
    expect(await screen.findByText('2 nga 2 zakone')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Pa sheqer' }))
    await waitFor(() => expect(within(sheet).getByRole('checkbox', { name: 'Pa sheqer' })).toHaveAttribute('aria-checked', 'false'))
    const { habitLogsBetween } = await import('@/data/habits')
    const logs = await habitLogsBetween(data.store, DAY, DAY)
    expect(logs.find((log) => log.habitId === ids.sugar)?.done).toBe(false)
    expect(await data.store.all('habit_logs')).toHaveLength(2)
  })

  it('anglisht: "1 of 2 habits" dhe fleta', async () => {
    await setup()
    await seed()
    await act(() => language.set('en'))
    await renderRow()
    expect(await screen.findByRole('button', { name: /1 of 2 habits/ })).toBeInTheDocument()
  })
})
