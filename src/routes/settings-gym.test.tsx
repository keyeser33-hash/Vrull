import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Pajisjet e palestrës (V227c): çdo prekje ruhet, dhe hapat i marrin seanca dhe peshat e javës.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`gym-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-21T10:00:00Z') })
  data.store = store
  data.db = db
  return { store, useAppUpdate: () => ({ status: 'idle' }), updater: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

beforeEach(async () => {
  await import('@/data/app-data')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
})
afterEach(() => language.set('sq'))

async function renderPage() {
  const { GymPage } = await import('./settings-gym')
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <GymPage /> }])} />)
}

it('disqet, hapat dhe dumbbell-i më i rëndë ruhen dhe dalin te motori', async () => {
  const user = userEvent.setup()
  const { trainingHistory } = await import('@/data/training')
  await renderPage()

  const plates = await screen.findByRole('group', { name: 'Disqet' })
  const plate = (name: RegExp) => within(plates).getByRole('button', { name })
  expect(plate(/^0,5.kg$/)).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText(/Shufra rritet me 2,5.kg/)).toBeInTheDocument()
  await user.click(plate(/^1,25.kg$/))
  expect(await screen.findByText(/Shufra rritet me 5.kg/)).toBeInTheDocument()
  expect((await trainingHistory(data.store)).weightSteps).toMatchObject({ barbell: 5, ez_bar: 5 })

  await user.click(within(screen.getByRole('radiogroup', { name: 'Hapi i dumbbell-ave' })).getByRole('radio', { name: /^2,5.kg$/ }))
  await user.click(within(screen.getByRole('radiogroup', { name: 'Hapi i kabllove' })).getByRole('radio', { name: /^2,5.kg$/ }))
  await user.click(screen.getByRole('button', { name: /^Dumbbell-i më i rëndë/ }))
  const sheet = screen.getByRole('dialog', { name: 'Dumbbell-i më i rëndë' })
  await user.type(within(sheet).getByRole('textbox'), '999')
  await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
  expect(sheet).toHaveTextContent('Shkruaj një peshë mes 1 dhe 200.')
  await user.clear(within(sheet).getByRole('textbox'))
  await user.type(within(sheet).getByRole('textbox'), '32,5')
  await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))

  await waitFor(async () => expect((await trainingHistory(data.store)).maxDumbbellKg).toBe(32.5))
  expect((await trainingHistory(data.store)).weightSteps).toMatchObject({ dumbbell: 2.5, cable: 2.5 })
  expect(await screen.findByRole('button', { name: /^Dumbbell-i më i rëndë, 32,5.kg$/ }, { timeout: 10_000 })).toBeInTheDocument()

  language.set('en')
  expect(await screen.findByRole('heading', { name: 'Gym equipment' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Plates' })).toBeInTheDocument()
})
