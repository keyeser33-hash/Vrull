import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Historiku me vite (V263 a–c): emrat, kërkimi dhe muajt, me stërvitje të lira të dy viteve.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`history-years-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 10, 8, 19, 0) })
  data.store = store
  return { store, photos: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function workout(id: string, date: string, exerciseId: string, weight: number, notes: string | null = null) {
  await data.store.put('workout_sessions', {
    id, program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed', date,
    started_at: `${date}T17:00:00.000Z`, ended_at: `${date}T18:00:00.000Z`, notes,
  })
  await data.store.put('set_logs', { id: `${id}-1`, session_id: id, slot_id: null, exercise_id: exerciseId, position: 0, set_number: 1, weight_kg: weight, reps: 8, is_warmup: false, logged_at: `${date}T17:05:00.000Z` })
}

let seeded = false
async function seed() {
  if (seeded) return
  seeded = true
  await import('@/data/app-data')
  const exercise = (id: string, name: string, muscle: string) =>
    data.store.put('exercises', { id, library_id: null, name, equipment: 'barbell', tracking: 'weight_reps', primary_muscles: [muscle], secondary_muscles: [] })
  await exercise('bench', 'Bench Press', 'pectoralis_major_sternocostal')
  await exercise('squat', 'Back Squat', 'rectus_femoris')
  await workout('old', '2025-03-04', 'bench', 70, 'Ditë e rëndë')
  await workout('mid', '2026-09-10', 'squat', 100)
  await workout('new', '2026-11-05', 'bench', 80)
}

/** Seanca me disa sete te një ushtrim, dhe një javë programi e vitit të kaluar; vetëm për provat e fundit. */
async function seedMore() {
  await seed()
  await data.store.put('exercises', { id: 'ext', library_id: null, name: 'Leg Extension', equipment: 'machine', tracking: 'weight_reps', primary_muscles: ['rectus_femoris'], secondary_muscles: [] })
  await data.store.put('exercises', { id: 'curl', library_id: null, name: 'Leg Curl', equipment: 'machine', tracking: 'weight_reps', primary_muscles: ['biceps_femoris'], secondary_muscles: [] })
  await workout('sets', '2026-10-01', 'ext', 25)
  const set = (id: string, exerciseId: string, number: number, weight: number, reps: number, rir: number | null = null) =>
    data.store.put('set_logs', { id, session_id: 'sets', slot_id: null, exercise_id: exerciseId, position: 0, set_number: number, weight_kg: weight, reps, rir, is_warmup: false, logged_at: '2026-10-01T17:10:00.000Z' })
  await set('sets-1', 'ext', 1, 25, 12)
  await set('sets-2', 'ext', 2, 40, 20)
  await set('sets-3', 'curl', 1, 50, 15, 3)
  await set('sets-4', 'curl', 2, 50, 16, 0)
  await data.store.put('program_blocks', { id: 'block', program_id: 'program', position: 0, name: 'Faza 1', weeks: 3 })
  await data.store.put('workout_sessions', {
    id: 'year', program_id: 'program', run: 1, block_id: 'block', week: 1, day_id: null, status: 'completed', date: '2025-06-10',
    started_at: '2025-06-10T17:00:00.000Z', ended_at: '2025-06-10T18:00:00.000Z', notes: null,
  })
}

async function renderAt(path: string) {
  const { HistoryPage, PastSessionPage } = await import('./history')
  const router = createMemoryRouter(
    [
      { path: '/progresi/historiku', element: <HistoryPage /> },
      { path: '/progresi/historiku/:sessionId', element: <PastSessionPage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 8, 19, 0))
  await seed()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  language.set('sq')
})

const rows = () => screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/progresi/historiku/'))

describe('kërkimi (V263b)', () => {
  it('gjen sipas ushtrimit me setin më të mirë, sipas muskulit dhe emrit, dhe mbetet te adresa pas "mbrapa"', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi/historiku')
    const field = await screen.findByRole('searchbox', { name: 'Kërko te historiku' })
    await user.type(field, 'bench')
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(screen.getByRole('status')).toHaveTextContent('2 seanca')
    expect(rows()[0]).toHaveTextContent('Bench Press · 80 × 8')
    expect(rows()[1]).toHaveTextContent('Ditë e rëndë')
    expect(rows()[1]).toHaveTextContent('2025')
    expect(screen.queryByRole('region', { name: 'Nëntor 2026' })).toBeNull()
    expect(router.state.location.search).toBe('?kerko=bench')

    await user.click(rows()[1])
    expect(await screen.findByRole('heading', { level: 1, name: 'Ditë e rëndë' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(await screen.findByRole('searchbox', { name: 'Kërko te historiku' })).toHaveValue('bench')
    await waitFor(() => expect(rows()).toHaveLength(2))

    const again = screen.getByRole('searchbox', { name: 'Kërko te historiku' })
    await user.clear(again)
    await user.type(again, 'kuadricepsi')
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(rows()[0]).not.toHaveTextContent('Back Squat ·')
    await user.clear(again)
    await user.type(again, 'kembe')
    await waitFor(() => expect(rows()).toHaveLength(1))
    await user.clear(again)
    await user.type(again, 'rende gjoks')
    await waitFor(() => expect(rows()).toHaveLength(1))
  })

  it('pa përfundime e thotë dhe ofron ta pastrojë; anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    const router = await renderAt('/progresi/historiku?kerko=zzz')
    expect(await screen.findByRole('status')).toHaveTextContent('No sessions match “zzz”.')
    await user.click(screen.getAllByRole('button', { name: 'Clear search' }).at(-1)!)
    expect(await screen.findByRole('region', { name: 'November 2026' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })
})

describe('muajt (V263c)', () => {
  it('fleta me vitet dhe muajt çon kalendarin dhe listën, dhe javët e një viti tjetër e thonë vitin', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi/historiku')
    await user.click(await screen.findByRole('button', { name: 'Nëntor 2026' }))
    const sheet = await screen.findByRole('dialog', { name: 'Zgjidh muajin' })
    expect(router.state.location.search).toBe('?muajt=1')
    expect(within(sheet).getByRole('region', { name: '2025' })).toHaveTextContent('1 seancë')
    expect(within(sheet).getByRole('button', { name: 'Tetor 2026, pa seanca' })).toBeEnabled()
    expect(within(sheet).queryByRole('button', { name: /^Dhjetor 2026/ })).toBeNull()
    expect(within(sheet).queryByRole('button', { name: /^Shkurt 2025/ })).toBeNull()

    await user.click(within(sheet).getByRole('button', { name: 'Mars 2025, 1 seancë' }))
    expect(await screen.findByRole('region', { name: 'Mars 2025' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('?muaji=2025-03&nga=2025-03')
    expect(rows()).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: /3 mars 2025/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Shfaq stërvitjet më të reja' }))
    expect(await screen.findByRole('region', { name: 'Nëntor 2026' })).toBeInTheDocument()
    expect(rows()).toHaveLength(3)
  })
})

describe('muajt: adresa (V263c)', () => {
  // Mbrapa + `replace` humbet te shfletuesi (View Transitions): fleta zëvendëson hyrjen e vet.
  it('zgjedhja nuk kthehet mbrapa, dhe "mbrapa" pas saj jep pamjen e mëparshme pa fletë', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi/historiku')
    await user.click(await screen.findByRole('button', { name: 'Nëntor 2026' }))
    const actions: string[] = []
    const stop = router.subscribe((state) => actions.push(state.historyAction))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Mars 2025, 1 seancë' }))
    await screen.findByRole('region', { name: 'Mars 2025' })
    stop()
    expect(actions).not.toContain('POP')
    await act(() => router.navigate(-1))
    expect(await screen.findByRole('region', { name: 'Nëntor 2026' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('')
  })

  it('pas zgjedhjes shigjetat lëvizin edhe listën', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi/historiku?muaji=2025-03&nga=2025-03')
    await user.click(await screen.findByRole('button', { name: /^Muaji tjetër|Prill 2025$/ }))
    await screen.findByRole('region', { name: 'Prill 2025' })
    expect(router.state.location.search).toBe('?muaji=2025-04&nga=2025-04')
  })
})

describe('emri (V263a)', () => {
  it('"Emërtoje" e emërton, e ndryshon dhe e heq; anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderAt('/progresi/historiku/mid')
    await user.click(await screen.findByRole('button', { name: 'Name it' }))
    const sheet = await screen.findByRole('dialog', { name: 'Workout name' })
    const field = within(sheet).getByRole('textbox', { name: 'Workout name' })
    expect(field).toHaveAttribute('placeholder', 'Legs')
    await user.type(field, 'Leg day{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: 'Leg day' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(screen.getByRole('button', { name: 'Rename' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove name' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Legs' })).toBeInTheDocument()
  })
})

describe('seti më i mirë dhe viti (V263 b, c)', () => {
  it('nga disa sete del më i forti, edhe mbi 15 përsëritje', async () => {
    await seedMore()
    await renderAt('/progresi/historiku?kerko=leg')
    const found = () => rows().find((row) => row.textContent?.includes('Leg Curl'))
    await waitFor(() => expect(found()).toBeDefined())
    expect(found()).toHaveTextContent('Leg Extension · 40 × 20')
    expect(found()).toHaveTextContent('Leg Curl · 50 × 16')
  })

  it('java e programit e një viti tjetër e thotë vitin', async () => {
    await seedMore()
    await renderAt('/progresi/historiku')
    expect(await screen.findByRole('heading', { level: 2, name: 'Faza 1 · Java 1 · 2025' })).toBeInTheDocument()
  })

  it('një titull i gjatë i importuar ruhet pas ndryshimit', async () => {
    await seed()
    const title = 'Push day with a very long imported title from the other application ok'
    await workout('long', '2026-08-01', 'bench', 60, title)
    const user = userEvent.setup()
    await renderAt('/progresi/historiku/long')
    await user.click(await screen.findByRole('button', { name: 'Ndrysho emrin' }))
    const field = within(await screen.findByRole('dialog')).getByRole('textbox')
    expect(field).toHaveAttribute('maxlength', '80')
    await user.type(field, '{Backspace}{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: title.slice(0, -1) })).toBeInTheDocument()
  })
})
