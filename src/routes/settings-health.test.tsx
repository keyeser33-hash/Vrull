import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { HEALTH_CONSENT_KEY } from '@/health/consent'
import { createFakeHealth, type FakeHealth } from '@/health/fake-plugin'
import type { HealthPermissions } from '@/health/plugin'
import { language } from '@/i18n/language'

// Cilësimet › Health Connect (V125): gjendja, "Lidhe" me dialogun e lejeve, lejet që mungojnë dhe cilësimet e Health
// Connect, Play kur mungon, Android i vjetër, web, lista e lejeve, privatësia dhe "Shkëpute"; rreshti te Cilësimet.
// Plugin-i native zëvendësohet me atë të rremë; null = web.

const health = vi.hoisted(() => ({ plugin: null as FakeHealth | null, userId: 'u-1' as string | null, reads: 0 }))
vi.mock('@/health/native', () => ({ healthPlugin: () => health.plugin }))
// Përdoruesi i hyrë dhe leximi i menjëhershëm pas "Lidhe" (app-data.ts, që këtu nuk niset).
vi.mock('@/data/app-data', () => ({
  useAuth: () => ({ userId: health.userId }),
  readHealthNow: async () => {
    health.reads += 1
  },
}))

const none: HealthPermissions = { steps: false, sleep: false, restingHeartRate: false, writeExercise: false }
const all: HealthPermissions = { steps: true, sleep: true, restingHeartRate: true, writeExercise: true }

async function renderPage() {
  const { HealthConnectPage, HealthConnectRow } = await import('./settings-health')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <HealthConnectRow /> },
      { path: '/cilesimet/health-connect', element: <HealthConnectPage /> },
      { path: '/cilesimet/privatesia', element: <h1>Privatësia</h1> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/health-connect'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const permissionRows = () => within(screen.getByRole('region', { name: 'Lejet' })).getAllByRole('listitem').map((row) => row.textContent)

// Pëlqimi i përdoruesit që e ka lidhur Health Connect (shtypi "Lidhe" më parë); një provë që e do të pa e heq.
beforeEach(() => {
  health.userId = 'u-1'
  health.reads = 0
  window.localStorage.setItem(HEALTH_CONSENT_KEY, 'u-1')
})
afterEach(() => {
  act(() => language.set('sq'))
  health.plugin = null
  window.localStorage.removeItem(HEALTH_CONSENT_KEY)
})

describe('Health Connect', () => {
  it('pa lidhje: "Lidhe" kërkon lejet, pastaj faqja thotë "I lidhur" dhe lejet e dhëna', async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem(HEALTH_CONSENT_KEY)
    health.plugin = createFakeHealth({ granted: none })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Pa lidhje' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Health Connect' })).toBeInTheDocument()
    expect(permissionRows()).toEqual([
      'Lexon hapatTe Sot, dhe mesatarja e javës te ProgresiPa leje',
      'Lexon gjuminPropozon orët e gjumit te check-in-i i mëngjesitPa leje',
      'Lexon zemrën në qetësiNjë shënim te gatishmëria, pa ndryshuar pikëtPa leje',
      'Shkruan stërvitjetSeancat e mbyllura dhe kardio, që t’i shohë Samsung HealthPa leje',
    ])
    // Prushi vetëm te "Lidhe"; "Shkëpute" s'ka kuptim pa leje.
    expect(screen.getAllByRole('button').filter((button) => button.className.includes('bg-ember'))).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^Shkëpute/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Lidhe' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'I lidhur' })).toBeInTheDocument()
    expect(permissionRows().every((row) => row?.endsWith('Lejuar'))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Lidhe' })).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    // Leximi i ditëve nis menjëherë, jo vetëm kur app-i kthehet nga sfondi.
    expect(health.reads).toBe(1)
    expect(window.localStorage.getItem(HEALTH_CONSENT_KEY)).toBe('u-1')
  })

  it('llogari tjetër në të njëjtin telefon: lejet e sistemit janë dhënë, por faqja tregon "Lidhe"; pas "Lidhe" është e lidhur', async () => {
    const user = userEvent.setup()
    health.userId = 'u-2'
    health.plugin = createFakeHealth({ granted: all })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Pa lidhje' })).toBeInTheDocument()
    expect(permissionRows().every((row) => row?.endsWith('Pa leje'))).toBe(true)
    expect(health.reads).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Lidhe' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'I lidhur' })).toBeInTheDocument()
    expect(window.localStorage.getItem(HEALTH_CONSENT_KEY)).toBe('u-2')
    expect(health.reads).toBe(1)
  })

  it('asnjë leje pas dialogut: mesazhi dhe "Hap cilësimet e Health Connect"', async () => {
    const user = userEvent.setup()
    health.plugin = createFakeHealth({ granted: none, onRequest: null })
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Lidhe' }))
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('Asnjë leje nuk u dha. Nëse dialogu nuk del, hap cilësimet e Health Connect.')
    expect(health.reads).toBe(0)
    await user.click(within(status).getByRole('button', { name: 'Hap cilësimet e Health Connect' }))
    expect(health.plugin.state.openedSettings).toBe(1)
  })

  it('pjesërisht: lejet sipas gjendjes, "Lidhe" për të tjerat dhe "Shkëpute" hap cilësimet e Health Connect', async () => {
    const user = userEvent.setup()
    health.plugin = createFakeHealth({ granted: { ...none, steps: true, writeExercise: true } })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'I lidhur pjesërisht' })).toBeInTheDocument()
    expect(permissionRows().map((row) => row?.endsWith('Lejuar'))).toEqual([true, false, false, true])
    expect(screen.getByRole('button', { name: 'Lidhe' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Shkëpute' }))
    expect(health.plugin.state.openedSettings).toBe(1)
  })

  it('mungon Health Connect: "Instalo" hap Play; duhet përditësuar: "Përditëso"', async () => {
    const user = userEvent.setup()
    health.plugin = createFakeHealth({ status: 'not_installed' })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Mungon Health Connect' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lidhe' })).toBeNull()
    // Pa Health Connect lejet nuk kanë vlerë.
    expect(permissionRows()[0]).toBe('Lexon hapatTe Sot, dhe mesatarja e javës te Progresi')
    await user.click(screen.getByRole('button', { name: 'Instalo' }))
    expect(health.plugin.state.openedInstall).toBe(1)
  })

  it('duhet përditësuar: "Përditëso" hap Play', async () => {
    const user = userEvent.setup()
    health.plugin = createFakeHealth({ status: 'update_required' })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Duhet përditësuar' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Përditëso' }))
    expect(health.plugin.state.openedInstall).toBe(1)
  })

  it('Android i vjetër: pa butona', async () => {
    health.plugin = createFakeHealth({ status: 'unsupported' })
    await renderPage()
    expect(await screen.findByRole('region', { name: 'Android i vjetër' })).toHaveTextContent('Health Connect kërkon Android 9 ose më të ri. Pa të, Vrull punon si më parë.')
    expect(screen.queryByRole('button', { name: /Lidhe|Instalo/ })).toBeNull()
  })

  it('në web: "Vetëm në telefon"', async () => {
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Vetëm në telefon' })).toBeInTheDocument()
    expect(screen.queryAllByRole('button').filter((button) => button.className.includes('bg-ember'))).toHaveLength(0)
  })

  it('privatësia: të dhënat mbeten në telefon, lidhja te faqja e Privatësisë', async () => {
    const user = userEvent.setup()
    health.plugin = createFakeHealth({ granted: all })
    const router = await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'I lidhur' })).toBeInTheDocument()
    expect(screen.getByText(/mbeten në telefon/)).toHaveTextContent('nuk i shohin miqtë, AI-ja ose mentori')
    await user.click(screen.getByRole('link', { name: /^Privatësia/ }))
    expect(router.state.location.pathname).toBe('/cilesimet/privatesia')
  })

  it('rreshti te Cilësimet tregon gjendjen; në web "Vetëm në telefon"', async () => {
    const { HealthConnectRow } = await import('./settings-health')
    health.plugin = createFakeHealth({ granted: all })
    const router = createMemoryRouter([{ path: '/', element: <HealthConnectRow /> }])
    const { unmount } = render(<RouterProvider router={router} />)
    expect(await screen.findByRole('link', { name: 'Health Connect, I lidhur' })).toHaveAttribute('href', '/cilesimet/health-connect')
    unmount()
    health.plugin = null
    render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <HealthConnectRow /> }])} />)
    expect(await screen.findByRole('link', { name: 'Health Connect, Vetëm në telefon' })).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    const user = userEvent.setup()
    act(() => language.set('en'))
    health.plugin = createFakeHealth({ granted: none, onRequest: null })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Not connected' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Permissions' })).getAllByRole('listitem')[3]).toHaveTextContent('Writes workoutsFinished sessions and cardio, so Samsung Health sees themNot allowed')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    expect(await screen.findByRole('status')).toHaveTextContent('No permission was given. If the dialogue does not appear, open the Health Connect settings.')
    expect(screen.getByRole('button', { name: 'Open Health Connect settings' })).toBeInTheDocument()
    expect(screen.getByText(/stays on your phone/)).toBeInTheDocument()
  })
})

describe('Health Connect: rreshti në anglisht', () => {
  it('Connected / Phone only', async () => {
    act(() => language.set('en'))
    const { HealthConnectRow } = await import('./settings-health')
    health.plugin = createFakeHealth({ status: 'not_installed' })
    render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <HealthConnectRow /> }])} />)
    expect(await screen.findByRole('link', { name: 'Health Connect, Health Connect is missing' })).toBeInTheDocument()
  })
})
