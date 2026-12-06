import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { saveCycle, setCycleTracking, startCycle } from '@/data/cycle'
import type { TodayView } from '@/data/today'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Rreshti i ciklit te Sot (V124) dhe shënimi te gatishmëria: vetëm i ndezur dhe me të paktën një cikël.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const store = createLocalStore(createDatabase(`cycle-today-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-09T10:00:00') })
  await completeOnboarding(store, { weightKg: 60, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:10', sleepTime: '01:10' }, () => new Date('2026-12-09T10:00:00'))
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

beforeEach(async () => {
  await import('@/data/app-data')
  const { settingsRow } = await import('@/data/settings-row')
  for (const row of await data.store.all('cycle_logs')) await data.store.remove('cycle_logs', row.id)
  const settings = await settingsRow(data.store)
  if (settings) await data.store.put('user_settings', { id: settings.id, cycle_tracking: false, sex: null })
})
afterEach(() => language.set('sq'))

const view = { date: '2026-12-05' } as TodayView

async function renderRow() {
  const { TodayCycle } = await import('./today-cycle')
  const { ReadinessCycleNote } = await import('./readiness-cycle-note')
  const router = createMemoryRouter([
    { path: '/', element: (<><TodayCycle view={view} /><ReadinessCycleNote date={view.date} /></>) },
    { path: '/cilesimet/cikli', element: <h1>Cikli</h1> },
  ])
  render(<RouterProvider router={router} />)
  return router
}

describe('TodayCycle', () => {
  it('nuk del i fikur, as i ndezur pa cikël', async () => {
    await startCycle(data.store, '2026-11-24')
    await renderRow()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('link')).toBeNull()
    await setCycleTracking(data.store, true)
    await data.store.remove('cycle_logs', (await data.store.all('cycle_logs'))[0].id)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('i ndezur me cikël: "Dita 12 · folikulare", shënimi dhe lidhja te Cikli', async () => {
    await setCycleTracking(data.store, true)
    await startCycle(data.store, '2026-11-24')
    const router = await renderRow()
    const link = await screen.findByRole('link', { name: 'Dita 12 · folikulare' })
    expect(link).toHaveAttribute('href', '/cilesimet/cikli')
    expect(await screen.findByText('Faza folikulare: shëno si ndihesh')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('anglisht dhe faza e panjohur', async () => {
    language.set('en')
    await setCycleTracking(data.store, true)
    await startCycle(data.store, '2026-11-24')
    await renderRow()
    expect(await screen.findByRole('link', { name: 'Day 12 · follicular' })).toBeInTheDocument()
    await saveCycle(data.store, { start: '2026-10-01', end: null })
    await saveCycle(data.store, { start: '2026-10-29', end: null })
    expect(await screen.findByText('Day 12 · follicular')).toBeInTheDocument()
  })
})
