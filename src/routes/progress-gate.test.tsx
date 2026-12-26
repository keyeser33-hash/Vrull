import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { WeekNow } from '@/data/week-now'
import type { LocalStore } from '@/data/store'

// V200: pjesët e Progresit shfaqen bashkë. "Kjo javë" dhe forca mbahen me dorë, që të mbarojnë kur thotë prova.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
type Held<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void }
const held = vi.hoisted(() => ({ week: null as unknown as Held<unknown>, training: null as unknown as Held<unknown> }))
function hold<T>(): Held<T> {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((ok, no) => ((resolve = ok), (reject = no)))
  return { promise, resolve, reject }
}
vi.mock('@/data/week-now', () => ({ weekNow: () => held.week.promise }))
vi.mock('@/data/progress', async (original) => ({ ...(await original<typeof import('@/data/progress')>()), progressStart: async () => ({ empty: false, weightKg: 80 }), trainingProgress: () => held.training.promise }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`progress-gate-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, photos: { timeline: async () => [] }, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const WEEK: WeekNow = {
  monday: '2026-11-09',
  training: { done: 1, target: 4 },
  food: null,
  water: null,
  proteinDays: null,
  outlook: { kind: 'next', training: 3, food: 0, water: 0 },
  cardio: { minutes: 0, done: 0, goal: 150 },
  complete: false,
}
const TRAINING = { strength: [], main: [], average: null, volume: [], compliance: [] }

async function open() {
  const { ProgressPage } = await import('./progress')
  const router = createMemoryRouter([{ path: '/progresi', element: <ProgressPage /> }], { initialEntries: ['/progresi'] })
  render(<RouterProvider router={router} />)
}
/** Të gjitha leximet e tjera mbarojnë brenda kësaj pritjeje; e mbajtura jo. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 300)))
const weightSection = () => screen.queryByRole('region', { name: 'Pesha' })
const thisWeek = () => screen.queryByRole('link', { name: /^Kjo javë/ })

describe('Progresi shfaqet i tëri (V200)', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { saveMeasurement } = await import('@/data/progress')
    await saveMeasurement(data.store, '2026-11-10', { weight_kg: 80 })
  })
  beforeEach(() => {
    held.week = hold()
    held.training = hold()
  })

  it.each([
    ['java para forcës', ['week', 'training']],
    ['forca para javës', ['training', 'week']],
  ] as const)('%s: asnjë pjesë derisa mbarojnë të gjitha', async (_name, order) => {
    await open()
    await settle()
    expect(weightSection()).toBeNull()
    await act(async () => held[order[0]].resolve(order[0] === 'week' ? WEEK : TRAINING))
    await settle()
    expect(weightSection()).toBeNull()
    expect(thisWeek()).toBeNull()
    await act(async () => held[order[1]].resolve(order[1] === 'week' ? WEEK : TRAINING))
    expect(await screen.findByRole('region', { name: 'Pesha' })).toBeInTheDocument()
    expect(thisWeek()).toBeInTheDocument()
  })

  it('një lexim që dështon e lë pjesën e vet jashtë, jo faqen te skeleti', async () => {
    await open()
    await act(async () => {
      held.week.reject(new Error('lexim'))
      held.training.resolve(TRAINING)
    })
    expect(await screen.findByRole('region', { name: 'Pesha' })).toBeInTheDocument()
    expect(thisWeek()).toBeNull()
  })
})
