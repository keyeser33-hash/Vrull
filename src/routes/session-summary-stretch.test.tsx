import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { SAMPLE_PROFILE, type TestClock } from './programme-test-setup'

// "Shtrihu" te mbyllja e stërvitjes (V191): krah "Shto kardio", vetëm ditën që u mbyll seanca, me kohën ose me atë që u bë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date(2026, 10, 1, 9, 0) } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  data.store = createLocalStore(createDatabase(`summary-stretch-${crypto.randomUUID()}`), { userId: () => 'u', now: () => data.clock.date })
  return { store: data.store, photos: { timeline: async () => [] }, useLocalQuery: useLocalQueryFor(data.store) }
})

let sessionId = ''
beforeAll(async () => {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock.date)
  data.clock.date = new Date(2026, 10, 8, 18, 0)
  sessionId = await startWorkout(data.store)
  const [bench] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId, slot: bench, setNumber: 1, weightKg: 50, reps: 10, rir: 2 })
  data.clock.date = new Date(2026, 10, 8, 19, 0)
  await finishWorkout(data.store, sessionId)
})
afterEach(async () => {
  cleanup()
  await act(() => language.set('sq'))
})

function Where() {
  const { pathname, search } = useLocation()
  return <h1>{pathname + search}</h1>
}

async function summary() {
  const { SessionSummaryPage } = await import('./session-summary')
  const router = createMemoryRouter(
    [
      { path: '/seanca/mbyllja/:sessionId', element: <SessionSummaryPage /> },
      { path: '/shtrirja', element: <Where /> },
      { path: '/', element: <h1>Sot</h1> },
    ],
    { initialEntries: [`/seanca/mbyllja/${sessionId}`] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('button', { name: 'Mbaro' }).catch(() => screen.findByRole('button', { name: 'Done' }))
}

describe('mbyllja e stërvitjes · shtrirja', () => {
  it('seanca e sotme: "Shtrihu" me kohën hap listën e saj, dhe pas shtrirjes thotë sa', async () => {
    const user = userEvent.setup()
    await summary()
    const link = await screen.findByRole('link', { name: /^Shtrihu · rreth \d+ min$/ })
    expect(link.parentElement).toContainElement(screen.getByRole('button', { name: 'Shto kardio' }))
    const { saveStretch } = await import('@/data/stretching')
    await act(() => saveStretch(data.store, '2026-11-08', 240))
    const done = await screen.findByRole('link', { name: 'Shtrirje 4 min' })
    expect(screen.queryByRole('link', { name: /^Shtrihu/ })).not.toBeInTheDocument()
    await user.click(done)
    expect(await screen.findByRole('heading', { name: `/shtrirja?seanca=${sessionId}` })).toBeInTheDocument()
  })

  it('anglisht', async () => {
    await act(() => language.set('en'))
    await summary()
    expect(await screen.findByRole('link', { name: 'Stretched 4 min' })).toBeInTheDocument()
  })

  it('një seancë e një dite tjetër nuk e ka butonin', async () => {
    data.clock.date = new Date(2026, 10, 9, 19, 0)
    await summary()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Shto kardio' })).toBeEnabled())
    // Leximi i shtrirjes mbaron pas atij të kardios: prit një lexim të vetin përpara se të thuhet që mungon.
    const { sessionStretch } = await import('@/data/stretching')
    await act(async () => expect(await sessionStretch(data.store, sessionId)).toBeNull())
    expect(screen.queryByRole('link', { name: /^(Shtrihu|Shtrirje)/ })).not.toBeInTheDocument()
  })
})
