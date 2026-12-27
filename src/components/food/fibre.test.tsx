import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { NutritionDay } from '@/data/nutrition'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { AmountSheet } from './amount-sheet'
import { CustomFoodSheet } from './custom-food-sheet'
import { DayHero } from './day-summary'
import { MemoryRouter } from 'react-router'

// Fibra në ekran (V246): te karta e ditës dhe te "Ushqim i ri".
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`fibre-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const TODAY = '2026-12-09'

describe('Fibra', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:00:00'))
    await import('@/data/app-data')
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => act(() => language.set('sq')))

  it('"Ushqim i ri" e ruan fibrën kur jepet', async () => {
    const user = userEvent.setup()
    const created = vi.fn()
    render(<CustomFoodSheet initialName="Bukë thekre" onClose={() => {}} onCreated={created} />)
    for (const [label, value] of [['Kcal', '250'], ['Proteina, g', '9'], ['Karbohidrate, g', '44'], ['Yndyrë, g', '3']]) {
      await user.type(screen.getByRole('textbox', { name: label }), value)
    }
    await user.type(screen.getByRole('textbox', { name: 'Fibra, g (me dëshirë)' }), '5,8')
    await user.click(screen.getByRole('button', { name: 'Ruaj ushqimin' }))
    await waitFor(() => expect(created).toHaveBeenCalled())
    expect((await data.store.get('foods', created.mock.calls[0][0]))?.fiber_g).toBe(5.8)
  })

  it('karta e ditës mbledh fibrën dhe emërton ushqimet pa vlerë', async () => {
    const { createCustomFood } = await import('@/data/foods')
    const { logFood, nutritionDay } = await import('@/data/nutrition')
    const values = { kcal: 100, proteinG: 5, carbsG: 10, fatG: 2 }
    const bread = await createCustomFood(data.store, { name: 'Bukë', ...values, fiberG: 6 })
    const kos = await createCustomFood(data.store, { name: 'Kos', ...values })
    await logFood(data.store, { date: TODAY, meal: 'lunch', foodId: bread, grams: 200 })
    await logFood(data.store, { date: TODAY, meal: 'lunch', foodId: kos, grams: 150 })
    const day: NutritionDay = await nutritionDay(data.store, TODAY, new Date('2026-12-09T12:00:00'))
    render(
      <MemoryRouter>
        <DayHero day={day} onToast={() => {}} />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Fibra: 12 g')).toBeInTheDocument()
    expect(screen.getByText('1 shënim pa vlerë fibre: Kos')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('Fibre: 12 g')).toBeInTheDocument()
    expect(screen.getByText('1 entry without a fibre value: Kos')).toBeInTheDocument()
  })

  it('faqja e sasisë tregon fibrën e porcionit dhe e ndryshon me sasinë', async () => {
    const user = userEvent.setup()
    const { createCustomFood } = await import('@/data/foods')
    const id = await createCustomFood(data.store, { name: 'Tërshërë', kcal: 370, proteinG: 13, carbsG: 60, fatG: 7, fiberG: 10 })
    const item = { foodId: id, name: 'Tërshërë', source: 'custom' as const, sourceId: null, grams: 80, servings: null, servingG: null, servingLabel: null, per100: { kcal: 370, proteinG: 13, carbsG: 60, fatG: 7 } }
    render(<AmountSheet item={item} mode="add" left={null} onClose={() => {}} onSubmit={() => {}} />)
    expect(await screen.findByText('Fibra: 8 g')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '10 g më shumë' }))
    expect(screen.getByText('Fibra: 9 g')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('Fibre: 9 g')).toBeInTheDocument()
  })
})
