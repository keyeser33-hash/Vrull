import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Mbyllja që tregon punën (V232): muskujt e seancës (figura 2D, pa WebGL), "Ndaj rekordin" dhe faqja e kartës.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 9, 18, 0) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`summary-work-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const BENCH = '22222222-2222-4222-8222-222222222222'
let sessionId = ''

async function seed() {
  if (sessionId) return
  await import('@/data/app-data')
  await data.store.put('exercises', { id: BENCH, name: 'Bench Press', equipment: 'barbell', tracking: 'weight_reps', primary_muscles: ['pectoralis_major_sternocostal'], secondary_muscles: ['triceps_brachii'] })
  const log = async (date: string, weight: number) => {
    const id = crypto.randomUUID()
    const at = new Date(`${date}T17:00:00`).toISOString()
    await data.store.put('workout_sessions', { id, date, status: 'completed', started_at: at, ended_at: new Date(`${date}T18:00:00`).toISOString() })
    await data.store.put('set_logs', { id: crypto.randomUUID(), session_id: id, exercise_id: BENCH, position: 0, set_number: 1, weight_kg: weight, reps: 8, is_warmup: false, logged_at: at })
    return id
  }
  await log('2026-11-02', 60)
  sessionId = await log('2026-11-09', 70)
}

async function renderAt(path: string) {
  const { SessionSummaryPage } = await import('./session-summary')
  const { RecordSharePage } = await import('./record-share')
  const router = createMemoryRouter(
    [
      { path: '/seanca/:sessionId/mbyllja', element: <SessionSummaryPage /> },
      { path: '/progresi/rekordet/:exerciseId/karta', element: <RecordSharePage /> },
      { path: '/progresi/trupi', element: <h1>Trupi</h1> },
      { path: '/', element: <h1>Sot</h1> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(async () => {
  await seed()
  // Lëvizje e reduktuar: muskujt ndizen të gjithë menjëherë.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await act(() => language.set('sq'))
})

describe('mbyllja që tregon punën (V232)', () => {
  it('muskujt e seancës me emrat; prekja hap Trupin', async () => {
    await renderAt(`/seanca/${sessionId}/mbyllja`)
    const card = await screen.findByRole('region', { name: 'Muskujt e seancës' })
    expect(within(card).getByText('Gjoksi')).toBeInTheDocument()
    expect(card).toHaveAttribute('data-lit', '1')
    await userEvent.click(within(card).getByRole('link', { name: 'Muskujt e seancës: Gjoksi. Hap Trupin' }))
    expect(await screen.findByRole('heading', { name: 'Trupi' })).toBeInTheDocument()
  })

  it('"Ndaj rekordin" hap kartën e ushtrimit; anglisht', async () => {
    await act(() => language.set('en'))
    const router = await renderAt(`/seanca/${sessionId}/mbyllja`)
    expect(await screen.findByRole('region', { name: 'Muscles of this session' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('link', { name: 'Share the record' }))
    expect(router.state.location.pathname).toBe(`/progresi/rekordet/${BENCH}/karta`)
    expect(await screen.findByRole('img', { name: /^Card preview: Bench Press, Estimated 1RM 88\.7 kg/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share' })).toBeDisabled()
    // Pa emër profili nuk ka çelës.
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('nga një mbyllje e vjetër karta është e atij dite, jo e rekordit më të fundit', async () => {
    const later = crypto.randomUUID()
    const set = crypto.randomUUID()
    const at = new Date('2026-11-16T17:00:00').toISOString()
    await data.store.put('workout_sessions', { id: later, date: '2026-11-16', status: 'completed', started_at: at, ended_at: at })
    await data.store.put('set_logs', { id: set, session_id: later, exercise_id: BENCH, position: 0, set_number: 1, weight_kg: 90, reps: 8, is_warmup: false, logged_at: at })
    await renderAt(`/seanca/${sessionId}/mbyllja`)
    await userEvent.click(await screen.findByRole('link', { name: 'Ndaj rekordin' }))
    expect(await screen.findByRole('img', { name: /^Parapamja e kartës: Bench Press, 1RM e vlerësuar 88,7 kg/ })).toBeInTheDocument()
    await data.store.remove('set_logs', set)
    await data.store.remove('workout_sessions', later)
  })

  it('emri del vetëm kur e ndez, dhe mbahet mend', async () => {
    await data.store.put('user_settings', { id: '33333333-3333-4333-8333-333333333333', display_name: 'Arbri' })
    await renderAt(`/progresi/rekordet/${BENCH}/karta`)
    const toggle = await screen.findByRole('switch', { name: 'Shfaq emrin tim' })
    expect(screen.getByRole('img', { name: /^Parapamja e kartës: Bench Press/ })).toBeInTheDocument()
    await userEvent.click(toggle)
    expect(screen.getByRole('img', { name: /^Parapamja e kartës: Arbri, Bench Press/ })).toBeInTheDocument()
    expect(await data.store.readDevice('record_card_name')).toBe(true)
  })
})

describe('mbyllja e një stërvitjeje të shënuar për një javë tjetër (V267e, KG12)', () => {
  /** E shënuar pas faktit: fillimi dhe mbyllja në të njëjtën orë, në javën 26 tetor – 1 nëntor. */
  async function logged() {
    const id = crypto.randomUUID()
    const at = new Date('2026-10-28T12:00:00').toISOString()
    await data.store.put('workout_sessions', { id, date: '2026-10-28', run: 1, status: 'completed', started_at: at, ended_at: at })
    await data.store.put('set_logs', { id: crypto.randomUUID(), session_id: id, exercise_id: BENCH, position: 0, set_number: 1, weight_kg: 50, reps: 8, is_warmup: false, logged_at: at })
    return id
  }

  it('thotë atë javë, jo "këtë javë", dhe nuk quhet e para; në të dyja gjuhët', async () => {
    await renderAt(`/seanca/${await logged()}/mbyllja`)
    expect(await screen.findByRole('heading', { name: /^Gjoksi, 26 tetor/ })).toBeInTheDocument()
    expect(screen.getByText(/^Shënuar për javën 26 tetor/)).toBeInTheDocument()
    expect(screen.queryByText(/Stërvitja jote e/)).not.toBeInTheDocument()
    await act(() => language.set('en'))
    expect(screen.getByRole('heading', { name: /^Chest, 26 October/ })).toBeInTheDocument()
    expect(screen.getByText(/^Logged for the week of 26 October/)).toBeInTheDocument()
  })

  async function loggedOn(date: string) {
    const id = crypto.randomUUID()
    const at = new Date(`${date}T12:00:00`).toISOString()
    await data.store.put('workout_sessions', { id, date, run: 1, status: 'completed', started_at: at, ended_at: at })
    await data.store.put('set_logs', { id: crypto.randomUUID(), session_id: id, exercise_id: BENCH, position: 0, set_number: 1, weight_kg: 50, reps: 8, is_warmup: false, logged_at: at })
    return id
  }

  it('e shënuar për dje, brenda së njëjtës javë: numri rendor mbetet', async () => {
    data.clock = new Date(2026, 10, 11, 18, 0)
    const id = await loggedOn('2026-11-10')
    await renderAt(`/seanca/${id}/mbyllja`)
    expect(await screen.findByText(/^Stërvitja jote e/)).toBeInTheDocument()
    await data.store.remove('workout_sessions', id)
    data.clock = new Date(2026, 10, 9, 18, 0)
  })

  it('java e një viti tjetër thuhet me vit (V263c)', async () => {
    data.clock = new Date(2027, 0, 12, 18, 0)
    const id = await loggedOn('2026-12-23')
    await renderAt(`/seanca/${id}/mbyllja`)
    expect(await screen.findByText(/^Shënuar për javën 21–27 dhjetor 2026$/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Gjoksi, 21–27 dhjetor 2026' })).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(screen.getByText('Logged for the week of 21–27 December 2026')).toBeInTheDocument()
    await data.store.remove('workout_sessions', id)
    data.clock = new Date(2026, 10, 9, 18, 0)
  })
})
