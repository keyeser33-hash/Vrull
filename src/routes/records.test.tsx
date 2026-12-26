import { cleanup, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'
import type { RecordRow } from '@/progress/record-board'

// Rekordet personale (V153): radha, tri rekordet me ditën, lidhja te ushtrimi, gjendja bosh, lb dhe anglishtja.
const data = vi.hoisted(() => ({ rows: [] as RecordRow[], loading: false }))
vi.mock('@/data/app-data', () => ({ store: {}, useLocalQuery: () => (data.loading ? undefined : data.rows) }))
vi.mock('@/data/progress', () => ({ personalRecordBoard: async () => data.rows }))

const squat: RecordRow = {
  exerciseId: 'squat',
  name: 'Squat',
  e1rm: { weightKg: 90, reps: 10, at: '2026-12-05T18:00:00', e1rmKg: 120 },
  heaviest: { weightKg: 110, reps: 2, at: '2026-12-03T18:00:00' },
  bestSet: { weightKg: 90, reps: 10, at: '2026-12-05T18:00:00', volumeKg: 900 },
  latestAt: '2026-12-05T18:00:00',
}
const calf: RecordRow = {
  exerciseId: 'calf',
  name: 'Calf Raise',
  e1rm: null,
  heaviest: { weightKg: 40, reps: 20, at: '2026-12-02T18:00:00' },
  bestSet: { weightKg: 40, reps: 20, at: '2026-12-02T18:00:00', volumeKg: 800 },
  latestAt: '2026-12-02T18:00:00',
}

async function renderRecords() {
  const { RecordsPage } = await import('./records')
  const router = createMemoryRouter(
    [
      { path: '/progresi/rekordet', element: <RecordsPage /> },
      { path: '/ushtrimi/:id', element: <h1>Ushtrimi</h1> },
    ],
    { initialEntries: ['/progresi/rekordet'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(() => {
  cleanup()
  data.loading = false
  language.set('sq')
  weightUnit.set('kg')
})

describe('RecordsPage', () => {
  it('çdo ushtrim me e1RM-në, peshën më të rëndë dhe setin më të madh, me ditën', async () => {
    data.rows = [squat, calf]
    await renderRecords()
    expect(screen.getByRole('heading', { name: 'Rekordet personale' })).toBeInTheDocument()
    expect(screen.getByText('2 ushtrime')).toBeInTheDocument()
    const [first, second] = screen.getAllByRole('link')
    expect(first).toHaveAttribute('href', '/progresi/ushtrimi/squat')
    expect(within(first).getByText('120')).toBeInTheDocument()
    expect(first).toHaveTextContent(/e1RM më e lartë · 5 dhjetor/)
    expect(first).toHaveTextContent(/Më e rënda: 110 kg × 2 · 3 dhjetor/)
    expect(first).toHaveTextContent(/Seti më i madh: 90 kg × 10 = 900 kg · 5 dhjetor/)
    expect(second).toHaveTextContent('Pa e1RM (mbi 15 përsëritje)')
  })

  it('sa lexohet rri skeleti i portës, që "mbrapa" të presë faqen e mbushur (V225d)', async () => {
    data.loading = true
    await renderRecords()
    expect(document.querySelector('[data-gate-waiting]')).not.toBeNull()
  })

  it('pa sete me peshë: teksti i gjendjes bosh', async () => {
    data.rows = []
    await renderRecords()
    expect(screen.getByRole('heading', { level: 2, name: 'Ende pa rekorde' })).toBeInTheDocument()
    expect(screen.getByText(/Rekordet dalin këtu pas seteve të para me peshë/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Squat/ })).not.toBeInTheDocument()
  })

  it('lb dhe anglisht', async () => {
    language.set('en')
    weightUnit.set('lb')
    data.rows = [squat]
    await renderRecords()
    expect(screen.getByRole('heading', { name: 'Personal records' })).toBeInTheDocument()
    expect(screen.getByText('1 exercise')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveTextContent(/Heaviest: 242\.5 lb × 2 · 3 December/)
  })
})
