import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Fleta e një vakti të ruajtur (V178): prekja e dyfishtë e kryen veprimin një herë, dhe një emër i zënë nuk ruhet.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`own-meal-sheets-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

describe('Fleta e vaktit të ruajtur', () => {
  beforeEach(async () => {
    await import('@/data/app-data')
    for (const table of ['recipes', 'recipe_items', 'foods'] as const) for (const row of await data.store.all(table)) await data.store.remove(table, row.id)
  })
  afterEach(() => language.set('sq'))

  async function save(name: string) {
    const { createCustomFood } = await import('@/data/foods')
    const { saveOwnMeal } = await import('@/data/own-meals')
    const foodId = await createCustomFood(data.store, { name: `Buka e ${name}`, kcal: 250, proteinG: 9, carbsG: 50, fatG: 1 })
    await saveOwnMeal(data.store, name, [{ foodId, name, sourceId: null, grams: 80, servings: null, kcal: 200, proteinG: 7 }])
  }
  const names = async () => (await (await import('@/data/own-meals')).ownMeals(data.store)).map((meal) => meal.name)

  async function openSheet(name: string) {
    const { OwnMealSheet } = await import('./own-meal-sheets')
    const { ownMeals } = await import('@/data/own-meals')
    const onClose = vi.fn()
    render(<OwnMealSheet meal={(await ownMeals(data.store)).find((meal) => meal.name === name)!} onClose={onClose} />)
    return onClose
  }

  it('"Ruaj emrin" me prekje të dyfishtë e mbyll fletën një herë', async () => {
    const user = userEvent.setup()
    await save('Dreka')
    const onClose = await openSheet('Dreka')
    await user.type(screen.getByLabelText('Emri i vaktit'), ' e punës')
    await user.dblClick(screen.getByRole('button', { name: 'Ruaj emrin' }))
    await waitFor(async () => expect(await names()).toEqual(['Dreka e punës']))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('"Hiqe" me prekje të dyfishtë: "Zhbëj" e kthen vaktin, dhe vetë "Zhbëj" ekzekutohet një herë', async () => {
    const user = userEvent.setup()
    await save('Dreka')
    const onClose = await openSheet('Dreka')
    await user.dblClick(screen.getByRole('button', { name: 'Hiqe nga vaktet e mia' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Dreka u hoq. Ditari nuk ndryshon.')
    expect(await names()).toEqual([])
    await user.dblClick(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await names()).toEqual(['Dreka']))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('emri i një vakti tjetër: fleta e thotë dhe butoni fiket; emri i vet me shkrim tjetër lejohet', async () => {
    const user = userEvent.setup()
    await save('Dreka')
    await save('Darka e shpejtë')
    await openSheet('Dreka')
    const field = screen.getByLabelText('Emri i vaktit')
    const button = screen.getByRole('button', { name: 'Ruaj emrin' })
    await user.clear(field)
    await user.type(field, 'darka e shpejte')
    expect(await screen.findByText('E ke tashmë një vakt me këtë emër.')).toBeInTheDocument()
    expect(button).toBeDisabled()
    await user.type(field, '{Enter}')
    expect(await names()).toEqual(['Darka e shpejtë', 'Dreka'])
    await user.clear(field)
    await user.type(field, 'DREKA')
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.queryByText('E ke tashmë një vakt me këtë emër.')).toBeNull()
  })

  it('emri i zënë në anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await save('Lunch')
    await save('Dinner')
    await openSheet('Lunch')
    await user.clear(screen.getByLabelText('Meal name'))
    await user.type(screen.getByLabelText('Meal name'), 'dinner')
    expect(await screen.findByText('You already have a meal with this name.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save the name' })).toBeDisabled()
  })
})
