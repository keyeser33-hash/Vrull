import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// V200: grupet e Cilësimeve shfaqen bashkë; çelësi "A e dije?" mbahet me dorë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
const facts = vi.hoisted(() => ({ resolve: null as unknown as (on: boolean) => void, reject: null as unknown as (error: Error) => void }))
vi.mock('@/data/learn', async (original) => ({
  ...(await original<typeof import('@/data/learn')>()),
  factsEnabled: () => new Promise<boolean>((resolve, reject) => Object.assign(facts, { resolve, reject })),
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`settings-gate-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    db,
    store,
    useAuth: () => ({ status: 'signed_in', userId: '11111111-1111-4111-8111-111111111111', email: 'une@example.com', admin: false, live: true }),
    useSyncStatus: () => ({ syncing: false }),
    usePendingChanges: () => 0,
    updatesSupported: () => false,
    useAppUpdate: () => ({ status: 'idle' }),
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

async function open() {
  const { SettingsPage } = await import('./settings')
  const router = createMemoryRouter([{ path: '/cilesimet', element: <SettingsPage /> }], { initialEntries: ['/cilesimet'] })
  render(<RouterProvider router={router} />)
}
const settle = () => act(() => new Promise((done) => setTimeout(done, 300)))
const theme = (name: RegExp) => screen.queryByRole('link', { name })

describe('Cilësimet shfaqen të tëra (V200)', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  afterEach(() => act(() => language.set('sq')))

  it('asnjë grup derisa mbaron leximi i fundit', async () => {
    await open()
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'Cilësimet' })).toBeInTheDocument()
    expect(theme(/^Pamja dhe gjuha/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Oraret/ })).toBeNull()
    await act(async () => facts.resolve(true))
    expect(theme(/^Pamja dhe gjuha/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Oraret/ })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /A e dije/ })).toBeInTheDocument()
  })

  it('një lexim që dështon e lë grupin jashtë dhe pjesa tjetër del (anglisht)', async () => {
    act(() => language.set('en'))
    await open()
    await act(async () => facts.reject(new Error('lexim')))
    await settle()
    expect(theme(/^Appearance and language/)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Did you know/ })).toBeNull()
  })
})
