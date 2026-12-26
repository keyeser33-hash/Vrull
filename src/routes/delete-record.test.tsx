import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { UndoNotice } from '@/components/layout/undo-notice'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { undoNotice } from '@/lib/undo-notice'

// "Fshi setin" dhe "Fshi stërvitjen" te historiku (V222): pyetja te e njëjta fletë, kthimi nga erdhe dhe "Zhbëj".
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 9, 24, 9, 0) }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function seed(reps: number[]) {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  data.clock = new Date(2026, 9, 24, 9, 0)
  data.store = createLocalStore(createDatabase(`delete-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => data.clock)
  data.clock = new Date(2026, 9, 25, 17, 15)
  const snapshot = (await trainingSnapshot(data.store))!
  const sessionId = await startWorkout(data.store)
  for (const [index, count] of reps.entries()) {
    data.clock = new Date(2026, 9, 25, 17, 16 + index)
    await saveSet(data.store, { sessionId, slot: snapshot.plan.slots[0], setNumber: index + 1, weightKg: 50, reps: count, rir: 2, technique: 'none' })
  }
  data.clock = new Date(2026, 9, 25, 18, 15)
  await finishWorkout(data.store, sessionId)
  return sessionId
}

async function renderAt(id: string) {
  const { HistoryPage, PastSessionPage } = await import('./history')
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <Outlet />
            <UndoNotice />
          </>
        ),
        children: [
          { path: '/progresi/historiku', element: <HistoryPage /> },
          { path: '/progresi/historiku/:sessionId', element: <PastSessionPage /> },
        ],
      },
    ],
    { initialEntries: ['/progresi/historiku', `/progresi/historiku/${id}`], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const sets = () => data.store.all('set_logs')

describe('fshirja te historiku', () => {
  afterEach(() => {
    cleanup()
    undoNotice.clear()
    language.set('sq')
  })

  it('"Fshi setin": pyet te fleta, mbyllet, dhe "Zhbëj" e kthen', async () => {
    const user = userEvent.setup()
    const router = await renderAt(await seed([12, 11, 10]))
    await user.click(await screen.findByRole('button', { name: 'Ndrysho një set' }))
    // Në mënyrën e ndryshimit nuk ofrohet fshirja e gjithë stërvitjes.
    expect(screen.queryByRole('button', { name: 'Fshi stërvitjen' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Ndrysho setin 2 / }))
    const sheet = screen.getByRole('dialog', { name: 'Ndrysho setin 2' })
    await user.click(within(sheet).getByRole('button', { name: 'Fshi setin' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Seti 2 hiqet nga historiku.')
    expect(await sets()).toHaveLength(3)
    await user.click(within(sheet).getByRole('button', { name: 'Po, fshi setin' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.search).toBe('?ndrysho=1')
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Ndrysho setin \d / })).toHaveLength(2))
    expect(screen.getByRole('button', { name: /^Ndrysho setin 2 .*× 10$/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Seti u fshi')
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Ndrysho setin \d / })).toHaveLength(3))
  })

  it('"Fshi stërvitjen": thotë setet dhe "Ktheje", kthen te historiku, "Zhbëj" e kthen', async () => {
    const user = userEvent.setup()
    const id = await seed([12, 11])
    const router = await renderAt(id)
    await user.click(await screen.findByRole('button', { name: 'Fshi stërvitjen' }))
    const sheet = screen.getByRole('dialog', { name: 'Fshi stërvitjen' })
    expect(sheet).toHaveTextContent('Fshihen 2 sete.')
    expect(sheet).toHaveTextContent('Te Programi e bën sërish me "Ktheje te radha".')
    await user.click(within(sheet).getByRole('button', { name: 'Po, fshi stërvitjen' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Ende pa seanca' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi/historiku')
    expect(await sets()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ende pa seanca' })).toBeNull())
    await waitFor(async () => expect(await sets()).toHaveLength(2))
    await router.navigate(`/progresi/historiku/${id}`)
    expect(await screen.findByRole('group', { name: '2 sete pune' })).toBeInTheDocument()
  })

  it('seti i vetëm ofron "Fshi stërvitjen", edhe nga mënyra e ndryshimit kthehet nga erdhe; anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    const router = await renderAt(await seed([12]))
    await user.click(await screen.findByRole('button', { name: 'Edit a set' }))
    await user.click(screen.getByRole('button', { name: /^Edit set 1 / }))
    const sheet = screen.getByRole('dialog', { name: 'Edit set 1' })
    expect(within(sheet).queryByRole('button', { name: 'Delete set' })).toBeNull()
    await user.click(within(sheet).getByRole('button', { name: 'Delete workout' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('1 set will be deleted.')
    await user.click(within(sheet).getByRole('button', { name: 'Yes, delete the workout' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'No sessions yet' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi/historiku')
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('status')).toHaveTextContent('Workout deleted')
  })

  it('faqja e hapur për një seancë të fshirë thotë që nuk ekziston më', async () => {
    const id = await seed([12])
    await renderAt(id)
    expect(await screen.findByRole('button', { name: 'Fshi stërvitjen' })).toBeInTheDocument()
    const { deleteSession } = await import('@/data/history')
    await deleteSession(data.store, id)
    expect(await screen.findByText('Kjo seancë nuk ekziston më.')).toBeInTheDocument()
  })
})
