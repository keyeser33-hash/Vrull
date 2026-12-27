import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ACCOUNT_PHONE_KEYS } from '@/data/account'
import { DRAFT_KEY } from '@/data/dish-draft'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Faqja e gatimit (V240): drafti, ruajtja nga kërkimi, porcionet e mbetura; shqip dhe anglisht.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`dish-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, db, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

// Mock-u i `app-data` krijon store-in kur importohet për herë të parë.
beforeAll(async () => {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' })
})

afterEach(() => {
  localStorage.clear()
  language.set('sq')
})

async function beans() {
  const { createCustomFood } = await import('@/data/foods')
  return createCustomFood(data.store, { name: 'Fasule të thata', kcal: 330, proteinG: 22, carbsG: 60, fatG: 1 })
}

async function renderPage(entries: (string | { pathname: string; state: unknown })[] = ['/ushqimi/gatimi/i-ri']) {
  const { DishPage } = await import('./dish')
  const router = createMemoryRouter(
    [
      { path: '/ushqimi/gatimi/:dishId', element: <DishPage /> },
      { path: '/ushqimi/shto/:meal', element: <h1>Kërko</h1> },
      { path: '/ushqimi', element: <h1>Ushqimi</h1> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

it('drafti mbetet pas largimit dhe gatimi i ri hap sasinë te kërkimi', async () => {
  await beans()
  const user = userEvent.setup()
  const from = '/ushqimi/shto/lunch?data=2026-11-18'
  const first = await renderPage([{ pathname: '/ushqimi/gatimi/i-ri', state: { from } }])
  await user.type(await screen.findByLabelText('Emri i gatimit'), 'Fasule')
  await user.click(screen.getByRole('button', { name: 'Kërko' }))
  const sheet = await screen.findByRole('dialog', { name: 'Shto përbërës' })
  await user.type(within(sheet).getByRole('searchbox'), 'thata')
  await user.click(await within(sheet).findByRole('button', { name: /Fasule të thata/ }))
  await user.type(await screen.findByLabelText('Gramët e Fasule të thata'), '500')
  await user.type(screen.getByLabelText('Pesha e gatuar (g)'), '2000')
  first.unmount()

  // App-i u mbyll: faqja e hapur sërish ka gjithçka.
  const second = await renderPage([{ pathname: '/ushqimi/gatimi/i-ri', state: { from } }])
  expect(await screen.findByLabelText('Emri i gatimit')).toHaveValue('Fasule')
  expect(screen.getByLabelText('Gramët e Fasule të thata')).toHaveValue('500')
  await user.type(screen.getByLabelText('Numri i porcioneve'), '5')
  expect(screen.getByRole('table')).toHaveTextContent('Kalori83')
  expect(screen.getByText(/Uji në tenxhere dhe avullimi/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Ruaj gatimin' }))
  await waitFor(() => expect(second.router.state.location.pathname).toBe('/ushqimi/shto/lunch'))
  expect(second.router.state.location.search).toMatch(/data=2026-11-18&ndrysho=sasia&ushqimi=/)
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull()
})

it('pa emër ose pa përbërës nuk ruhet dhe thuhet pse', async () => {
  const user = userEvent.setup()
  await renderPage()
  await user.click(await screen.findByRole('button', { name: 'Ruaj gatimin' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Jepi gatimit një emër.')
})

it('gatimi i ruajtur në anglisht: porcionet, përbërësit me tekst, heqja dhe "Undo"', async () => {
  language.set('en')
  const id = await beans()
  const { saveDish } = await import('@/data/dishes')
  const dish = await saveDish(data.store, { name: 'Pilaf me pulë', items: [{ foodId: id, grams: 400 }], cookedG: null, potG: null, servings: 4 }, '1 portion')
  const user = userEvent.setup()
  await renderPage(['/ushqimi', `/ushqimi/gatimi/${dish}`])
  expect(await screen.findByText('4 of 4 portions left')).toBeInTheDocument()
  expect(screen.getByText(/With no cooked weight/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'As text' }))
  const sheet = await screen.findByRole('dialog', { name: 'Ingredients as text' })
  await user.type(within(sheet).getByRole('textbox'), '250 g fasule të thata')
  const read = within(sheet).getByRole('button', { name: 'Read' })
  await waitFor(() => expect(read).toBeEnabled(), { timeout: 20000 })
  await user.click(read)
  await waitFor(() => expect(screen.getAllByLabelText(/Grams of/)).toHaveLength(2))
  await user.click(screen.getByRole('button', { name: 'Remove dish' }))
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(await screen.findByText('4 of 4 portions left')).toBeInTheDocument()
}, 40000)

it('drafti i gatimit hiqet bashkë me kopjet e llogarisë', () => {
  expect(ACCOUNT_PHONE_KEYS).toContain(DRAFT_KEY)
})

it('një draft me përbërës që nuk gjendet më thotë pse nuk ruhet', async () => {
  const item = { key: 'a', foodId: '33333333-3333-4333-8333-333333333333', name: 'Qepë', sourceId: null, grams: '100', per100: { kcal: 40, proteinG: 1, carbsG: 9, fatG: 0 } }
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ 'i-ri': { name: 'Supë', items: [item], cooked: '', pot: '', servings: '' } }))
  const user = userEvent.setup()
  await renderPage()
  await user.click(await screen.findByRole('button', { name: 'Ruaj gatimin' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Nuk gjendet më: Qepë.')
})

it('ndryshimet e paruajtura thuhen, edhe kur gatimi u ndryshua ndërkohë', async () => {
  const id = await beans()
  const { saveDish } = await import('@/data/dishes')
  const input = { name: 'Gjellë', items: [{ foodId: id, grams: 400 }], cookedG: null, potG: null, servings: 4 }
  const dish = await saveDish(data.store, input, '1 porcion')
  const user = userEvent.setup()
  const first = await renderPage([`/ushqimi/gatimi/${dish}`])
  await user.type(await screen.findByLabelText('Gramët e Fasule të thata'), '0')
  expect(screen.getByText('Ke ndryshime të paruajtura.')).toBeInTheDocument()
  first.unmount()
  // Një telefon tjetër e ruan gatimin.
  await saveDish(data.store, { ...input, id: dish, items: [{ foodId: id, grams: 600 }] }, '1 porcion')
  await renderPage([`/ushqimi/gatimi/${dish}`])
  expect(await screen.findByText(/Gatimi u ruajt ndërkohë/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Hidh ndryshimet' }))
  expect(screen.getByLabelText('Gramët e Fasule të thata')).toHaveValue('600')
  expect(screen.queryByText(/Gatimi u ruajt ndërkohë/)).not.toBeInTheDocument()
})

it('fleta e sasisë e një gatimi e thotë porcionin në gjuhën e app-it', async () => {
  language.set('en')
  const { AmountSheet } = await import('@/components/food/amount-sheet')
  const item = { foodId: 'x', name: 'Fasule', source: 'custom' as const, sourceId: 'dish:r1', per100: { kcal: 80, proteinG: 5, carbsG: 14, fatG: 0 }, servingG: 400, servingLabel: '1 porcion', grams: 400, servings: null }
  render(<AmountSheet item={item} mode="add" left={null} onClose={() => {}} onSubmit={() => {}} />)
  expect(await screen.findByRole('button', { name: /serving.*400/ })).toBeInTheDocument()
  expect(screen.queryByText(/porcion/)).not.toBeInTheDocument()
})

it.each(['sq', 'en'] as const)('gatimi pa recetë thotë çfarë ndodhi dhe kthehet me po ato vlera (%s)', async (lang) => {
  language.set(lang)
  const { saveDish } = await import('@/data/dishes')
  const { foodById, isEditableFood } = await import('@/data/foods')
  const id = await saveDish(data.store, { name: `Byrek ${lang}`, items: [{ foodId: await beans(), grams: 200 }], cookedG: null, potG: null, servings: 2 }, '1 porcion')
  const recipeId = (await foodById(data.store, id))!.sourceId!.slice('dish:'.length)
  await data.store.remove('recipes', recipeId)
  const user = userEvent.setup()
  await renderPage([`/ushqimi/gatimi/${id}`])
  expect(await screen.findByText(lang === 'sq' ? /u hoqën nga një telefon/ : /older version removed/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: lang === 'sq' ? 'Hiq gatimin' : /Remove/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: lang === 'sq' ? 'Rikthe me këto vlera' : 'Restore with these values' }))
  expect(await screen.findByRole('status')).toHaveTextContent(lang === 'sq' ? 'U kthye si ushqim yti' : 'Restored as your own food')
  const food = (await foodById(data.store, id))!
  expect(food).toMatchObject({ kcal: 330, servingG: 100 })
  expect(isEditableFood(food)).toBe(true)
})

it.each(['sq', 'en'] as const)('receta që s\'ka ardhur ende: pret, pa "Rikthe" (%s)', async (lang) => {
  language.set(lang)
  const { saveDish } = await import('@/data/dishes')
  const { db } = (await import('@/data/app-data')) as unknown as { db: import('@/data/db').LocalDatabase }
  const { foodById } = await import('@/data/foods')
  const id = await saveDish(data.store, { name: `Tavë ${lang}`, items: [{ foodId: await beans(), grams: 200 }], cookedG: null, potG: null, servings: 2 }, '1 porcion')
  await db.recipes.delete((await foodById(data.store, id))!.sourceId!.slice('dish:'.length))
  // Kujtesa e tabelës e sheh fshirjen pas një shkrimi.
  await data.store.put('foods', { id, name: `Tavë ${lang}` })
  await renderPage([`/ushqimi/gatimi/${id}`])
  expect(await screen.findByText(lang === 'sq' ? /nuk kanë ardhur ende/ : /have not reached this phone/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: lang === 'sq' ? 'Rikthe me këto vlera' : 'Restore with these values' })).not.toBeInTheDocument()
})
