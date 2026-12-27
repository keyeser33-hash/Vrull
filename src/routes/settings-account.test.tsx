import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { DeleteAccountResult } from '@/data/account'
import { createDatabase, type LocalDatabase } from '@/data/db'
import { buildExport } from '@/data/export'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Cilësimet › Llogaria (V113, V114): emaili, eksporti, rikthimi me parapamje dhe fshirja me fjalën "fshi" (pa dallim shkronjash).
const USER = '11111111-1111-4111-8111-111111111111'
const data = vi.hoisted(() => ({
  admin: false,
  db: null as unknown as LocalDatabase,
  store: null as unknown as LocalStore,
  deleteMyAccount: vi.fn<() => Promise<DeleteAccountResult>>(async () => ({ ok: true })),
  shareExport: vi.fn(async () => true),
  supported: false,
  written: [] as string[],
  writeError: null as Error | null,
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { restoreExport } = await import('@/data/restore')
  data.db = createDatabase(`account-${crypto.randomUUID()}`)
  data.store = createLocalStore(data.db, { userId: () => USER, now: () => new Date('2026-12-06T10:00:00.000Z') })
  return {
    store: data.store,
    db: data.db,
    currentUserId: () => USER,
    useAuth: () => ({ status: 'signed_in', userId: USER, email: 'jim@example.com', admin: data.admin }),
    deleteMyAccount: data.deleteMyAccount,
    restoreFromExport: (file: never) => restoreExport(data.db, file, { userId: USER, now: () => new Date('2026-12-06T10:00:00.000Z') }),
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(data.store),
  }
})
vi.mock('@/data/share-export', () => ({ shareExport: data.shareExport }))
vi.mock('@/lib/copy-files', () => ({
  copyFiles: {
    supported: async () => data.supported,
    list: async () => [],
    write: async (name: string) => {
      if (data.writeError) throw data.writeError
      data.written.push(name)
    },
    remove: async () => {},
  },
}))

async function renderAccount() {
  const { AccountPage } = await import('./settings-account')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <h1>Cilësimet</h1> },
      { path: '/cilesimet/llogaria', element: <AccountPage /> },
    ],
    { initialEntries: ['/cilesimet/llogaria'] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1 })
  return router
}

async function exportText() {
  const db = createDatabase(`account-src-${crypto.randomUUID()}`)
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(db, { userId: () => USER, now: () => new Date('2026-11-20T08:00:00.000Z') })
  const session = await store.put('workout_sessions', { date: '2026-11-20', program_id: null, status: 'completed' })
  await store.put('set_logs', { session_id: session.id, exercise_id: null, reps: 8, weight_kg: 60 })
  await store.put('diary_entries', { date: '2026-11-20', name: 'Rice' })
  await store.put('body_measurements', { date: '2026-11-20', weight_kg: 80 })
  return JSON.stringify(await buildExport(db, { version: '0.1.0', userId: USER, now: () => new Date('2026-11-30T09:00:00.000Z') }))
}

const jsonFile = (text: string, name = 'vrull.json') => new File([text], name, { type: 'application/json' })

describe('Llogaria', () => {
  beforeEach(() => {
    data.admin = false
    data.supported = false
    data.written = []
    data.writeError = null
    data.deleteMyAccount.mockClear()
    data.shareExport.mockClear()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  })
  afterEach(() => {
    act(() => language.set('sq'))
    vi.restoreAllMocks()
  })

  it('tregon emailin, të dhënat dhe rrezikun; eksporti përdor të njëjtin funksion si Sinkronizimi', async () => {
    const user = userEvent.setup()
    await renderAccount()
    expect(screen.getByRole('heading', { level: 1, name: 'Llogaria' })).toBeInTheDocument()
    expect(screen.getByText('jim@example.com')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Të dhënat' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Rreziku' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Eksporto të dhënat' }))
    expect(data.shareExport).toHaveBeenCalledOnce()
  })

  it('rikthimi: parapamja, "Rikthe", rezultati; pas tij të dhënat janë në bazë', async () => {
    const user = userEvent.setup()
    await renderAccount()
    const text = await exportText()
    await user.upload(screen.getByTestId('restore-input'), jsonFile(text))
    const sheet = await screen.findByRole('dialog', { name: 'Rikthe të dhënat' })
    expect(within(sheet).getByText('1 stërvitje')).toBeInTheDocument()
    expect(within(sheet).getByText('1 set')).toBeInTheDocument()
    expect(within(sheet).getByText('1 ditë ushqimi')).toBeInTheDocument()
    expect(within(sheet).getByText('1 matje')).toBeInTheDocument()
    expect(within(sheet).getByText(/versioni 0\.1\.0/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Rikthe' }))
    const done = await screen.findByRole('dialog', { name: 'U rikthye' })
    expect(within(done).getByText('U shtuan 4 rreshta, u ndryshuan 0, u anashkaluan 0')).toBeInTheDocument()
    expect(await data.db.workout_sessions.count()).toBe(1)
    await user.click(within(done).getByRole('button', { name: 'Mbyll' }))
    // Rikthimi i dytë i të njëjtit skedar: asgjë e re.
    await user.upload(screen.getByTestId('restore-input'), jsonFile(text))
    await user.click(await screen.findByRole('button', { name: 'Rikthe' }))
    expect(await screen.findByText(/U shtuan 0 rreshta/)).toBeInTheDocument()
  })

  it('skedari i dëmtuar ose i një app-i tjetër: mesazh dhe asgjë nuk shkruhet', async () => {
    const user = userEvent.setup()
    await renderAccount()
    const { TABLES } = await import('@/data/tables')
    const total = async () => (await Promise.all(TABLES.map((table) => data.db[table].count()))).reduce((sum, count) => sum + count, 0)
    const before = await total()
    await user.upload(screen.getByTestId('restore-input'), jsonFile('{nuk është json'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Skedari është i dëmtuar ose nuk është JSON. Asgjë nuk u rikthye.')
    await user.upload(screen.getByTestId('restore-input'), jsonFile(JSON.stringify({ app: 'Tjetër', version: '1.0.0', exported_at: 'x', tables: {} })))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Ky skedar nuk vjen nga Vrull.'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await total()).toBe(before)
  })

  it('fshirja: butoni është i çaktivizuar deri sa shkruhet FSHI; pastaj thërret fshirjen', async () => {
    const user = userEvent.setup()
    await renderAccount()
    await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Fshi llogarinë' })
    expect(within(sheet).getByText('të gjitha të dhënat te serveri')).toBeInTheDocument()
    const confirm = within(sheet).getByRole('button', { name: 'Fshi llogarinë' })
    expect(confirm).toBeDisabled()
    await user.type(within(sheet).getByLabelText('Shkruaj fshi për të vazhduar'), 'FSH')
    expect(confirm).toBeDisabled()
    await user.type(within(sheet).getByLabelText('Shkruaj fshi për të vazhduar'), 'I')
    expect(confirm).toBeEnabled()
    await user.click(within(sheet).getByRole('button', { name: 'Eksporto më parë' }))
    expect(data.shareExport).toHaveBeenCalledOnce()
    await user.click(confirm)
    expect(data.deleteMyAccount).toHaveBeenCalledOnce()
  })

  it('fleta e fshirjes thotë që kopjet te Documents mbeten, vetëm kur ka pasur një kopje (V165)', async () => {
    const user = userEvent.setup()
    await renderAccount()
    await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Fshi llogarinë' })
    expect(within(sheet).queryByText(/Documents\/Vrull/)).not.toBeInTheDocument()
    await data.store.writeDevice('auto-copy', { at: '2026-12-06T08:00:00.000Z', name: 'vrull-kopja-2026-12-06.json', rows: 10, userId: USER })
    expect(await within(sheet).findByText(/Kopjet te Documents\/Vrull mbeten në telefon/)).toBeInTheDocument()
  })

  it('fshirja pa internet dhe për adminin: e thotë qartë dhe nuk lejohet', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await renderAccount()
    await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    let sheet = await screen.findByRole('dialog', { name: 'Fshi llogarinë' })
    await user.type(within(sheet).getByLabelText('Shkruaj fshi për të vazhduar'), 'FSHI')
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Fshirja kërkon internet')
    expect(within(sheet).getByRole('button', { name: 'Duhet internet' })).toBeDisabled()
    await user.click(within(sheet).getByRole('button', { name: 'Mbyll' }))

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    data.admin = true
    await act(async () => {
      await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    })
    sheet = await screen.findByRole('dialog', { name: 'Fshi llogarinë' })
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Kjo është llogaria e adminit')
    expect(within(sheet).getByRole('button', { name: 'Fshi llogarinë' })).toBeDisabled()
  })

  it('fshirja që dështon tregon gabimin dhe lejon provën përsëri', async () => {
    const user = userEvent.setup()
    data.deleteMyAccount.mockResolvedValueOnce({ ok: false, error: 'failed' })
    await renderAccount()
    await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Fshi llogarinë' })
    await user.type(within(sheet).getByLabelText('Shkruaj fshi për të vazhduar'), 'fshi')
    await user.click(within(sheet).getByRole('button', { name: 'Fshi llogarinë' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Llogaria nuk u fshi. Provo përsëri. Nëse fotot ose videot e formës u fshinë para gabimit, ato nuk kthehen.')
    expect(within(sheet).getByRole('button', { name: 'Fshi llogarinë' })).toBeEnabled()
  })

  describe('kopja automatike (V165)', () => {
    beforeEach(async () => {
      data.supported = true
      await data.db._meta.clear()
      if (!(await data.store.all('user_settings')).length) await data.store.put('user_settings', { onboarded_at: '2026-12-01T08:00:00.000Z' })
    })

    it('pa mbështetje rreshtat nuk dalin', async () => {
      data.supported = false
      await renderAccount()
      expect(screen.queryByRole('switch', { name: /Kopja automatike/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ruaj një kopje tani' })).not.toBeInTheDocument()
    })

    it('çelësi i ndezur, "Ende pa kopje", "Ruaj një kopje tani" dhe kopja e fundit', async () => {
      const user = userEvent.setup()
      await renderAccount()
      const toggle = await screen.findByRole('switch', { name: /Kopja automatike/ })
      expect(toggle).toBeChecked()
      expect(screen.getByText('Ende pa kopje')).toBeInTheDocument()
      expect(screen.getByText(/Pa fotot dhe videot/)).toBeInTheDocument()
      await user.click(toggle)
      await waitFor(() => expect(toggle).not.toBeChecked())
      expect(await data.store.readDevice('auto-copy-off')).toBe(true)
      await user.click(screen.getByRole('button', { name: 'Ruaj një kopje tani' }))
      expect(await screen.findByRole('button', { name: 'U ruajt' })).toBeInTheDocument()
      expect(await screen.findByText(/^Kopja e fundit: sot, \d\d:\d\d · Documents\/Vrull$/)).toBeInTheDocument()
      expect(data.written).toHaveLength(1)
    })

    it('dështimi thuhet me arsyen', async () => {
      const user = userEvent.setup()
      data.writeError = new Error('ENOSPC')
      await renderAccount()
      await user.click(await screen.findByRole('button', { name: 'Ruaj një kopje tani' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Kopja e fundit dështoi: nuk ka vend në telefon')
    })

    it('anglisht', async () => {
      const user = userEvent.setup()
      act(() => language.set('en'))
      await renderAccount()
      expect(await screen.findByRole('switch', { name: /Automatic copy/ })).toBeChecked()
      expect(screen.getByText('No copy yet')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Save a copy now' }))
      expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
      expect(await screen.findByText(/^Last copy: today, \d\d:\d\d · Documents\/Vrull$/)).toBeInTheDocument()
      data.writeError = new Error('EACCES')
      await user.click(screen.getByRole('button', { name: 'Saved' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('The last copy failed: the phone did not allow writing')
    })
  })

  it('anglisht: faqja, rikthimi deri te rezultati, dhe fshirja me "delete" deri te thirrja, pa internet dhe me gabim', async () => {
    const user = userEvent.setup()
    act(() => language.set('en'))
    await renderAccount()
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your data' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Danger zone' })).toBeInTheDocument()
    await user.upload(screen.getByTestId('restore-input'), jsonFile(await exportText()))
    const sheet = await screen.findByRole('dialog', { name: 'Restore data' })
    expect(within(sheet).getByText('1 workout')).toBeInTheDocument()
    expect(within(sheet).getByText('1 day of food')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Restore' }))
    const done = await screen.findByRole('dialog', { name: 'Restored' })
    // Baza e provave ndahet mes testeve: matja (id natyrore) mund të jetë tashmë aty.
    expect(within(done).getByText(/^Added [34] rows, updated 0, skipped [01]$/)).toBeInTheDocument()
    await user.click(within(done).getByRole('button', { name: 'Close' }))

    data.deleteMyAccount.mockResolvedValueOnce({ ok: false, error: 'failed' })
    await user.click(screen.getByRole('button', { name: /^Delete account/ }))
    const del = await screen.findByRole('dialog', { name: 'Delete account' })
    expect(within(del).getByText('all your data on the server')).toBeInTheDocument()
    const confirm = within(del).getByRole('button', { name: 'Delete account' })
    await user.type(within(del).getByLabelText('Type delete to continue'), 'Delete')
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(await within(del).findByRole('alert')).toHaveTextContent('The account was not deleted. Try again.')
    expect(data.deleteMyAccount).toHaveBeenCalledOnce()

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => window.dispatchEvent(new Event('offline')))
    expect(within(del).getByRole('button', { name: 'Needs internet' })).toBeDisabled()
  })

  it('"mbrapa" mbyll fletën e fshirjes së llogarisë, jo faqen', async () => {
    const user = userEvent.setup()
    const router = await renderAccount()
    await user.click(screen.getByRole('button', { name: /^Fshi llogarinë/ }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/cilesimet/llogaria')
  })
})
