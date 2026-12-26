import { createDatabase } from './db'
import { fillView } from './fill-foods'
import { logFood } from './nutrition'
import { completeOnboarding } from './profile'
import { createLocalStore, type LocalStore } from './store'

// Burimet e "Plotëso makrot" (V205): i njëjti ushqim nga plani dhe nga Lista është një rresht, jo dy propozime të njëjta.
const DATE = '2026-12-24'
const noon = () => new Date(`${DATE}T12:00:00`)

async function setup(): Promise<LocalStore> {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(noon())
  const store = createLocalStore(createDatabase(`fill-foods-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  return store
}
afterEach(() => vi.useRealTimers())

const eggs = { name: 'Vezë', kcal: 143, protein_g: 12.6, carbs_g: 0.7, fat_g: 9.5, serving_g: 50, serving_label: '1 vezë' }

describe('fillView', () => {
  it('veza e planit dhe veza e Listës me të njëjtat vlera hyjnë një herë; një tjetër me vlera të ndryshme mbetet', async () => {
    const store = await setup()
    const rows = await store.insertMany('foods', [
      { ...eggs, source: 'template', source_id: 'vrull:egg' },
      { ...eggs, source: 'catalog', source_id: 'usda-fdc-171287' },
      { ...eggs, name: 'Kos', kcal: 61, protein_g: 10.3, source: 'template', source_id: 'vrull:greek_yogurt' },
      { ...eggs, name: 'Kos', kcal: 95, protein_g: 5, source: 'custom', source_id: null },
    ])
    for (const row of rows) await logFood(store, { date: DATE, meal: 'lunch', foodId: row.id, grams: 100 })
    const { foods } = await fillView(store, noon())
    // Plani i kësaj dite ka vetë veza: mbetet ai rresht, i vetmi me këtë emër.
    expect(new Set(foods.filter((food) => food.name === 'Vezë').map((food) => food.foodId)).size).toBe(1)
    expect(foods.filter((food) => food.source === 'own' && food.name === 'Kos')).toHaveLength(2)
  })
})
