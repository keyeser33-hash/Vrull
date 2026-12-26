import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { at, trainedWeeks } from './week-test-setup'

// Progresi të dielën dhe të hënën (Vala 25, V175e, V218a, V220b): vargu i kartës së javës dhe ora e faqes së lënë hapur.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 10, 0) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`progress-clock-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  return { store, photos: { timeline: async () => [] }, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

function setClock(date: Date) {
  data.clock = date
  vi.setSystemTime(date)
}

async function renderPage() {
  const { ProgressPage } = await import('./progress')
  const router = createMemoryRouter([{ path: '/progresi', element: <ProgressPage /> }], { initialEntries: ['/progresi'] })
  render(<RouterProvider router={router} />)
}

/** Del në sfond dhe kthehet, si telefoni i lënë mbi Progresi. */
function leaveAndReturn() {
  const state = vi.spyOn(document, 'visibilityState', 'get')
  for (const value of ['hidden', 'visible'] as const) {
    state.mockReturnValue(value)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
  }
  state.mockRestore()
}

describe('Progresi, ora e javës', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await import('@/data/app-data')
    await trainedWeeks({ store: data.store, setClock })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(cleanup)

  it('e diela 20:30: karta "u mbyll" tregon vargun e asaj jave, si karta që ndahet', async () => {
    setClock(at(8, 11, 20, 30))
    await renderPage()
    const card = await screen.findByRole('link', { name: /2–8 nëntor/ })
    // Java 2–8 (3 nga 4) mbyllet me ditën rezervë: varg 3, si përmbledhja (java e hapur vetë do të thoshte 2).
    expect(card).toHaveTextContent('Vargu 3 javë')
  })

  it('e lënë hapur nga e diela: pas kthimit të hënën "Kjo javë" është në krye', async () => {
    setClock(at(8, 11, 20, 30))
    await renderPage()
    await screen.findByRole('link', { name: /2–8 nëntor/ })
    expect(screen.queryByRole('link', { name: /^Kjo javë/ })).toBeNull()
    setClock(at(9, 11, 9))
    leaveAndReturn()
    expect(await screen.findByRole('link', { name: /^Kjo javë/ })).toHaveTextContent('0 nga 4')
    await waitFor(() => expect(screen.getByRole('link', { name: /2–8 nëntor/ })).toHaveTextContent('Vargu 3 javë'))
  })

  it('e lënë hapur para 20:00: pas kthimit në 20:05 java mbyllet', async () => {
    setClock(at(8, 11, 19, 50))
    await renderPage()
    expect(await screen.findByRole('link', { name: /^Kjo javë/ })).toBeInTheDocument()
    setClock(at(8, 11, 20, 5))
    leaveAndReturn()
    expect(await screen.findByRole('link', { name: /2–8 nëntor/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Kjo javë/ })).toBeNull()
  })
})
