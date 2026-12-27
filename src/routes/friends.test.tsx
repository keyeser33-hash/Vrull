import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { CardPayload, FriendInvite, FriendsRemote } from '@/data/friends'
import { followSync } from '@/data/server-state'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Miqtë, vala 4a (V84–V88) me store të vërtetë dhe server në kujtesë: e mërkurë 9 dhjetor 2026, java 7–13 dhjetor.
const ME = '11111111-1111-4111-8111-111111111111'
const data = vi.hoisted(() => ({
  store: null as unknown as LocalStore,
  admin: true,
  offline: false,
  /** Me çfarë gabimi dështon leximi kur `offline`. */
  failure: 'pa rrjet',
  challengesFail: false,
  rows: [] as { user_id: string; name: string; payload: unknown; updated_at: string }[],
  invites: [] as { id: string; code: string; expiresAt: string; usedAt: string | null }[],
  challenges: [] as { monday: string; kind: string; target: number; title: string | null }[],
  cheers: [] as { from_user: string; to_user: string; subject: string }[],
  removed: [] as string[],
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`friends-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  const friendsRemote: FriendsRemote = {
    cards: async () => {
      if (data.offline) throw new Error(data.failure)
      // Si RLS: i hequri lexon vetëm kartën e vet; të tjerët nuk e sheh kartën e të hequrit (pronari po).
      if (data.removed.includes('11111111-1111-4111-8111-111111111111')) return data.rows.filter((row) => row.user_id === '11111111-1111-4111-8111-111111111111')
      return data.admin ? data.rows : data.rows.filter((row) => !data.removed.includes(row.user_id))
    },
    saveCard: async (card: { userId: string; name: string; payload: CardPayload }) => {
      data.rows = [...data.rows.filter((row) => row.user_id !== card.userId), { user_id: card.userId, name: card.name, payload: card.payload, updated_at: '2026-12-09T10:00:00Z' }]
    },
    invites: async (): Promise<FriendInvite[]> => data.invites,
    createInvite: async (code: string, expiresAt: string) => void data.invites.unshift({ id: `i${data.invites.length + 1}`, code, expiresAt, usedAt: null }),
    removeInvite: async (id: string) => void (data.invites = data.invites.filter((invite) => invite.id !== id)),
    redeem: async () => ({ ok: true }),
    challenges: async (mondays: string[]) => {
      if (data.challengesFail) throw new Error('friend_challenges')
      return data.challenges.filter((row) => mondays.includes(row.monday))
    },
    setChallenge: async (monday: string, challenge: { kind: string; target: number; title: string | null }) => {
      if (data.challenges.some((row) => row.monday === monday)) return false
      data.challenges.push({ monday, ...challenge })
      return true
    },
    cheers: async () => data.cheers,
    cheer: async (toUser: string, subject: string) => void data.cheers.push({ from_user: '11111111-1111-4111-8111-111111111111', to_user: toUser, subject }),
    uncheer: async (toUser: string, subject: string) => void (data.cheers = data.cheers.filter((row) => !(row.to_user === toUser && row.subject === subject && row.from_user === '11111111-1111-4111-8111-111111111111'))),
    removed: async () => data.removed,
    removeFriend: async (id: string) => void data.removed.push(id),
    restoreFriend: async (id: string) => void (data.removed = data.removed.filter((row) => row !== id)),
  }
  return { store, friendsRemote, useAuth: () => ({ status: 'signed_in', userId: '11111111-1111-4111-8111-111111111111', email: 'a@example.com', admin: data.admin }), useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const friend = (id: string, name: string, dates: string[], streakWeeks: number) => ({
  user_id: id,
  name,
  payload: { program: 'Shortcut to Size · Java 3', streakWeeks, recordsTotal: 7, sessions: dates.map((date) => ({ date, dayName: 'Shpinë, biceps, bark', minutes: 52, sets: 27 })), records: [{ exercise: 'Bench Press', weightKg: 60, reps: 10, e1rmKg: 80, date: dates[0] }] },
  updated_at: '2026-12-09T08:00:00Z',
})

async function renderAt(path: string) {
  const { FriendsPage } = await import('./friends')
  const { FriendProfilePage } = await import('./friend-profile')
  const { FriendInvitePage } = await import('./friend-invite')
  const { FriendChallengesPage } = await import('./friend-challenges')
  const router = createMemoryRouter(
    [
      { path: '/miqte', element: <FriendsPage /> },
      { path: '/miqte/fto', element: <FriendInvitePage /> },
      { path: '/miqte/sfida', element: <FriendChallengesPage /> },
      { path: '/miqte/:friendId', element: <FriendProfilePage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Miqtë', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T08:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
    vi.setSystemTime(new Date('2026-12-09T20:00:00'))
  })
  afterAll(() => vi.useRealTimers())
  beforeEach(async () => {
    // Emri i Profilit (V116) ruhet te cilësimet; çdo provë nis pa emër.
    const row = (await data.store.all('user_settings'))[0]
    await data.store.put('user_settings', { id: row.id, display_name: null, avatar: null })
    data.admin = true
    data.offline = false
    data.failure = 'pa rrjet'
    data.challengesFail = false
    data.rows = [friend('a', 'Arbri', ['2026-12-09', '2026-12-08', '2026-12-07'], 3), friend('d', 'Dea', ['2026-12-07'], 0)]
    data.invites = []
    data.challenges = []
    data.cheers = []
    data.removed = []
    localStorage.clear()
  })
  afterEach(() => language.set('sq'))

  it('pa emër: kërkon emrin; pas tij dal te renditja me sfidën e javës', async () => {
    const user = userEvent.setup()
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Emri yt te miqtë' })).toBeInTheDocument()
    expect(screen.getByText('Java · 7 dhjetor – 13 dhjetor')).toBeInTheDocument()
    const ranking = screen.getAllByRole('list')[0]
    expect(within(ranking).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual(['Vendi 1: Arbri, 3 stërvitje të mbyllura. Hap profilin', 'Vendi 2: Dea, 1 stërvitje e mbyllur. Hap profilin'])
    await user.type(screen.getByLabelText('Emri'), 'Andi')
    await user.click(screen.getByRole('button', { name: 'Ruaj emrin' }))
    expect(await screen.findByRole('heading', { level: 2, name: '4 stërvitje këtë javë' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Ti: 0 nga 4 stërvitje të mbyllura' })).toBeInTheDocument()
    expect(screen.getByText('Edhe 4 dhe e mbyll. Arbri është 3 përpara.')).toBeInTheDocument()
    expect(screen.getByText('edhe 4 ditë')).toBeInTheDocument()
    expect(within(screen.getAllByRole('list')[0]).getAllByRole('link').at(-1)).toHaveAccessibleName('Vendi 3: Ti, 0 stërvitje të mbyllura. Hap profilin')
    expect(data.rows.find((row) => row.user_id === ME)).toMatchObject({ name: 'Andi', payload: { program: 'Shortcut to Size · Java 0', sessions: [] } })
    expect(screen.getByRole('link', { name: 'Fto një mik' })).toHaveAttribute('href', '/miqte/fto')
    expect(screen.getByText('Miqtë shohin stërvitjet, rekordet, vargun dhe sa ditë shënove ushqimin, proteinën dhe ujin, kurrë çfarë ose sa hëngre. Pesha, matjet, fotot dhe videot mbeten të tuat.')).toBeInTheDocument()
  })

  it('miku (jo pronari) nuk e sheh "Fto një mik"; pa internet dhe pa kopje del mesazhi me "Provo sërish"', async () => {
    data.admin = false
    data.offline = true
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const user = userEvent.setup()
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Miqtë duan internet' })).toBeInTheDocument()
    online.mockRestore()
    data.offline = false
    await user.click(screen.getByRole('button', { name: 'Provo sërish' }))
    expect((await screen.findAllByRole('list')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Fto një mik' })).not.toBeInTheDocument()
  })

  it('pronari heq një mik nga profili (me konfirmim), ai zhduket nga renditja dhe kthehet nga lista e të hequrve (V99a)', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/miqte/a')
    await user.click(await screen.findByRole('button', { name: 'Hiq nga grupi' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Ta heqim Arbri nga grupi?')
    await user.click(screen.getByRole('button', { name: 'Anulo' }))
    expect(data.removed).toEqual([])
    // "Mbrapa" mbyll pyetjen, jo profilin.
    await user.click(screen.getByRole('button', { name: 'Hiq nga grupi' }))
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/miqte/a')
    await user.click(screen.getByRole('button', { name: 'Hiq nga grupi' }))
    await user.click(screen.getByRole('button', { name: 'Hiq Arbri' }))
    await waitFor(() => expect(data.removed).toEqual(['a']))
    expect(await screen.findByRole('heading', { level: 2, name: 'Hequr nga grupi' })).toBeInTheDocument()
    expect(within(screen.getAllByRole('list')[0]).queryByText('Arbri')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ktheje Arbri në grup' }))
    await waitFor(() => expect(data.removed).toEqual([]))
    expect(screen.queryByRole('heading', { level: 2, name: 'Hequr nga grupi' })).not.toBeInTheDocument()
  })

  it('miku (jo pronari) nuk e sheh "Hiq nga grupi" dhe as listën e të hequrve; i hequri sheh "Nuk je më në grup" (V99a)', async () => {
    data.admin = false
    await renderAt('/miqte/a')
    await screen.findByRole('heading', { level: 1, name: 'Arbri' })
    expect(screen.queryByRole('button', { name: 'Hiq nga grupi' })).not.toBeInTheDocument()
    data.removed = [ME]
    language.set('en')
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'You’re no longer in the group' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Provo sërish' })).not.toBeInTheDocument()
  })

  it('profili i mikut: tri numrat, stërvitjet, rekordet dhe çfarë mbetet private', async () => {
    await renderAt('/miqte/a')
    expect(await screen.findByRole('heading', { level: 1, name: 'Arbri' })).toBeInTheDocument()
    expect(screen.getByText('Shortcut to Size · Java 3')).toBeInTheDocument()
    const terms = screen.getAllByRole('term').map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`)
    expect(terms).toEqual(['Këtë javë: 3stërvitje', 'Vargu: 3javë', 'Rekorde: 7gjithsej'])
    expect(screen.getAllByText('Shpinë, biceps, bark')).toHaveLength(3)
    expect(screen.getByText(/9 dhjetor · 52\smin · 27 sete$/)).toBeInTheDocument()
    expect(screen.getByText('60 × 10 · e1RM 80 kg')).toBeInTheDocument()
    expect(screen.getByText('Arbri: pesha, matjet, fotot, videot dhe ushqimi nuk shfaqen këtu.')).toBeInTheDocument()
  })

  it('fto një mik: krijon kodin, e tregon me vizë dhe e heq', async () => {
    const user = userEvent.setup()
    await renderAt('/miqte/fto')
    expect(await screen.findByText('Asnjë kod i hapur. Krijo një dhe dërgoja mikut.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Krijo kod ftese' }))
    await waitFor(() => expect(data.invites).toHaveLength(1))
    expect(data.invites[0].code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
    expect(await screen.findByText(`${data.invites[0].code.slice(0, 4)}-${data.invites[0].code.slice(4)}`)).toBeInTheDocument()
    expect(screen.getByText('Vlen deri më 16 dhjetor · Përdoret një herë')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kopjo lidhjen dhe kodin' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hiqe këtë kod' }))
    expect(await screen.findByRole('button', { name: 'Krijo kod ftese' })).toBeInTheDocument()
    expect(data.invites).toHaveLength(0)
  })

  it('V225i: ftesa që nuk u lexua pa internet lexohet vetë kur rrjeti kthehet', async () => {
    const { friendsRemote } = await import('@/data/app-data')
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const read = vi.spyOn(friendsRemote, 'invites').mockRejectedValueOnce(new Error('unreachable'))
    await renderAt('/miqte/fto')
    expect(await screen.findByText('Nuk u krye. Kontrollo internetin dhe provo sërish.')).toBeInTheDocument()
    online.mockRestore()
    act(() => void window.dispatchEvent(new Event('online')))
    await waitFor(() => expect(screen.queryByText('Nuk u krye. Kontrollo internetin dhe provo sërish.')).toBeNull())
    expect(read).toHaveBeenCalledTimes(2)
    read.mockRestore()
  })

  it('ftesat i sheh vetëm pronari', async () => {
    data.admin = false
    await renderAt('/miqte/fto')
    expect(await screen.findByText('Ftesat i krijon vetëm pronari i app-it.')).toBeInTheDocument()
  })

  it('gara e javës (V238): secili ka korsinë, rrethi ruhet te telefoni ku u pa dhe numri mbetet djathtas', async () => {
    const view = await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Gara e javës · stërvitje të mbyllura' })).toBeInTheDocument()
    expect(screen.getByText('Fundi i korsisë: 4 stërvitje të mbyllura.')).toBeInTheDocument()
    // Arbri 3 nga 4, Dea 1 nga 4.
    await waitFor(() => expect([...document.querySelectorAll('[data-runner]')].map((runner) => runner.getAttribute('data-runner'))).toEqual(['0.75', '0.25']))
    const { RACE_SEEN_KEY } = await import('@/friends/race')
    await waitFor(async () => expect(await data.store.readDevice(RACE_SEEN_KEY)).toEqual({ week: '2026-12-07|training', counts: { a: 3, d: 1 } }))
    act(() => language.set('en'))
    expect(screen.getByRole('heading', { level: 2, name: /^Race of the week · / })).toBeInTheDocument()
    expect(view.state.location.pathname).toBe('/miqte')
  })

  it('gara e rekordeve me qëllim 1 thotë njëjësin, në të dyja gjuhët (V238)', async () => {
    data.challenges = [{ monday: '2026-12-07', kind: 'record', target: 1, title: null }]
    await renderAt('/miqte')
    expect(await screen.findByText('Fundi i korsisë: 1 rekord.')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('End of the lane: 1 record.')).toBeInTheDocument()
  })

  /** Një seancë pa asnjë set nuk mbyllet (V251b). */
  async function oneSet(sessionId: string) {
    const [exercise] = await data.store.all('exercises')
    await data.store.put('set_logs', { session_id: sessionId, exercise_id: exercise.id, position: 0, set_number: 1, is_warmup: false, weight_kg: 60, reps: 10, logged_at: data.store.now().toISOString() })
  }

  it('kur numri im ndryshon nga "Kjo javë", rreshti im thotë sa janë të lira (V262d)', async () => {
    const { startWorkout, finishWorkout } = await import('@/data/training')
    const { startFreeSession } = await import('@/data/free-session')
    const programme = await startWorkout(data.store)
    await oneSet(programme)
    await finishWorkout(data.store, programme)
    const free = await startFreeSession(data.store)
    await oneSet(free)
    await finishWorkout(data.store, free)
    const [settings] = await data.store.all('user_settings')
    await data.store.put('user_settings', { id: settings.id, display_name: 'Andi' })
    try {
      await renderAt('/miqte')
      const mine = await screen.findByRole('link', { name: /: Ti, 2 stërvitje të mbyllura, me 1 të lirë\./ })
      expect(mine).toHaveTextContent('me 1 të lirë')
      expect(screen.getByRole('link', { name: /: Arbri, / })).not.toHaveTextContent('të lirë')
      act(() => language.set('en'))
      expect(screen.getByRole('link', { name: /: You, 2 workouts completed, including 1 free\./ })).toHaveTextContent('including 1 free')
    } finally {
      await data.store.remove('workout_sessions', programme)
      await data.store.remove('workout_sessions', free)
    }
  })

  it('të lirat te rreshti im s\'janë kurrë më shumë se ndryshimi nga "Kjo javë" (V262d)', async () => {
    const { startWorkout, finishWorkout } = await import('@/data/training')
    const { startFreeSession } = await import('@/data/free-session')
    const { friendsRemote } = await import('@/data/app-data')
    const made: string[] = []
    const train = async (start: typeof startFreeSession) => {
      const id = await start(data.store)
      await oneSet(id)
      await finishWorkout(data.store, id)
      made.push(id)
    }
    await train(startWorkout)
    await train(startFreeSession)
    const [settings] = await data.store.all('user_settings')
    await data.store.put('user_settings', { id: settings.id, display_name: 'Andi' })
    const offline = vi.spyOn(friendsRemote, 'cards')
    try {
      await renderAt('/miqte')
      await screen.findByRole('link', { name: /: Ti, 2 stërvitje të mbyllura, me 1 të lirë\./ })
      cleanup()
      // Pa rrjet: kopja e Miqve ka ende 2, ndërsa në telefon u mbyllën edhe dy të lira.
      offline.mockRejectedValue(new Error('pa rrjet'))
      await train(startFreeSession)
      await train(startFreeSession)
      await renderAt('/miqte')
      expect(await screen.findByRole('link', { name: /: Ti, 2 stërvitje të mbyllura, me 1 të lirë\./ })).toHaveTextContent('me 1 të lirë')
    } finally {
      offline.mockRestore()
      for (const id of made) await data.store.remove('workout_sessions', id)
    }
  })

  it('me një person të vetëm mbetet rreshti i zakonshëm, pa korsi (V238)', async () => {
    data.rows = [friend('a', 'Arbri', ['2026-12-09'], 3)]
    await renderAt('/miqte')
    expect(await screen.findByRole('link', { name: 'Vendi 1: Arbri, 1 stërvitje e mbyllur. Hap profilin' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Renditja e javës · stërvitje të mbyllura' })).toBeInTheDocument()
    expect(document.querySelector('[data-runner]')).toBeNull()
    expect(screen.queryByText(/^Fundi i korsisë/)).not.toBeInTheDocument()
  })

  it('së fundi dhe Bravo (V92, V93): ngjarjet e grupit; Bravo ndizet, ruhet dhe hiqet', async () => {
    const user = userEvent.setup()
    data.rows.push({ user_id: ME, name: 'Andi', payload: {}, updated_at: '2026-12-09T08:00:00Z' })
    await renderAt('/miqte')
    const recent = await screen.findByRole('region', { name: 'Së fundi' })
    const lines = within(recent).getAllByRole('listitem').map((item) => item.textContent)
    // "60 × 10" mban hapësirë që nuk thyhet; krahasimi e lexon si hapësirë.
    expect(lines[0]?.replace(/\u00A0/g, ' ')).toContain('Arbri bëri rekord: Bench Press 60 × 10')
    expect(lines[1]).toContain('Arbri mbylli Shpinë, biceps, bark')
    const bravo = within(recent).getAllByRole('button', { name: 'Bravo për Arbri: Shpinë, biceps, bark' })[0]
    expect(bravo).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('[data-sparks]')).toBeNull()
    await user.click(bravo)
    // Shkëndijat e rekordit nga butoni (V238).
    expect(document.querySelectorAll('[data-sparks]')).toHaveLength(1)
    await waitFor(() => expect(data.cheers).toEqual([{ from_user: ME, to_user: 'a', subject: 's|2026-12-09|Shpinë, biceps, bark' }]))
    expect(within(recent).getAllByRole('button', { name: 'Bravo për Arbri: Shpinë, biceps, bark' })[0]).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(recent).getAllByRole('button', { name: 'Bravo për Arbri: Shpinë, biceps, bark' })[0])
    await waitFor(() => expect(data.cheers).toEqual([]))
  })

  it('sfidat (V89–V91): e para zgjedhje bëhet sfida e javës dhe renditja ndjek atë; e dyta vlen nga e hëna', async () => {
    const user = userEvent.setup()
    data.rows = [
      { ...friend('a', 'Arbri', ['2026-12-09', '2026-12-08', '2026-12-07'], 3), payload: { ...friend('a', 'Arbri', ['2026-12-09'], 3).payload, week: { monday: '2026-12-07', foodDays: 1, proteinDays: 1, waterDays: 2, records: 0 } } },
      { ...friend('d', 'Dea', ['2026-12-07'], 0), payload: { ...friend('d', 'Dea', ['2026-12-07'], 0).payload, week: { monday: '2026-12-07', foodDays: 3, proteinDays: 3, waterDays: 1, records: 0 } } },
    ]
    const router = await renderAt('/miqte/sfida')
    // E zgjedhura është e errët mbi të çelët, jo griza e butonit dytësor (V225a).
    const chosen = within(await screen.findByRole('group', { name: 'Sa herë në javë' })).getByRole('button', { pressed: true })
    expect(chosen).toHaveClass('bg-foreground', 'text-background')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sfidat javore' })).toBeInTheDocument()
    const ready = await screen.findByRole('region', { name: 'Të gatshme' })
    expect(within(ready).getAllByRole('listitem').map((item) => item.querySelector('span span')?.textContent)).toEqual(['4 stërvitje këtë javë', 'Ushqimi 5 nga 7', 'Proteina 5 nga 7', 'Uji 7 nga 7', 'Një rekord secili'])
    expect(await within(within(ready).getAllByRole('listitem')[0]).findByText('Aktive')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Zgjidh: Proteina 5 nga 7' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/miqte'))
    expect(data.challenges).toEqual([{ monday: '2026-12-07', kind: 'protein', target: 5, title: null }])
    expect(await screen.findByRole('heading', { level: 2, name: 'Emri yt te miqtë' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Gara e javës · ditë proteine' })).toBeInTheDocument()
    expect(within(screen.getAllByRole('list')[0]).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual(['Vendi 1: Dea, 3 ditë proteine. Hap profilin', 'Vendi 2: Arbri, 1 ditë proteine. Hap profilin'])

    // Zgjedhja e dytë: një sfidë e krijuar vetë, që vlen nga e hëna.
    await router.navigate('/miqte/sfida')
    await user.type(await screen.findByLabelText('Emri i sfidës'), 'Uji i javës')
    await user.click(within(screen.getByRole('group', { name: 'Çfarë numërohet' })).getByRole('button', { name: 'Ditë uji' }))
    await user.click(within(screen.getByRole('group', { name: 'Sa herë në javë' })).getByRole('button', { name: '6' }))
    await user.click(screen.getByRole('button', { name: 'Krijo sfidë' }))
    expect(await screen.findByText('Nga e hëna: Uji i javës')).toBeInTheDocument()
    expect(data.challenges[1]).toEqual({ monday: '2026-12-14', kind: 'water', target: 6, title: 'Uji i javës' })
  })

  it('V180: kopja e telefonit del menjëherë; serveri që nuk përgjigjet thuhet me datën e kopjes, në të dyja gjuhët', async () => {
    data.rows = [friend('a', 'Arbri', ['2026-12-09'], 1)]
    await renderAt('/miqte')
    await screen.findByText('Arbri')
    cleanup()
    data.offline = true
    await renderAt('/miqte')
    expect(await screen.findByText('Serveri nuk përgjigjet. Kjo është java siç ishte më 9 dhjetor.')).toBeInTheDocument()
    expect(screen.getByText('Arbri')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(await screen.findByText('The server isn’t answering. This is the week as it was on 9 December.')).toBeInTheDocument()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => language.set('sq'))
    expect(await screen.findByText('Pa internet. Kjo është java siç ishte më 9 dhjetor.')).toBeInTheDocument()
    online.mockRestore()
  })

  it('V180: pa server sfida e gatshme nuk shënohet si aktive dhe zgjedhja thotë pse pret', async () => {
    data.offline = true
    await renderAt('/miqte/sfida')
    expect(await screen.findByText(/^Serveri nuk përgjigjet tani/)).toBeInTheDocument()
    expect(screen.queryByText('Aktive')).not.toBeInTheDocument()
    for (const button of screen.getAllByRole('button', { name: /^Zgjidh:/ })) expect(button).toBeDisabled()
  })

  it('V225i: rrjeti bie me Sfidat hapur: faqja e thotë menjëherë; te Miqtë butonat presin', async () => {
    data.rows.push({ user_id: ME, name: 'Andi', payload: {}, updated_at: '2026-12-09T08:00:00Z' })
    await renderAt('/miqte/sfida')
    const choose = await screen.findByRole('button', { name: 'Zgjidh: Proteina 5 nga 7' })
    await waitFor(() => expect(choose).toBeEnabled())
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(screen.getByRole('status')).toHaveTextContent('Java e miqve lexohet nga serveri. Lidhu dhe provo sërish.')
    for (const button of screen.getAllByRole('button', { name: /^Zgjidh:/ })) expect(button).toBeDisabled()
    cleanup()
    online.mockReturnValue(true)
    await renderAt('/miqte')
    const bravo = (await screen.findAllByRole('button', { name: /^Bravo për Arbri/ }))[0]
    online.mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(await screen.findByText('Pa internet. Kjo është java siç ishte më 9 dhjetor.')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^Bravo për Arbri/ })).not.toContain(bravo)
    online.mockRestore()
  })

  it('zgjedhja që dështon e thotë gabimin te rreshti i prekur, jo në fund të faqes', async () => {
    const user = userEvent.setup()
    const { friendsRemote } = await import('@/data/app-data')
    await renderAt('/miqte/sfida')
    const choose = await screen.findByRole('button', { name: 'Zgjidh: Proteina 5 nga 7' })
    await waitFor(() => expect(choose).toBeEnabled())
    const fail = vi.spyOn(friendsRemote, 'setChallenge').mockRejectedValue(new Error('unreachable'))
    await user.click(choose)
    expect(await within(choose.closest('li')!).findByRole('alert')).toHaveTextContent('Nuk u ruajt')
    act(() => language.set('en'))
    await user.click(screen.getByRole('button', { name: /^Choose: Protein/ }))
    await waitFor(() => expect(screen.getByRole('alert')).not.toHaveTextContent('Nuk u ruajt'))
    fail.mockRestore()
  })

  it('V180: kopja e një jave të kaluar mbetet ajo javë: kreu, renditja dhe sfida, pa ditë të mbetura', async () => {
    data.rows.push({ user_id: ME, name: 'Andi', payload: {}, updated_at: '2026-12-09T08:00:00Z' })
    data.challenges = [{ monday: '2026-12-07', kind: 'training', target: 2, title: null }]
    await renderAt('/miqte')
    await screen.findByText('edhe 4 ditë')
    cleanup()
    data.offline = true
    vi.setSystemTime(new Date('2026-12-15T09:00:00'))
    try {
      await renderAt('/miqte')
      expect(await screen.findByText('Serveri nuk përgjigjet. Kjo është java siç ishte më 9 dhjetor.')).toBeInTheDocument()
      expect(screen.getByText('Java · 7 dhjetor – 13 dhjetor')).toBeInTheDocument()
      expect(within(screen.getAllByRole('list')[0]).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
        'Vendi 1: Arbri, 3 stërvitje të mbyllura. Hap profilin',
        'Vendi 2: Dea, 1 stërvitje e mbyllur. Hap profilin',
        'Vendi 3: Ti, 0 stërvitje të mbyllura. Hap profilin',
      ])
      expect(screen.getByRole('heading', { level: 2, name: '2 stërvitje këtë javë' })).toBeInTheDocument()
      // Java ka mbaruar: as "dita e fundit", as "edhe 2 dhe e mbyll".
      expect(screen.queryByText(/dita e fundit|edhe \d/i)).not.toBeInTheDocument()
    } finally {
      vi.setSystemTime(new Date('2026-12-09T20:00:00'))
    }
  })

  it('V180: sesioni i mbaruar thotë që duhet hyrë përsëri dhe çon te hyrja, me kopje, pa kopje dhe te sfidat', async () => {
    data.offline = true
    data.failure = 'signed_out'
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Hyr përsëri' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Hyr përsëri' })).toHaveAttribute('href', '/cilesimet?ndrysho=hyr')
    expect(screen.queryByText(/nuk përgjigjet/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Provo sërish' })).not.toBeInTheDocument()
    cleanup()
    await renderAt('/miqte/sfida')
    expect(await screen.findByText('Serveri nuk të njeh tani. Hyr përsëri te Cilësimet › Sinkronizimi.')).toBeInTheDocument()
    cleanup()
    data.offline = false
    await renderAt('/miqte')
    await screen.findByText('Arbri')
    cleanup()
    data.offline = true
    await renderAt('/miqte')
    expect(await screen.findByText('Serveri nuk të njeh tani. Kjo është java siç ishte më 9 dhjetor.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Hyr përsëri' })).toHaveClass('h-touch')
    act(() => language.set('en'))
    expect(await screen.findByText('The server doesn’t know you right now. This is the week as it was on 9 December.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/cilesimet?ndrysho=hyr')
  })

  it('V180: te kopja "Provo sërish" rilexon; kur rrjeti kthehet ose një sinkronizim mbaron mirë, Miqtë rilexohen vetë', async () => {
    const user = userEvent.setup()
    await renderAt('/miqte')
    await screen.findByText('Arbri')
    const stale = async () => {
      cleanup()
      data.offline = true
      await renderAt('/miqte')
      await screen.findByText(/^Serveri nuk përgjigjet\. Kjo është java/)
      data.offline = false
    }
    const live = () => waitFor(() => expect(screen.queryByText(/Kjo është java|Po lexoj/)).not.toBeInTheDocument())

    await stale()
    const retry = screen.getByRole('button', { name: 'Provo sërish' })
    expect(retry).toHaveClass('h-touch')
    await user.click(retry)
    await live()

    await stale()
    act(() => void window.dispatchEvent(new Event('online')))
    await live()

    await stale()
    const last = { at: '2026-12-09T19:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 }
    act(() => followSync({ syncing: false, last: { status: 'unreachable', ...last } }))
    expect(screen.getByText(/Kjo është java/)).toBeInTheDocument()
    act(() => followSync({ syncing: false, last: { status: 'ok', ...last } }))
    await live()
  })

  it('V180: serveri që kthehet ndërsa leximi po dështon: provohet edhe një herë vetë', async () => {
    const { friendsRemote } = await import('@/data/app-data')
    let fail = () => {}
    const cards = vi.spyOn(friendsRemote, 'cards').mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = () => reject(new Error('unreachable')))))
    await renderAt('/miqte')
    await waitFor(() => expect(cards).toHaveBeenCalledOnce())
    act(() => followSync({ syncing: false, last: { status: 'ok', at: '2026-12-09T19:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 } }))
    fail()
    expect(await screen.findByText('Arbri')).toBeInTheDocument()
    cards.mockRestore()
  })

  it('i hequri nuk del më, edhe kur leximi pas heqjes nuk merr përgjigje', async () => {
    const user = userEvent.setup()
    const { friendsRemote } = await import('@/data/app-data')
    const remove = vi.spyOn(friendsRemote, 'removeFriend').mockImplementationOnce(async () => void (data.offline = true))
    await renderAt('/miqte/a')
    await user.click(await screen.findByRole('button', { name: 'Hiq nga grupi' }))
    await user.click(screen.getByRole('button', { name: 'Hiq Arbri' }))
    expect(await screen.findByText(/^Serveri nuk përgjigjet\. Kjo është java/)).toBeInTheDocument()
    expect(screen.getByText('Dea')).toBeInTheDocument()
    expect(screen.queryByText('Arbri')).not.toBeInTheDocument()
    remove.mockRestore()
  })

  it('V180: kur sfidat nuk lexohen, asnjë nuk shënohet "Aktive"', async () => {
    data.challengesFail = true
    await renderAt('/miqte/sfida')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zgjidh: Uji 7 nga 7' })).toBeEnabled())
    expect(screen.getByRole('button', { name: 'Zgjidh: 4 stërvitje këtë javë' })).toBeEnabled()
    expect(screen.queryByText('Aktive')).not.toBeInTheDocument()
  })

  it('V146: zgjedhjet e sfidës nisin me shkronjë të madhe dhe numrat 1–7 kanë 44 px, në të dyja gjuhët', async () => {
    const user = userEvent.setup()
    await renderAt('/miqte/sfida')
    let kinds = within(await screen.findByRole('group', { name: 'Çfarë numërohet' }))
    expect(kinds.getAllByRole('button').map((button) => button.textContent)).toEqual(['Stërvitje të mbyllura', 'Ditë ushqimi', 'Ditë proteine', 'Ditë uji', 'Rekorde'])
    for (const button of within(screen.getByRole('group', { name: 'Sa herë në javë' })).getAllByRole('button')) expect(button).toHaveClass('min-h-touch', 'min-w-touch')
    language.set('en')
    kinds = within(await screen.findByRole('group', { name: 'What counts' }))
    expect(kinds.getAllByRole('button').map((button) => button.textContent)).toEqual(['Workouts completed', 'Food days', 'Protein days', 'Water days', 'Records'])
    await user.click(kinds.getByRole('button', { name: 'Water days' }))
    expect(kinds.getByRole('button', { name: 'Water days' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('foto e mikut (V116): te renditja dhe te profili del fotoja, pa foto inicialet; foto e pavlefshme nuk hyn', async () => {
    const photo = `data:image/jpeg;base64,${'QUJD'.repeat(100)}`
    data.rows = [
      { ...friend('a', 'Arbri', ['2026-12-09'], 1), payload: { ...friend('a', 'Arbri', ['2026-12-09'], 1).payload, avatar: photo } },
      { ...friend('d', 'Dea', ['2026-12-07'], 0), payload: { ...friend('d', 'Dea', ['2026-12-07'], 0).payload, avatar: 'https://example.com/a.jpg' } },
    ]
    await renderAt('/miqte')
    const links = await within((await screen.findAllByRole('list'))[0]).findAllByRole('link')
    expect(links[0].querySelector('img')).toHaveAttribute('src', photo)
    expect(links[1].querySelector('img')).toBeNull()
    expect(links[1]).toHaveTextContent('D')
  })

  it('emri i Profilit (V116) vlen si emër i kartës: nuk kërkohet përsëri dhe karta del me foton', async () => {
    const photo = `data:image/jpeg;base64,${'QUJD'.repeat(100)}`
    const row = (await data.store.all('user_settings'))[0]
    await data.store.put('user_settings', { id: row.id, display_name: 'Andi', avatar: photo })
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: '4 stërvitje këtë javë' })).toBeInTheDocument()
    expect(data.rows.find((item) => item.user_id === ME)).toMatchObject({ name: 'Andi', payload: { avatar: photo } })
    await data.store.put('user_settings', { id: row.id, display_name: null, avatar: null })
  })

  it('programi dhe dita e shabllonit të mikut dalin në gjuhën e app-it; karta e vjetër mbetet me vargun e saj', async () => {
    const card = friend('99999999-9999-4999-8999-999999999999', 'Blerta', ['2026-12-07'], 1)
    data.rows = [
      {
        ...card,
        payload: {
          ...card.payload,
          program: 'Full body 3 ditë · Bazat · Java 2',
          programme: { name: 'Full body 3 ditë', template: 'full_body_3', blockName: 'Bazat', blockWeeks: 4, week: 2, run: 1 },
          sessions: [{ date: '2026-12-07', dayName: 'Dita B', template: 'full_body_3', minutes: 52, sets: 27 }],
        } as unknown as typeof card.payload,
      },
    ]
    language.set('en')
    await renderAt(`/miqte/${card.user_id}`)
    expect(await screen.findByText('Full body 3 days · Foundations · Week 2')).toBeInTheDocument()
    expect(screen.getByText('Day B')).toBeInTheDocument()
  })
})
