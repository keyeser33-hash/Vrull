import { act, render } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { createFakeHealth, type FakeHealth } from '@/health/fake-plugin'
import { useHealthRationale } from './health-rationale'

// Arsyeja e lejeve (V125): kur Health Connect hap faqen e arsyes, app-i shkon te Cilësimet › Privatësia; vetëm kur
// app-i është gati dhe vetëm në telefon. Plugin-i native zëvendësohet me atë të rremë.

const health = vi.hoisted(() => ({ plugin: null as FakeHealth | null }))
vi.mock('@/health/native', () => ({ healthPlugin: () => health.plugin }))

/** Si porta e app-it (`routes/gate.tsx`): rri e montuar sipër çdo rruge. */
function Gate({ ready }: { ready: boolean }) {
  useHealthRationale(ready)
  return <Outlet />
}

function renderGate(ready: boolean) {
  const router = createMemoryRouter(
    [
      {
        element: <Gate ready={ready} />,
        children: [
          { path: '/', element: <h1>Sot</h1> },
          { path: '/cilesimet/privatesia', element: <h1>Privatësia</h1> },
        ],
      },
    ],
    { initialEntries: ['/'] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

afterEach(() => {
  health.plugin = null
})

describe('arsyeja e lejeve të Health Connect', () => {
  it('hap Cilësimet › Privatësia', async () => {
    health.plugin = createFakeHealth()
    const { router } = renderGate(true)
    await act(async () => undefined)
    act(() => health.plugin?.showRationale())
    expect(router.state.location.pathname).toBe('/cilesimet/privatesia')
  })

  it('para se app-i të jetë gati nuk dëgjon; në web nuk ka plugin', async () => {
    health.plugin = createFakeHealth()
    const addListener = vi.spyOn(health.plugin, 'addListener')
    const { router, unmount } = renderGate(false)
    await act(async () => undefined)
    act(() => health.plugin?.showRationale())
    expect(router.state.location.pathname).toBe('/')
    expect(addListener).not.toHaveBeenCalled()
    unmount()
    health.plugin = null
    const web = renderGate(true)
    await act(async () => undefined)
    expect(web.router.state.location.pathname).toBe('/')
  })

  it('largimi i portës heq dëgjuesin', async () => {
    health.plugin = createFakeHealth()
    const { router, unmount } = renderGate(true)
    await act(async () => undefined)
    unmount()
    await act(async () => undefined)
    health.plugin.showRationale()
    expect(router.state.location.pathname).toBe('/')
  })
})
