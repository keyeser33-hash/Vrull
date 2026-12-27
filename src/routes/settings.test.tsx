import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import pkg from '../../package.json'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { background } from '@/lib/background'
import type { Release, UpdateState } from '@/update/updater'

// Cilësimet (bordi "Cilësimet", V2-E1-05): Profili, Pamja, Njoftimet, Sinkronizimi, Versioni, "Dil".
// Store i vërtetë me një përdorues; llogaria, sinkronizimi dhe përditësimi të imituara.
const data = vi.hoisted(() => ({
  admin: false,
  store: null as unknown as LocalStore,
  signOut: vi.fn(async () => undefined),
  signIn: vi.fn(async (_email: string, _password: string) => ({ ok: true }) as { ok: true } | { ok: false; message: string }),
  syncNow: vi.fn(async () => undefined),
  check: vi.fn(async () => undefined),
  update: { status: 'idle' } as UpdateState,
  sync: { syncing: false } as { syncing: boolean; last?: unknown },
  live: true,
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`settings-${crypto.randomUUID()}`)
  const store = createLocalStore(db, {
    userId: () => '11111111-1111-4111-8111-111111111111',
  })
  data.store = store
  return {
    db,
    store,
    auth: { signOut: data.signOut, signIn: data.signIn },
    useAuth: () => ({ status: 'signed_in', userId: '11111111-1111-4111-8111-111111111111', email: 'une@example.com', admin: data.admin, live: data.live }),
    scheduler: { syncNow: data.syncNow },
    useSyncStatus: () => data.sync,
    usePendingChanges: () => 0,
    planRemindersNow: async () => {},
    updatesSupported: () => true,
    useAppUpdate: () => data.update,
    updater: { check: data.check, update: vi.fn(), allowInstall: vi.fn() },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const share = vi.hoisted(() => ({ shareExport: vi.fn(async () => true) }))
vi.mock('@/data/share-export', () => share)
const notifications = vi.hoisted(() => ({ permission: 'unavailable' }))
vi.mock('@/lib/reminders-native', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/reminders-native')>()), reminderPermission: async () => notifications.permission }))
const setVisibility = (value: 'hidden' | 'visible') =>
  act(() => {
    Object.defineProperty(document, 'visibilityState', { value, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })

const release: Release = {
  version: '0.30.0',
  apk: 'TrainingHub-0.30.0.apk',
  sha256: 'a'.repeat(64),
  bytes: 12_582_912,
  notes: ['Ushqimi me AI'],
  publishedAt: '2026-12-01T10:00:00Z',
}

async function renderSettings() {
  const { SettingsPage } = await import('./settings')
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/cilesimet', element: <SettingsPage /> },
      { path: '/cilesimet/pamja', element: <h1>Pamja</h1> },
      { path: '/cilesimet/rikujtuesit', element: <h1>Rikujtuesit</h1> },
    ],
    { initialEntries: ['/', '/cilesimet'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('button', { name: /^Oraret/ })
  await screen.findByRole('region', { name: 'Stërvitja ime' })
  await screen.findByRole('button', { name: /^Gjinia/ })
  return router
}

const row = (name: RegExp) => screen.getByRole('button', { name })
const group = (name: string) => screen.getByRole('region', { name })

describe('cilësimet', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80.5, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = 'dark oled'
    data.signOut.mockClear()
    data.update = { status: 'idle' }
    data.sync = { syncing: false }
    data.live = true
  })
  afterEach(() => {
    act(() => language.set('sq'))
    act(() => background.set('solid'))
  })

  it('seksionet e bordit me vlerat e tanishme; ato të etapave të tjera mungojnë', async () => {
    await renderSettings()
    expect(screen.getByRole('heading', { level: 1, name: 'Cilësimet' })).toBeInTheDocument()
    // AI (V2-E1-11): përdorimi i muajit, që hap Cilësimet › AI.
    expect(await screen.findByRole('link', { name: 'Përdorimi këtë muaj, 0,00\u00a0€ nga 10\u00a0€' })).toHaveAttribute('href', '/cilesimet/ai')
    expect(await screen.findByRole('switch', { name: /^A e dije\?/ })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Profili', 'Stërvitja ime', 'Lidhjet', 'Mëso', 'Njoftimet', 'AI', 'Sinkronizimi', 'Llogaria dhe ndihma', 'Versioni'])
    expect(row(/^Pesha/)).toHaveTextContent('80,5 kg')
    expect(row(/^Ditët e stërvitjes/)).toHaveTextContent('Hën, Mar, Enj, Pre')
    expect(row(/^Oraret/)).toHaveTextContent('18:00 · zgjimi 07:00 · gjumi 23:00')
    // V225l: tema, sfondi, njësia dhe gjuha janë një rresht me vlerat poshtë.
    expect(screen.getByRole('link', { name: 'Pamja dhe gjuha, OLED · kg · Shqip' })).toHaveAttribute('href', '/cilesimet/pamja')
    expect(document.querySelectorAll('a[href="/cilesimet/pamja"]')).toHaveLength(1)
    expect(within(group('Njoftimet')).getByRole('link', { name: /^Rikujtuesit/ })).toHaveTextContent('Stërvitja, vaktet, suplementet, uji, matjet')
    for (const later of ['Admini', 'Ora']) expect(screen.queryByRole('region', { name: later })).toBeNull()
  })

  it('gjinia te Profili: "Zgjidh" para zgjedhjes, pastaj ruhet; edhe në anglisht', async () => {
    const user = userEvent.setup()
    await renderSettings()
    expect(row(/^Gjinia/)).toHaveTextContent('Zgjidh')
    await user.click(row(/^Gjinia/))
    const dialog = await screen.findByRole('dialog', { name: 'Gjinia' })
    expect(within(dialog).getByRole('radio', { name: 'Burrë' })).not.toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: 'Grua' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(row(/^Gjinia/)).toHaveTextContent('Grua'))
    expect((await data.store.all('user_settings'))[0].sex).toBe('female')
    expect((await data.store.all('user_settings'))[0].targets_from ?? null).toBeNull()
    act(() => language.set('en'))
    expect(row(/^Sex/)).toHaveTextContent('Woman')
  })

  it('gjinia me objektivat personale aktive rillogarit objektivat nga sot', async () => {
    const { saveTargetsProfile, EMPTY_TARGETS_PROFILE, readTargetsProfile } = await import('@/data/targets-profile')
    const goalWeight = { kg: 92, startKg: 88, setOn: '2026-12-01' }
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'light', goal: 'gain', goalWeight }, '2026-12-01')
    const before = await readTargetsProfile(data.store)
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Gjinia/))
    await user.click(within(await screen.findByRole('dialog', { name: 'Gjinia' })).getByRole('radio', { name: 'Grua' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(row(/^Gjinia/))
    await user.click(within(await screen.findByRole('dialog', { name: 'Gjinia' })).getByRole('radio', { name: 'Burrë' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const after = await readTargetsProfile(data.store)
    // Pesha e synuar (V189) kalon bashkë me pjesën tjetër të profilit.
    expect(after).toMatchObject({ sex: 'male', heightCm: 185, goal: 'gain', goalWeight })
    // Data e fillimit mbetet ajo e ruajtjes së parë.
    expect(after.from).toBe(before.from)
  })

  it('"Stërvitja ime": programi, java, niveli, qëllimi, vendi dhe shënimi; zgjedhjet ruhen; edhe në anglisht', async () => {
    const user = userEvent.setup()
    await renderSettings()
    const mine = await screen.findByRole('region', { name: 'Stërvitja ime' })
    expect(mine.parentElement).toHaveAttribute('id', 'stervitja')
    expect(within(mine).getByRole('link', { name: /^Programi/ })).toHaveAttribute('href', '/programet')
    expect(within(mine).getByRole('link', { name: /^Programi/ })).toHaveTextContent('Shortcut to Size')
    expect(within(mine).getByRole('link', { name: /^Java/ })).toHaveTextContent('JavaJava 0 · pastaj 12 javë')
    for (const name of ['Niveli', 'Qëllimi', 'Vendi']) expect(within(mine).getByRole('button', { name: new RegExp(`^${name}`) })).toHaveTextContent('Zgjidh')
    expect(screen.getByText(/^Kur mbaron programi, të propozojmë nivelin tjetër\./)).toHaveTextContent('programi aktiv mbetet derisa ta ndërrosh ti.')

    // Pa profil (llogari e vjetër): të tria pyetjet në një fletë, "Ruaj" vetëm kur janë zgjedhur të tria.
    await user.click(row(/^Qëllimi/))
    const first = await screen.findByRole('dialog', { name: 'Stërvitja ime' })
    const save = within(first).getByRole('button', { name: 'Ruaj' })
    expect(save).toBeDisabled()
    await user.click(within(first).getByRole('radio', { name: 'Fillestar' }))
    await user.click(within(first).getByRole('radio', { name: 'Masë muskulore' }))
    expect(save).toBeDisabled()
    await user.click(within(first).getByRole('radio', { name: 'Palestër' }))
    await user.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const { readTrainingProfile } = await import('@/data/training-profile')
    expect(await readTrainingProfile(data.store)).toEqual({ level: 'beginner', goal: 'mass', place: 'gym' })

    await user.click(row(/^Niveli/))
    await user.click(within(await screen.findByRole('dialog', { name: 'Niveli' })).getByRole('radio', { name: 'Mesatar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(row(/^Qëllimi/))
    await user.click(within(await screen.findByRole('dialog', { name: 'Qëllimi' })).getByRole('radio', { name: 'Forcë' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(row(/^Vendi/))
    await user.click(within(await screen.findByRole('dialog', { name: 'Vendi' })).getByRole('radio', { name: 'Shtëpi, me dumbbell' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(row(/^Vendi/)).toHaveTextContent('Shtëpi, me dumbbell'))
    expect(row(/^Niveli/)).toHaveTextContent('Mesatar')
    expect(row(/^Qëllimi/)).toHaveTextContent('Forcë')
    expect(await readTrainingProfile(data.store)).toEqual({ level: 'intermediate', goal: 'strength', place: 'home' })
    // "Ekrani i ndezur" (V247): i fikur në fillim, vetëm në këtë telefon.
    const awake = within(screen.getByRole('region', { name: 'Stërvitja ime' })).getByRole('switch', { name: /^Ekrani i ndezur gjatë stërvitjes/ })
    expect(awake).not.toBeChecked()
    await user.click(awake)
    await waitFor(() => expect(awake).toBeChecked())
    expect(await (await import('@/data/screen-on')).readScreenOn(data.store)).toBe(true)
    // Ndryshimi prek vetëm rekomandimin: programi aktiv mbetet.
    expect(within(screen.getByRole('region', { name: 'Stërvitja ime' })).getByRole('link', { name: /^Programi/ })).toHaveTextContent('Shortcut to Size')

    act(() => language.set('en'))
    const english = screen.getByRole('region', { name: 'My training' })
    expect(within(english).getByRole('switch', { name: /^Keep the screen on during workouts/ })).toBeChecked()
    expect(within(english).getByRole('link', { name: /^Programme/ })).toHaveTextContent('Shortcut to Size')
    expect(within(english).getByRole('button', { name: /^Level/ })).toHaveTextContent('Intermediate')
    expect(within(english).getByRole('button', { name: /^Goal/ })).toHaveTextContent('Strength')
    expect(within(english).getByRole('button', { name: /^Place/ })).toHaveTextContent('Home, with dumbbells')
    expect(screen.getByText(/^When the programme ends, we suggest the next level\./)).toBeInTheDocument()
  })

  it('admini (V42) sheh "Kufiri i AI-së" te grupi Admini', async () => {
    data.admin = true
    try {
      await renderSettings()
      expect(within(group('Admini')).getByRole('link', { name: 'Kufiri i AI-së, Kostoja dhe kufiri për çdo person' })).toHaveAttribute('href', '/cilesimet/admin')
    } finally {
      data.admin = false
    }
  })

  it('admini sheh "Lista e ushqimeve" te grupi Admini; miku jo (V135)', async () => {
    data.admin = true
    try {
      await renderSettings()
      expect(within(group('Admini')).getByRole('link', { name: 'Lista e ushqimeve, Drafte, pjata dhe publikimi' })).toHaveAttribute('href', '/cilesimet/admin/ushqimet')
    } finally {
      data.admin = false
    }
  })

  it('miku nuk sheh grupin Admini as "Lista e ushqimeve"', async () => {
    await renderSettings()
    expect(screen.queryByRole('link', { name: /Lista e ushqimeve/ })).not.toBeInTheDocument()
  })

  it('mbrapa kthehet aty nga erdhi përdoruesi', async () => {
    const user = userEvent.setup()
    const router = await renderSettings()
    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    expect(router.state.location.pathname).toBe('/')
  })

  it('"Dil" në fund pyet një herë dhe del vetëm pas konfirmimit', async () => {
    const user = userEvent.setup()
    await renderSettings()
    expect(screen.getByText('Dalja nuk fshin të dhënat në telefon.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dil' }))
    const sheet = screen.getByRole('dialog', { name: 'Dil nga llogaria' })
    expect(sheet).toHaveTextContent('Të dhënat mbeten në telefon')
    expect(within(sheet).queryByRole('note')).not.toBeInTheDocument()
    expect(data.signOut).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Dil nga llogaria' }))
    expect(data.signOut).toHaveBeenCalledOnce()
  })

  it('me server që nuk përgjigjet, "Dil" thotë që nuk hyhet dot përsëri (V163)', async () => {
    data.sync = { syncing: false, last: { status: 'unreachable', at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 } }
    const user = userEvent.setup()
    await renderSettings()
    expect(group('Sinkronizimi')).toHaveTextContent('Serveri nuk përgjigjet')
    expect(within(group('Sinkronizimi')).getByRole('button', { name: 'Sinkronizo tani' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Dil' }))
    expect(screen.getByRole('note')).toHaveTextContent('Po dole, hyn përsëri vetëm kur serveri të përgjigjet, ose me një kopje të ruajtur.')
  })

  it('"Dil" paralajmëron edhe kur sesioni mungon: gjendja është "Hyr përsëri" dhe serveri mund të jetë i ndalur (V163)', async () => {
    data.live = false
    data.sync = { syncing: false, last: { status: 'signed_out', at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 } }
    const user = userEvent.setup()
    await renderSettings()
    await user.click(screen.getByRole('button', { name: 'Dil' }))
    expect(screen.getByRole('note')).toHaveTextContent('Telefoni nuk ka lidhje me serverin tani.')
  })

  it('sesioni i mbaruar: "Hyr" hap fletën me emailin e llogarisë dhe hyn pa dalë nga app-i (V163)', async () => {
    data.sync = { syncing: false, last: { status: 'signed_out', at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 } }
    const user = userEvent.setup()
    await renderSettings()
    const sync = group('Sinkronizimi')
    expect(sync).toHaveTextContent('Hyr përsëri')
    expect(within(sync).queryByRole('button', { name: 'Sinkronizo tani' })).not.toBeInTheDocument()
    await user.click(within(sync).getByRole('button', { name: 'Hyr' }))
    const sheet = screen.getByRole('dialog', { name: 'Hyr përsëri' })
    expect(within(sheet).getByLabelText('Emaili')).toHaveValue('une@example.com')
    data.signIn.mockResolvedValueOnce({ ok: false, message: 'Kjo është një llogari tjetër.' })
    await user.type(within(sheet).getByLabelText('Fjalëkalimi'), 'sekret')
    await user.click(within(sheet).getByRole('button', { name: 'Hyr' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Kjo është një llogari tjetër.')
    await user.click(within(sheet).getByRole('button', { name: 'Hyr' }))
    expect(data.signIn).toHaveBeenLastCalledWith('une@example.com', 'sekret')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('në anglisht: serveri që nuk përgjigjet dhe hyrja përsëri', async () => {
    data.sync = { syncing: false, last: { status: 'signed_out', at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 } }
    await renderSettings()
    act(() => language.set('en'))
    expect(group('Sync')).toHaveTextContent('Sign in again')
    expect(within(group('Sync')).getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('oraret ndryshohen në një fletë me − dhe + dhe ruhen me "Ruaj"', async () => {
    const { readProfile } = await import('@/data/profile')
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Oraret/))
    const sheet = screen.getByRole('dialog', { name: 'Oraret' })
    await user.click(within(sheet).getByRole('button', { name: 'Ora e stërvitjes 15 minuta më vonë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Zgjimi 15 minuta më herët' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await vi.waitFor(async () => expect(await readProfile(data.store)).toMatchObject({ trainingTime: '18:15', wakeTime: '06:45', sleepTime: '23:00' }))
    expect(await screen.findByRole('button', { name: /^Oraret, 18:15 · zgjimi 06:45/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('pesha ruhet si matja e sotme; një peshë e pavlefshme nuk ruhet dhe e thotë', async () => {
    const { readProfile } = await import('@/data/profile')
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Pesha/))
    const sheet = screen.getByRole('dialog', { name: 'Pesha' })
    const input = within(sheet).getByLabelText('Pesha')
    await user.clear(input)
    await user.type(input, '3{enter}')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Shkruaj një peshë mes 30 dhe 300 kg, p.sh. 80,5.')
    await user.clear(input)
    await user.type(input, '79,8{enter}')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await vi.waitFor(async () => expect((await readProfile(data.store)).weightKg).toBe(79.8))
  })

  it('pesha (V209): matja e vjetër ka datën, fleta nis bosh dhe "Ruaj" pa prekje nuk ruan; larg të fundit pyet', async () => {
    const { localDate } = await import('@/data/profile')
    const user = userEvent.setup()
    const today = localDate(data.store.now())
    const rows = await data.store.all('body_measurements')
    for (const measurement of rows) await data.store.remove('body_measurements', measurement.id)
    await data.store.put('body_measurements', { date: '2026-01-22', weight_kg: 89.4 })
    const todayRows = async () => (await data.store.where('body_measurements', 'date', today)).map((measurement) => measurement.weight_kg)
    await renderSettings()
    await waitFor(() => expect(row(/^Pesha/)).toHaveTextContent('Pesha22 janar89,4 kg'))
    await user.click(row(/^Pesha/))
    let sheet = screen.getByRole('dialog', { name: 'Pesha' })
    const input = within(sheet).getByLabelText('Pesha')
    expect(input).toHaveValue('')
    expect(input).toHaveAttribute('placeholder', '89,4')
    await user.click(input)
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    // Fleta nuk mbyllet pa fjalë: e thotë dhe ofron "Njësoj".
    expect(within(sheet).getByRole('alert')).toHaveTextContent(/Sot s’është ruajtur ende asgjë/)
    expect(await todayRows()).toEqual([])
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(row(/^Pesha/))
    sheet = screen.getByRole('dialog', { name: 'Pesha' })
    await user.type(within(sheet).getByLabelText('Pesha'), '48,9{enter}')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(/48,9 kg, 40,5 kg më pak se më 22 janar\./)
    // Prekja e dytë e një prekjeje të dyfishtë nuk e konfirmon.
    await user.click(within(sheet).getByRole('button', { name: 'Po, ruaje' }))
    expect(await todayRows()).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 550))
    await user.click(within(sheet).getByRole('button', { name: 'Po, ruaje' }))
    await waitFor(async () => expect(await todayRows()).toEqual([48.9]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await data.store.put('body_measurements', { date: today, weight_kg: 80.5, id: (await data.store.where('body_measurements', 'date', today))[0].id })
  })

  it('oraret (V209): me orë sipas ditës rreshti e thotë, fleta s\'ka orën e stërvitjes por lidhjen, dhe ato mbeten', async () => {
    const user = userEvent.setup()
    const [settings] = await data.store.all('user_settings')
    const times = { 1: '18:00', 2: '18:00', 4: '18:00', 5: '10:00' }
    const before = settings.training_times
    await data.store.put('user_settings', { id: settings.id, training_days: [1, 2, 4, 5], training_times: times })
    await renderSettings()
    await waitFor(() => expect(row(/^Oraret/)).toHaveTextContent('sipas ditës · zgjimi'))
    await user.click(row(/^Oraret/))
    const sheet = screen.getByRole('dialog', { name: 'Oraret' })
    expect(within(sheet).queryByLabelText('Ora e stërvitjes')).not.toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /^Ora e stërvitjes/ })).toHaveAttribute('href', '/ushqimi/oraret')
    await user.click(within(sheet).getByRole('button', { name: 'Zgjimi 15 minuta më herët' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((await data.store.all('user_settings'))[0].training_times).toEqual(times)
    await data.store.put('user_settings', { id: settings.id, training_times: before })
  })

  it('ditët: pa asnjë ditë nuk ruhet; me një ditë më shumë ruhet', async () => {
    const { readProfile } = await import('@/data/profile')
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Ditët e stërvitjes/))
    const sheet = screen.getByRole('dialog', { name: 'Ditët e stërvitjes' })
    for (const day of ['E hënë', 'E martë', 'E enjte', 'E premte']) await user.click(within(sheet).getByRole('button', { name: day }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Zgjidh të paktën një ditë stërvitjeje.')
    for (const day of ['E hënë', 'E martë', 'E enjte', 'E premte', 'E shtunë']) await user.click(within(sheet).getByRole('button', { name: day }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await vi.waitFor(async () => expect((await readProfile(data.store)).trainingDays).toEqual([1, 2, 4, 5, 6]))
  })

  it('sinkronizimi: gjendja me fjalë dhe "Sinkronizo tani"; eksporti është te Llogaria, këtu vetëm lidhja', async () => {
    const user = userEvent.setup()
    data.sync = { syncing: false, last: { status: 'ok', at: new Date(Date.now() - 2 * 60_000).toISOString(), pushed: 0, pulled: 0, rejected: 0 } }
    await renderSettings()
    const sync = group('Sinkronizimi')
    expect(within(sync).getByRole('status')).toHaveTextContent('I sinkronizuarpara 2 min')
    await user.click(within(sync).getByRole('button', { name: 'Sinkronizo tani' }))
    expect(data.syncNow).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Eksporto të dhënat' })).toBeNull()
    expect(within(sync).getByRole('link', { name: /^Eksporti dhe rikthimi/ })).toHaveAttribute('href', '/cilesimet/llogaria')
  })

  it('njoftimet e ndaluara thuhen te rreshti i rikujtuesve, edhe në anglisht; leja e kthyer lexohet sërish (V225j)', async () => {
    notifications.permission = 'denied'
    await renderSettings()
    const reminders = () => within(group('Njoftimet')).getByRole('link', { name: /^Rikujtuesit/ })
    expect(reminders()).toHaveTextContent('Njoftimet janë të ndaluara te telefoni')
    act(() => language.set('en'))
    expect(screen.getByRole('link', { name: /^Reminders/ })).toHaveTextContent('Notifications are blocked on the phone')
    act(() => language.set('sq'))
    notifications.permission = 'granted'
    setVisibility('hidden')
    setVisibility('visible')
    await waitFor(() => expect(reminders()).toHaveTextContent('Stërvitja, vaktet, suplementet, uji, matjet'))
    notifications.permission = 'unavailable'
  })

  it('burimet dhe licencat: modeli 3D, ushtrimet, ushqimet dhe shkronjat me atribuimin e tyre', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Burimet dhe licencat/))
    const sheet = screen.getByRole('dialog', { name: 'Burimet dhe licencat' })
    expect(sheet).toHaveTextContent('BodyParts3D, (c) The Database Center for Life Science')
    expect(sheet).toHaveTextContent('CC BY-SA 2.1 Japan')
    expect(sheet).toHaveTextContent('free-exercise-db')
    expect(sheet).toHaveTextContent('Open Database License')
    expect(sheet).toHaveTextContent('USDA FoodData Central')
    expect(sheet).toHaveTextContent('Barlow, Barlow Condensed')
  })

  it('burimet: Lista e Vrullit me versionin, numrin e rreshtave, atribuimin e secilit burim dhe lidhjet te burimi e licenca', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.click(row(/^Burimet dhe licencat/))
    const sheet = screen.getByRole('dialog', { name: 'Burimet dhe licencat' })
    const list = within(sheet).getByRole('region', { name: 'Lista e Vrullit' })
    expect(list).toHaveTextContent(/Versioni 1 · 21\D298 ushqime/)
    expect(list).toHaveTextContent('Karbohidratet tregohen pa fibrat')
    expect(list).toHaveTextContent('Emrat shqip janë përkthime nga anglishtja')
    const items = within(list).getAllByRole('listitem')
    expect(items.map((item) => item.querySelector('span')?.textContent)).toEqual(['USDA FoodData Central', 'ANSES Ciqual', 'McCance and Widdowson’s CoFID', 'Livsmedelsverket', 'Open Food Facts', 'Pjatat shqiptare'])
    // Çdo burim: licenca, atribuimi që e kërkon, versionet dhe numri; lidhjet hapen jashtë.
    expect(items[0]).toHaveTextContent('CC0 1.0')
    expect(items[0]).toHaveTextContent('FoodData Central, 2019. fdc.nal.usda.gov.')
    expect(items[0]).toHaveTextContent(/13\D199 ushqime · Versioni 2026-04-30 · Versioni 2018-04 · Versioni 2024-10-31/)
    expect(items[1]).toHaveTextContent('etalab 2.0')
    expect(items[1]).toHaveTextContent('Anses, Table de composition nutritionnelle des aliments Ciqual 2025')
    expect(items[2]).toHaveTextContent('Contains public sector information licensed under the Open Government Licence v3.0')
    expect(items[2]).toHaveTextContent('(c) Crown copyright')
    expect(items[3]).toHaveTextContent('CC BY 4.0')
    expect(items[3]).toHaveTextContent('The Swedish Food Agency (Livsmedelsverket)')
    expect(items[4]).toHaveTextContent('Contains data from Open Food Facts, available under the Open Database License')
    expect(items[4]).toHaveTextContent('ODbL')
    // Pjatat shqiptare (V65): receta nga burimet e shënuara te çdo pjatë; pa lidhje këtu (lidhjet janë te faqja e pjatës).
    expect(items[5]).toHaveTextContent('Pjatat shqiptare: receta nga burimet e shënuara te çdo pjatë.')
    expect(items[5]).toHaveTextContent('30 ushqime')
    expect(within(items[5]).queryAllByRole('link')).toHaveLength(0)
    const links = items.slice(0, 5).map((item) => within(item).getAllByRole('link').map((anchor) => [anchor.textContent, anchor.getAttribute('href'), anchor.getAttribute('target'), anchor.getAttribute('rel')]))
    expect(links[0]).toEqual([['Burimi', 'https://fdc.nal.usda.gov/', '_blank', 'noreferrer'], ['Licenca', 'https://creativecommons.org/publicdomain/zero/1.0/', '_blank', 'noreferrer']])
    expect(links[3][1][1]).toBe('https://creativecommons.org/licenses/by/4.0/')
    expect(links[4][1][1]).toBe('https://opendatacommons.org/licenses/odbl/1-0/')
    expect(links[2][1][1]).toBe('https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/')
    expect(links[1][1][1]).toBe('https://spdx.org/licenses/etalab-2.0.html')
  })

  it('burimet në anglisht: titujt dhe përshkrimet në anglisht, atribuimet e licencave të njëjta', async () => {
    const user = userEvent.setup()
    await renderSettings()
    act(() => language.set('en'))
    await user.click(await screen.findByRole('button', { name: /^Sources and licences/ }))
    const sheet = screen.getByRole('dialog', { name: 'Sources and licences' })
    const list = within(sheet).getByRole('region', { name: 'The Vrull food list' })
    expect(list).toHaveTextContent(/Version 1 · 21,298 foods/)
    expect(list).toHaveTextContent('Albanian names are translations from English')
    expect(list).toHaveTextContent('Contains data from Open Food Facts, available under the Open Database License')
    expect(within(list).getAllByRole('link', { name: 'Licence' })).toHaveLength(5)
    expect(list).toHaveTextContent('Albanian dishes: recipes from the sources named on each dish.')
  })

  it('versioni: "Vrull" me versionin nga package.json dhe "Kontrollo tani"', async () => {
    const user = userEvent.setup()
    data.update = { status: 'current' }
    await renderSettings()
    const version = group('Versioni')
    expect(version).toHaveTextContent(`Vrull ${pkg.version}`)
    expect(version).toHaveTextContent('I fundit')
    await user.click(within(version).getByRole('button', { name: 'Kontrollo tani' }))
    expect(data.check).toHaveBeenCalledWith({ force: true })
  })

  it('versioni: kur ka version të ri, rreshti e thotë dhe hap fletën e përditësimit', async () => {
    const user = userEvent.setup()
    data.update = { status: 'available', release }
    const router = await renderSettings()
    await user.click(within(group('Versioni')).getByRole('button', { name: `Vrull ${pkg.version}, 0.30.0 është gati` }))
    expect(router.state.location.search).toBe('?ndrysho=perditesimi')
    expect(screen.getByRole('dialog', { name: 'Versioni 0.30.0' })).toBeInTheDocument()
  })

  it('i gjithë ekrani në anglisht, pa rinisje', async () => {
    await renderSettings()
    act(() => language.set('en'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Use this month, €0.00 of €10' })).toBeInTheDocument()
    expect(await screen.findByRole('switch', { name: /^Did you know\?/ })).toBeChecked()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Profile', 'My training', 'Connections', 'Learn', 'Notifications', 'AI', 'Sync', 'Account and help', 'Version'])
    // Provat e mësipërme kanë ndryshuar peshën, ditët dhe oraret: formatet britanike kontrollohen këtu.
    expect(row(/^Weight/)).toHaveTextContent(/^Weight\d+\.\d\skg$/)
    expect(row(/^Training days/)).toHaveTextContent(/^Training daysMon, Tue, Thu, Fri/)
    expect(row(/^Times/)).toHaveTextContent(/\d\d:\d\d · wake \d\d:\d\d · sleep \d\d:\d\d/)
    expect(screen.getByRole('link', { name: 'Appearance and language, OLED · kg · English' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Reminders/ })).toHaveTextContent('Workouts, meals, supplements, water, measurements')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('Mëso: çelësi "A e dije?" i ndezur; fikja ruhet te cilësimet që sinkronizohen (user_settings.learn_facts)', async () => {
    await renderSettings()
    const learn = await screen.findByRole('region', { name: 'Mëso' })
    const toggle = within(learn).getByRole('switch', { name: /^A e dije\?/ })
    expect(toggle).toBeChecked()
    expect(learn).toHaveTextContent('Një fakt në ditë te Sot, gjatë pushimit dhe pas ushqimit.')
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    await waitFor(async () => expect((await data.store.all('user_settings'))[0].learn_facts).toBe(false))
    await userEvent.click(toggle)
    await waitFor(async () => expect((await data.store.all('user_settings'))[0].learn_facts).toBe(true))
  })

  it('rikujtuesit e fikur dalin te rreshti', async () => {
    const { setReminderToggle } = await import('@/data/reminders')
    await setReminderToggle(data.store, 'meals', false)
    await renderSettings()
    await waitFor(() => expect(screen.getByRole('link', { name: /^Rikujtuesit/ })).toHaveTextContent('Stërvitja, suplementet, uji, matjet'))
    await setReminderToggle(data.store, 'meals', true)
  })
})
