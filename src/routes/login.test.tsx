import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { language } from '@/i18n/language'
import { LoginPage } from './login'

const auth = vi.hoisted(() => ({
  signIn: vi.fn(async (_email: string, _password: string) => ({ ok: true }) as { ok: true } | { ok: false; message: string }),
}))
const friendsRemote = vi.hoisted(() => ({
  redeem: vi.fn(async (_request: { code: string; email: string; password: string; name: string }) => ({ ok: true }) as { ok: true } | { ok: false; problem: string }),
}))
const update = vi.hoisted(() => ({ state: { status: 'idle' } as unknown }))
const copy = vi.hoisted(() => ({ open: vi.fn(async (_file: unknown) => ({ added: 2, updated: 0, skipped: 0 })), replaces: vi.fn(async (_file: unknown) => false) }))
vi.mock('@/data/app-data', () => ({
  auth,
  friendsRemote,
  openFromCopy: copy.open,
  copyReplacesPhone: copy.replaces,
  useAppUpdate: () => update.state,
  updater: { check: vi.fn(), update: vi.fn(), allowInstall: vi.fn() },
}))

function renderLogin(entry = '/hyrja') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <LoginPage />
    </MemoryRouter>,
  )
}

// Hyrja sipas bordit "Hyrja · Hyr" (V2-E1-17).
describe('hyrja', () => {
  let phone: string[]
  beforeEach(() => {
    auth.signIn.mockClear()
    window.localStorage.clear()
    update.state = { status: 'idle' }
    phone = ['sq-AL']
    vi.spyOn(navigator, 'languages', 'get').mockImplementation(() => phone)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    language.set('sq')
  })

  it('ka logon me emrin Vrull, titullin, dy fusha me etiketa dhe veprimin kryesor', () => {
    renderLogin()
    expect(screen.getByRole('heading', { level: 1, name: 'Mirë se erdhe' })).toBeInTheDocument()
    expect(screen.getByText('Vrull')).toBeInTheDocument()
    expect(screen.getByText('Hyr me emailin dhe fjalëkalimin e llogarisë tënde.')).toBeInTheDocument()
    expect(screen.getByLabelText('Emaili')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Fjalëkalimi')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Hyr' })).toBeInTheDocument()
    expect(screen.getByText('Hyrja e parë kërkon internet. Pastaj Vrull punon edhe pa të.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kam një kod ftese' })).toHaveAttribute('href', '/hyrja?ftesa=1')
  })

  it('pa kod ftese deri te Etapa 4 dhe pa fjalë teknike', () => {
    renderLogin()
    expect(screen.queryByRole('button', { name: /kod ftese/i })).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/supabase|training hub/i)
  })

  it('një version i ri i app-it del edhe këtu, që një hyrje e bllokuar të ndreqet (V164)', async () => {
    renderLogin()
    expect(screen.queryByText('Versioni 0.54.1 është gati')).not.toBeInTheDocument()
    update.state = { status: 'available', release: { version: '0.54.1', apk: 'TrainingHub-0.54.1.apk', sha256: 'a'.repeat(64), bytes: 37_748_736, notes: ['Hyrja u ndreq'], publishedAt: '2026-12-23T10:00:00Z' } }
    renderLogin()
    await userEvent.click(screen.getByRole('button', { name: /Versioni 0\.54\.1/ }))
    expect(screen.getByRole('dialog', { name: /0\.54\.1/ })).toHaveTextContent('Hyrja u ndreq')
  })

  it('"Hyr" aktivizohet kur të dyja fushat kanë tekst', async () => {
    renderLogin()
    const submit = screen.getByRole('button', { name: 'Hyr' })
    expect(submit).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Emaili'), 'une@example.com')
    expect(submit).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Fjalëkalimi'), 'x')
    expect(submit).toBeEnabled()
  })

  it('pa internet e thotë para se të provosh', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    renderLogin()
    expect(screen.getByText('Pa internet tani. Hyrja e parë kërkon internet; pastaj Vrull punon edhe pa të.')).toBeInTheDocument()
  })

  it('dërgon emailin dhe fjalëkalimin', async () => {
    renderLogin()
    await userEvent.type(screen.getByLabelText('Emaili'), 'une@example.com')
    await userEvent.type(screen.getByLabelText('Fjalëkalimi'), 'sekret-i-gjate')
    await userEvent.click(screen.getByRole('button', { name: 'Hyr' }))
    expect(auth.signIn).toHaveBeenCalledWith('une@example.com', 'sekret-i-gjate')
  })

  it('tregon gabimin me fjalë dhe e lidh me fushat', async () => {
    auth.signIn.mockResolvedValueOnce({ ok: false, message: 'Emaili ose fjalëkalimi nuk është i saktë.' })
    renderLogin()
    await userEvent.type(screen.getByLabelText('Emaili'), 'une@example.com')
    await userEvent.type(screen.getByLabelText('Fjalëkalimi'), 'gabim{enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Emaili ose fjalëkalimi nuk është i saktë.')
    expect(screen.getByLabelText('Fjalëkalimi')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Fjalëkalimi')).toHaveAccessibleDescription('Emaili ose fjalëkalimi nuk është i saktë.')
    expect(screen.getByRole('button', { name: 'Hyr' })).toBeEnabled()
  })

  it('fjalëkalimi mund të shfaqet dhe të fshihet', async () => {
    renderLogin()
    const password = screen.getByLabelText('Fjalëkalimi')
    await userEvent.click(screen.getByRole('button', { name: 'Shfaq fjalëkalimin' }))
    expect(password).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Fshih fjalëkalimin' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  // V166: kopja e hap app-in pa server.
  const copyFile = (patch: Record<string, unknown> = {}) => {
    const content = {
      app: 'Vrull',
      version: '0.1.0',
      exported_at: '2026-12-21T18:42:00.000Z',
      user_id: '11111111-1111-4111-8111-111111111111',
      tables: { workout_sessions: [], body_measurements: [{ id: 'm1', date: '2026-12-21', weight_kg: 80 }] },
      ...patch,
    }
    return new File([JSON.stringify(content)], 'vrull-kopja-2026-12-21.json', { type: 'application/json' })
  }

  it('"Rikthe nga një kopje": parapamja, shënimi dhe hapja me skedarin', async () => {
    renderLogin()
    expect(screen.getByRole('button', { name: 'Rikthe nga një kopje' })).toBeEnabled()
    await userEvent.upload(screen.getByTestId('restore-input'), copyFile())
    const sheet = await screen.findByRole('dialog', { name: 'Rikthe të dhënat' })
    expect(sheet).toHaveTextContent('1 matje')
    expect(sheet).toHaveTextContent('Vrull hapet me të dhënat e kopjes, pa pritur serverin.')
    expect(sheet).not.toHaveTextContent('Asgjë nuk fshihet')
    expect(copy.open).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Rikthe' }))
    expect(copy.open).toHaveBeenCalledWith(expect.objectContaining({ user_id: '11111111-1111-4111-8111-111111111111' }))
  })

  it('kopja e një llogarie tjetër thotë para konfirmimit që të dhënat e telefonit fshihen', async () => {
    copy.replaces.mockResolvedValueOnce(true)
    renderLogin()
    await userEvent.upload(screen.getByTestId('restore-input'), copyFile())
    expect(await screen.findByRole('note')).toHaveTextContent('Kur hapet kjo kopje, ato fshihen nga telefoni')
  })

  it('një skedar i huaj ose pa llogari thuhet me fjalë, pa fletë', async () => {
    renderLogin()
    await userEvent.upload(screen.getByTestId('restore-input'), copyFile({ app: 'Tjetër' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ky skedar nuk vjen nga Vrull.')
    await userEvent.upload(screen.getByTestId('restore-input'), copyFile({ user_id: null }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Kopja nuk thotë e cilës llogari është.'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('në anglisht: titulli, fushat dhe veprimi', () => {
    language.set('en')
    renderLogin()
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'I have an invite code' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Hyr|Fjalëkalimi|Mirë se erdhe/)
  })

  it('para se të ketë llogari, gjuha ndjek telefonin', () => {
    phone = ['en-GB', 'sq']
    renderLogin()
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
    expect(language.get()).toBe('en')
  })

  it('gjuha e zgjedhur më parë fiton mbi atë të telefonit', () => {
    window.localStorage.setItem('th-language', 'sq')
    phone = ['en-GB']
    renderLogin()
    expect(screen.getByRole('heading', { level: 1, name: 'Mirë se erdhe' })).toBeInTheDocument()
  })

  it('hyrja me kod ftese (V84): krijon llogarinë me kodin e pastruar dhe hyn; gabimi i kodit thuhet me fjalë', async () => {
    const user = userEvent.setup()
    friendsRemote.redeem.mockClear()
    renderLogin('/hyrja?ftesa=1')
    expect(screen.getByRole('heading', { level: 1, name: 'Hyr me kod ftese' })).toBeInTheDocument()
    const submit = screen.getByRole('button', { name: 'Krijo llogarinë' })
    expect(submit).toBeDisabled()
    await user.type(screen.getByLabelText('Kodi i ftesës'), 'abcd-efgh')
    await user.type(screen.getByLabelText('Emri yt te miqtë'), ' Arbri ')
    await user.type(screen.getByLabelText('Emaili'), 'arbri@example.com')
    await user.type(screen.getByLabelText('Fjalëkalimi (të paktën 8 shenja)'), '1234567')
    expect(submit).toBeDisabled()
    await user.type(screen.getByLabelText('Fjalëkalimi (të paktën 8 shenja)'), '8')
    friendsRemote.redeem.mockResolvedValueOnce({ ok: false, problem: 'used' })
    await user.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent('Ky kod është përdorur. Kërko një të ri.')
    // Me rrjet dhe pa përgjigje nga serveri nuk thuhet "Nuk ka internet" (V180).
    friendsRemote.redeem.mockResolvedValueOnce({ ok: false, problem: 'unreachable' })
    await user.click(submit)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Serveri nuk përgjigjet tani.'))
    friendsRemote.redeem.mockResolvedValueOnce({ ok: false, problem: 'offline' })
    await user.click(submit)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Nuk ka internet. Lidhu dhe provo sërish.'))
    expect(auth.signIn).not.toHaveBeenCalled()
    await user.click(submit)
    expect(friendsRemote.redeem).toHaveBeenLastCalledWith({ code: 'ABCDEFGH', email: 'arbri@example.com', password: '12345678', name: 'Arbri' })
    await vi.waitFor(() => expect(auth.signIn).toHaveBeenCalledWith('arbri@example.com', '12345678'))
  })
})
