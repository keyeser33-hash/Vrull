import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Kopjo një ditë te Ushqimi (V237b): e mërkurë 9 dhjetor; e hëna ka mëngjes dhe drekë të regjistruara.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`copy-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, db, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const TODAY = '2026-12-09'
const todayRows = () => data.store.where('diary_entries', 'date', TODAY)

describe('Ushqimi › Kopjo një ditë', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
    const { createCustomFood } = await import('@/data/foods')
    const { logFood } = await import('@/data/nutrition')
    const rice = await createCustomFood(data.store, { name: 'Oriz', kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, servingG: 100 })
    await logFood(data.store, { date: '2026-12-07', meal: 'breakfast_1', foodId: rice, grams: 50 })
    await logFood(data.store, { date: '2026-12-07', meal: 'lunch', foodId: rice, grams: 200 })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  async function renderPage(entry = '/ushqimi') {
    const { NutritionPage } = await import('./nutrition')
    const router = createMemoryRouter([{ path: '/ushqimi', element: <NutritionPage /> }], { initialEntries: [entry] })
    render(<RouterProvider router={router} />)
    return router
  }

  it('sot: zgjidhet dita dhe vaktet, shtohen te sot, dhe "Zhbëj" i heq', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Kopjo një ditë' }))
    await user.click(await within(await screen.findByRole('dialog', { name: 'Kopjo një ditë' })).findByRole('button', { name: /7 dhjetor.*2 vakte · 325 kcal/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Kopjo në ditën e sotme' })
    await user.click(await within(sheet).findByRole('checkbox', { name: /Dreka/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Kopjo 1 vakt për sot' }))
    await waitFor(async () => expect((await todayRows()).map((row) => [row.meal, row.grams])).toEqual([['breakfast_1', 50]]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(await screen.findByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await todayRows()).toEqual([]))
  })

  it('te një ditë e shkuar: "Kopjo te sot" kthen te sot; anglisht', async () => {
    const user = userEvent.setup()
    act(() => language.set('en'))
    const router = await renderPage('/ushqimi?data=2026-12-07')
    await user.click(await screen.findByRole('button', { name: 'Copy to today' }))
    const sheet = await screen.findByRole('dialog', { name: 'Copy to today' })
    expect(sheet).toHaveTextContent('Water and supplements are not copied.')
    await user.click(await within(sheet).findByRole('button', { name: 'Copy 2 meals to today' }))
    await waitFor(async () => expect(await todayRows()).toHaveLength(2))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(await screen.findByText(/2 meals copied to today/)).toBeInTheDocument()
  })

  it('një vakt i shënuar sot nis i pazgjedhur, me shënim; edhe në anglisht', async () => {
    const user = userEvent.setup()
    const rice = (await data.store.all('foods')).find((food) => food.name === 'Oriz')!
    const { logFood } = await import('@/data/nutrition')
    for (const row of await todayRows()) await data.store.remove('diary_entries', row.id)
    await logFood(data.store, { date: TODAY, meal: 'breakfast_1', foodId: rice.id, grams: 50 })
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Kopjo një ditë' }))
    await user.click(await within(await screen.findByRole('dialog', { name: 'Kopjo një ditë' })).findByRole('button', { name: /7 dhjetor/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Kopjo në ditën e sotme' })
    const breakfast = await within(sheet).findByRole('checkbox', { name: /Sot ka ushqime/ })
    expect(breakfast).not.toBeChecked()
    expect(within(sheet).getByRole('checkbox', { name: /Dreka/ })).toBeChecked()
    expect(within(sheet).getByRole('button', { name: 'Kopjo 1 vakt për sot' })).toBeEnabled()
    act(() => language.set('en'))
    expect(within(sheet).getByRole('checkbox', { name: /Has food today/ })).not.toBeChecked()
    await user.click(breakfast)
    expect(within(sheet).getByRole('button', { name: 'Copy 2 meals to today' })).toBeEnabled()
  })

  it('pas mesnate fleta dhe butoni thonë datën ku shkojnë vaktet, jo "sot" (V260b); edhe në anglisht', async () => {
    const user = userEvent.setup()
    for (const row of await todayRows()) await data.store.remove('diary_entries', row.id)
    vi.setSystemTime(new Date('2026-12-10T00:30:00'))
    try {
      await renderPage()
      await user.click(await screen.findByRole('button', { name: 'Kopjo një ditë' }))
      await user.click(await within(await screen.findByRole('dialog', { name: 'Kopjo një ditë' })).findByRole('button', { name: /7 dhjetor/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Kopjo te 9 dhjetor' })
      expect(sheet).toHaveTextContent('që ke shënuar te 9 dhjetor')
      expect(sheet).not.toHaveTextContent(/\bsot\b/i)
      expect(await within(sheet).findByRole('button', { name: 'Kopjo 2 vakte te 9 dhjetor' })).toBeEnabled()
      act(() => language.set('en'))
      await user.click(within(sheet).getByRole('button', { name: 'Copy 2 meals to 9 December' }))
      expect(await screen.findByText(/2 meals copied to 9 December/)).toBeInTheDocument()
      await waitFor(async () => expect(await todayRows()).toHaveLength(2))
      // Te një ditë e shkuar edhe butoni i faqes thotë datën.
      cleanup()
      await renderPage('/ushqimi?data=2026-12-07')
      expect(await screen.findByRole('button', { name: 'Copy to 9 December' })).toBeInTheDocument()
    } finally {
      vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    }
  })
})
