import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { CardPayload, FriendInvite, FriendsRemote } from '@/data/friends'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Miqtë, vala 4a (V84–V88) me store të vërtetë dhe server në kujtesë: e mërkurë 9 dhjetor 2026, java 7–13 dhjetor.
const ME = '11111111-1111-4111-8111-111111111111'
const data = vi.hoisted(() => ({
  store: null as unknown as LocalStore,
  admin: true,
  offline: false,
  rows: [] as { user_id: string; name: string; payload: unknown; updated_at: string }[],
  invites: [] as { id: string; code: string; expiresAt: string; usedAt: string | null }[],
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`friends-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  const friendsRemote: FriendsRemote = {
    cards: async () => {
      if (data.offline) throw new Error('pa rrjet')
      return data.rows
    },
    saveCard: async (card: { userId: string; name: string; payload: CardPayload }) => {
      data.rows = [...data.rows.filter((row) => row.user_id !== card.userId), { user_id: card.userId, name: card.name, payload: card.payload, updated_at: '2026-12-09T10:00:00Z' }]
    },
    invites: async (): Promise<FriendInvite[]> => data.invites,
    createInvite: async (code: string, expiresAt: string) => void data.invites.unshift({ id: `i${data.invites.length + 1}`, code, expiresAt, usedAt: null }),
    removeInvite: async (id: string) => void (data.invites = data.invites.filter((invite) => invite.id !== id)),
    redeem: async () => ({ ok: true }),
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
  const router = createMemoryRouter(
    [
      { path: '/miqte', element: <FriendsPage /> },
      { path: '/miqte/fto', element: <FriendInvitePage /> },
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
  beforeEach(() => {
    data.admin = true
    data.offline = false
    data.rows = [friend('a', 'Arbri', ['2026-12-09', '2026-12-08', '2026-12-07'], 3), friend('d', 'Dea', ['2026-12-07'], 0)]
    data.invites = []
    localStorage.clear()
  })
  afterEach(() => language.set('sq'))

  it('pa emër: kërkon emrin; pas tij dal te renditja me sfidën e javës', async () => {
    const user = userEvent.setup()
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Emri yt te miqtë' })).toBeInTheDocument()
    expect(screen.getByText('Java · 7 dhjetor – 13 dhjetor')).toBeInTheDocument()
    const ranking = screen.getByRole('list')
    expect(within(ranking).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual(['Vendi 1: Arbri, 3 stërvitje këtë javë. Hap profilin', 'Vendi 2: Dea, 1 stërvitje këtë javë. Hap profilin'])
    await user.type(screen.getByLabelText('Emri'), 'Andi')
    await user.click(screen.getByRole('button', { name: 'Ruaj emrin' }))
    expect(await screen.findByRole('heading', { level: 2, name: '4 stërvitje këtë javë' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Ti: 0 nga 4 stërvitje' })).toBeInTheDocument()
    expect(screen.getByText('Edhe 4 dhe e mbyll. Arbri është 3 përpara.')).toBeInTheDocument()
    expect(screen.getByText('edhe 4 ditë')).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getAllByRole('link').at(-1)).toHaveAccessibleName('Vendi 3: Ti, 0 stërvitje këtë javë. Hap profilin')
    expect(data.rows.find((row) => row.user_id === ME)).toMatchObject({ name: 'Andi', payload: { program: 'Shortcut to Size · Java 0', sessions: [] } })
    expect(screen.getByRole('link', { name: 'Fto një mik' })).toHaveAttribute('href', '/miqte/fto')
    expect(screen.getByText('Miqtë shohin stërvitjet, rekordet dhe vargun. Pesha, matjet, fotot, videot dhe ushqimi mbeten të tuat.')).toBeInTheDocument()
  })

  it('miku (jo pronari) nuk e sheh "Fto një mik"; pa internet dhe pa kopje del mesazhi me "Provo sërish"', async () => {
    data.admin = false
    data.offline = true
    const user = userEvent.setup()
    await renderAt('/miqte')
    expect(await screen.findByRole('heading', { level: 2, name: 'Miqtë duan internet' })).toBeInTheDocument()
    data.offline = false
    await user.click(screen.getByRole('button', { name: 'Provo sërish' }))
    expect(await screen.findByRole('list')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Fto një mik' })).not.toBeInTheDocument()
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

  it('ftesat i sheh vetëm pronari', async () => {
    data.admin = false
    await renderAt('/miqte/fto')
    expect(await screen.findByText('Ftesat i krijon vetëm pronari i app-it.')).toBeInTheDocument()
  })
})
