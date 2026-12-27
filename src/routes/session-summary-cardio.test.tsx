import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// "Shto kardio" te mbyllja e stërvitjes (V112): veprim dytësor; data është dita e ushqimit e mbylljes së seancës.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 19, 0) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`summary-cardio-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

let ready = false
async function onboarded() {
  await import('@/data/app-data')
  if (ready) return
  const { completeOnboarding } = await import('@/data/profile')
  data.clock = new Date(2026, 10, 1, 9, 0)
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => data.clock)
  ready = true
}

/** Seanca mbyllet me një set: pa asnjë nuk mbyllet (V251b). */
async function doneWorkout(id: string) {
  const { finishWorkout, saveSet, trainingSnapshot } = await import('@/data/training')
  const [slot] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId: id, slot, setNumber: 1, weightKg: 20, reps: 10 })
  await finishWorkout(data.store, id)
}

async function renderSummary(id: string) {
  const { SessionSummaryPage } = await import('./session-summary')
  const router = createMemoryRouter(
    [
      { path: '/seanca/:sessionId/mbyllja', element: <SessionSummaryPage /> },
      { path: '/', element: <h1>Sot</h1> },
    ],
    { initialEntries: [`/seanca/${id}/mbyllja`] },
  )
  render(<RouterProvider router={router} />)
}

describe('mbyllja e stërvitjes · kardio', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  it('"Shto kardio" hap fletën dhe e ruan me ditën e ushqimit të mbylljes (pas mesnate: e djeshmja)', async () => {
    const user = userEvent.setup()
    await onboarded()
    const { startWorkout } = await import('@/data/training')
    // Seanca mbyllet 00:30, para zgjimit: dita e ushqimit është 7 nëntori.
    data.clock = new Date(2026, 10, 7, 23, 0)
    const id = await startWorkout(data.store)
    data.clock = new Date(2026, 10, 8, 0, 30)
    await doneWorkout(id)
    await renderSummary(id)
    const add = await screen.findByRole('button', { name: 'Shto kardio' })
    await waitFor(() => expect(add).toBeEnabled())
    await user.click(add)
    const sheet = await screen.findByRole('dialog', { name: 'Shto kardio' })
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    const { cardioDay } = await import('@/data/cardio')
    await waitFor(async () => expect(await cardioDay(data.store, '2026-11-07')).toHaveLength(1))
    expect(await cardioDay(data.store, '2026-11-08')).toHaveLength(0)
  })

  it('anglisht: "Add cardio" dhe fleta', async () => {
    const user = userEvent.setup()
    await onboarded()
    await act(() => language.set('en'))
    const { startWorkout } = await import('@/data/training')
    data.clock = new Date(2026, 10, 9, 18, 0)
    const id = await startWorkout(data.store)
    data.clock = new Date(2026, 10, 9, 19, 0)
    await doneWorkout(id)
    await renderSummary(id)
    const add = await screen.findByRole('button', { name: 'Add cardio' })
    await waitFor(() => expect(add).toBeEnabled())
    await user.click(add)
    const sheet = await screen.findByRole('dialog', { name: 'Add cardio' })
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })
})
