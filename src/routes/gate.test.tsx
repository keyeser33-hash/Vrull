import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSyncExternalStore } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AppPhase } from '@/data/phase'
import { language } from '@/i18n/language'
import { AppGate } from './gate'

const mock = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  return {
    phase: 'loading' as AppPhase,
    listeners,
    setPhase(next: AppPhase) {
      mock.phase = next
      listeners.forEach((listener) => listener())
    },
    syncNow: vi.fn(async () => undefined),
    signOut: vi.fn(async () => undefined),
  }
})

vi.mock('@/data/app-data', () => ({
  useAppPhase: () =>
    useSyncExternalStore(
      (listener) => {
        mock.listeners.add(listener)
        return () => mock.listeners.delete(listener)
      },
      () => mock.phase,
    ),
  scheduler: { syncNow: mock.syncNow },
  auth: { signOut: mock.signOut },
  useDataUpgrades: () => undefined,
  useReminderPlanner: () => undefined,
  usePhotoUploader: () => undefined,
  useFormVideoUploader: () => undefined,
  useUpdateChecker: () => undefined,
  useCatalogUpdates: () => undefined,
  useLanguageSync: () => undefined,
  useBackgroundSync: () => undefined,
}))
vi.mock('@/data/auto-copy-hook', () => ({ useAutoCopy: () => undefined }))

function renderAt(path: string, phase: AppPhase) {
  mock.phase = phase
  const router = createMemoryRouter(
    [
      {
        element: <AppGate />,
        children: [
          { path: '/hyrja', element: <h1>Hyrja</h1> },
          { path: '/fillimi', element: <h1>Hapat</h1> },
          { path: '/fillimi/programi/:programId', element: <h1>Ndërtuesi</h1> },
          { path: '/', element: <h1>Sot</h1> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('porta e app-it', () => {
  afterEach(() => language.set('sq'))

  it('pa sesion çon te hyrja', () => {
    const router = renderAt('/', 'signed_out')
    expect(screen.getByRole('heading', { name: 'Hyrja' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hyrja')
  })

  it('me profil të plotësuar hap Sot, edhe nga hyrja ose hapat', () => {
    expect(renderAt('/hyrja', 'ready').state.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { name: 'Sot' })).toBeInTheDocument()
  })

  it('"Ndërto timin" (V2-E1-10): ndërtuesi nën /fillimi hapet para profilit; pas tij çon te Sot', () => {
    const router = renderAt('/fillimi/programi/p1', 'onboarding')
    expect(screen.getByRole('heading', { name: 'Ndërtuesi' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/fillimi/programi/p1')
    act(() => mock.setPhase('ready'))
    expect(router.state.location.pathname).toBe('/')
  })

  it('pa profil çon te hapat; kur profili plotësohet, hap Sot', () => {
    const router = renderAt('/', 'onboarding')
    expect(router.state.location.pathname).toBe('/fillimi')
    act(() => mock.setPhase('ready'))
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { name: 'Sot' })).toBeInTheDocument()
  })

  it('gjatë marrjes së të dhënave: logoja, emri Vrull dhe gjendja me fjalë (bordi "Hyrja · Hapja")', () => {
    renderAt('/', 'fetching')
    expect(screen.getByRole('heading', { level: 1, name: 'Vrull' })).toBeInTheDocument()
    expect(screen.getByText('Çdo set të çon përpara.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Po merren të dhënat e tua')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/supabase|training hub/i)
  })

  it('kur marrja dështon: provo përsëri ose dil', async () => {
    renderAt('/', 'fetch_failed')
    expect(screen.getByRole('heading', { level: 1, name: 'Vrull' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Të dhënat nuk u morën')
    expect(screen.getByRole('heading', { name: 'Të dhënat nuk u morën' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Provo përsëri' }))
    expect(mock.syncNow).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Dil nga llogaria' }))
    expect(mock.signOut).toHaveBeenCalledOnce()
  })

  it('në anglisht, dhe ndërrimi i gjuhës ndryshon tekstet pa rinisje', () => {
    renderAt('/', 'fetch_failed')
    act(() => language.set('en'))
    expect(screen.getByRole('heading', { name: 'Your data did not arrive' })).toBeInTheDocument()
    expect(screen.getByText('Every set moves you forward.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    act(() => language.set('sq'))
    expect(screen.getByRole('heading', { name: 'Të dhënat nuk u morën' })).toBeInTheDocument()
  })

  it('në anglisht gjatë marrjes', () => {
    language.set('en')
    renderAt('/', 'fetching')
    expect(screen.getByRole('status')).toHaveTextContent('Getting your data')
  })

  it('para leximit të sesionit nuk shfaq asnjë ekran', () => {
    renderAt('/', 'loading')
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })
})
