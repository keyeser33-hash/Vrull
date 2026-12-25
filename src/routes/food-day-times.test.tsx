import { act, cleanup, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ushqimi dhe mesnata (V207): koha "pas" brenda ditës së ushqimit, stërvitja e asaj date te "Dita" dhe "Mbyll ditën"
// sa dita është ende hapur. Orët e pronarit: zgjimi 08:20, gjumi 01:00 ("Para gjumit" 00:30), stërvitja 18:00 e hënë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  // Fleta "Ndërro" (V204) e lidh Listën me bazën sapo ngarkohet moduli.
  const db = (await import('@/data/db')).createDatabase(`food-times-catalog-${crypto.randomUUID()}`)
  return { store, db, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const USER = '11111111-1111-4111-8111-111111111111'
// E hëna 7 dhjetor 2026.
const at = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00`)

async function setup() {
  vi.setSystemTime(at(1, '09:00'))
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`food-times-${crypto.randomUUID()}`), { userId: () => USER })
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '08:20', sleepTime: '01:00' })
  return data.store
}

async function renderPage(entry = '/ushqimi') {
  cleanup()
  const { NutritionPage } = await import('./nutrition')
  const router = createMemoryRouter(
    [
      { path: '/ushqimi', element: <NutritionPage /> },
      { path: '/seanca/mbyllja/:sessionId', element: <h1>Mbyllja</h1> },
    ],
    { initialEntries: [entry] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('region', { name: 'Dita' }).catch(() => screen.findByRole('region', { name: 'Day' }))
}
const timeline = () => screen.getByRole('region', { name: /^(Dita|Day)$/ })
const workoutRow = async (title: RegExp) => (await within(timeline()).findByText(title)).closest('li')!

async function train(day: number) {
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  vi.setSystemTime(at(day, '18:00'))
  const id = await startWorkout(data.store)
  const [slot] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId: id, slot, setNumber: 1, weightKg: 50, reps: 10 })
  vi.setSystemTime(at(day, '19:00'))
  await finishWorkout(data.store, id)
  return id
}

describe('Ushqimi rreth mesnatës (V207)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(async () => {
    cleanup()
    vi.useRealTimers()
    await act(() => language.set('sq'))
  })

  it('"Para gjumit" 00:30: në 23:45 "pas 45 min", në 00:20 "pas 10 min", në 00:40 "para 10 min"; asnjë numërim për stërvitjen e kaluar', async () => {
    await setup()
    for (const [now, text] of [
      [at(7, '23:45'), /I radhës · pas 45\smin/],
      [at(8, '00:20'), /I radhës · pas 10\smin/],
      [at(8, '00:40'), /I radhës · para 10\smin/],
    ] as const) {
      vi.setSystemTime(now)
      await renderPage()
      expect(screen.getByRole('region', { name: 'Para gjumit' })).toHaveTextContent(text)
      const row = await workoutRow(/^Stërvitja 1$/)
      expect(row).not.toHaveTextContent(/pas \d|para \d/)
    }
  })

  it('pas mesnate "Mbyll ditën" mbetet butoni i madh lart dhe unaza nuk thotë "sot"', async () => {
    await setup()
    const { saveFoodLogging } = await import('@/data/schedule-settings')
    await saveFoodLogging(data.store, 'evening')
    vi.setSystemTime(at(8, '00:30'))
    await renderPage()
    const close = screen.getByRole('link', { name: /^Mbyll ditën/ })
    expect(close).toHaveClass('min-h-button')
    expect(close.compareDocumentPosition(timeline()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(close.compareDocumentPosition(screen.getByRole('region', { name: 'Para gjumit' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('Proteina sot')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Sot:/ })).not.toBeInTheDocument()
  })

  it('rreshti i stërvitjes është i asaj date: e bërë me përmbledhjen e saj, e mbetur, ose e radhës vetëm sot', async () => {
    await setup()
    const id = await train(7)
    vi.setSystemTime(at(7, '21:00'))
    await renderPage()
    let row = await workoutRow(/^Stërvitja 1$/)
    expect(row).toHaveTextContent('e bërë')
    expect(row).not.toHaveTextContent('Stërvitja 2')
    expect(within(row).getByRole('link')).toHaveAttribute('href', `/seanca/mbyllja/${id}`)
    // Dje, ditë stërvitjeje pa seancë.
    vi.setSystemTime(at(9, '12:00'))
    await renderPage('/ushqimi?data=2026-12-08')
    row = await workoutRow(/^Stërvitja nuk u bë$/)
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
    // E hëna e shkuar mbetet me seancën e vet; ajo që vjen nuk e merr numrin e radhës.
    await renderPage('/ushqimi?data=2026-12-07')
    expect(await workoutRow(/^Stërvitja 1$/)).toHaveTextContent('e bërë')
    vi.setSystemTime(at(10, '12:00'))
    await renderPage('/ushqimi?data=2026-12-11')
    expect(await workoutRow(/^Stërvitja$/)).not.toHaveTextContent(/e bërë|pas /)
    act(() => language.set('en'))
    await renderPage('/ushqimi?data=2026-12-07')
    expect(await workoutRow(/^Workout 1$/)).toHaveTextContent('done')
    await renderPage('/ushqimi?data=2026-12-08')
    expect(await workoutRow(/^Workout not done$/)).toBeInTheDocument()
  })

  it('një seancë e bërë në ditë pushimi del me orën kur nisi', async () => {
    await setup()
    await train(9)
    vi.setSystemTime(at(9, '21:00'))
    await renderPage()
    expect(await workoutRow(/^Stërvitja 1$/)).toHaveTextContent('18:00')
  })
})
