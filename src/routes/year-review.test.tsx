import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'
import type { YearReview } from '@/progress/year-review'

// Viti yt në Vrull (V157): gjashtë faqet e story-t me numrat e vitit, kalimi me ← →, faqja e kartës me "Ruaj në galeri"
// dhe "Ndaj", "Shiko nga fillimi", i pari i vitit, viti pa stërvitje, lb dhe anglishtja.
const data = vi.hoisted(() => ({ review: null as YearReview | null | undefined, seen: [] as number[] }))
vi.mock('@/data/app-data', () => ({ store: {}, useLocalQuery: () => data.review }))
vi.mock('@/data/year-review', () => ({ yearReviewOf: async () => data.review }))
vi.mock('@/today/stories', () => ({ markYearSeen: async (_store: unknown, year: number) => void data.seen.push(year) }))

const REVIEW: YearReview = {
  year: 2026,
  first: '2026-01-01',
  until: '2026-12-20',
  current: true,
  sessions: 142,
  firstSession: '2026-01-12',
  minutes: 11_160,
  workSets: 2_410,
  volumeKg: 48_640,
  records: 37,
  topGain: { exerciseId: 'squat', name: 'Squat', fromKg: 84, toKg: 106.67 },
  bestStreak: 12,
  bestMonth: { month: '2026-10', sessions: 18 },
}

function renderYear(path = '/progresi/viti/2026') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Sot</h1> },
      { path: '/progresi/viti/:year', lazy: async () => ({ Component: (await import('./year-review')).YearReviewPage }) },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const next = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })
/** Numri i madh i faqes: shifrat e `RollingNumber` janë kolona, por teksti i tij është vlera e fundit. */
const big = () => screen.getByRole('dialog').querySelector('.type-display-hero, .type-display-xl')?.textContent

beforeEach(() => {
  data.review = REVIEW
  data.seen = []
})

afterEach(() => {
  cleanup()
  language.set('sq')
  weightUnit.set('kg')
})

describe('YearReviewPage', () => {
  it('gjashtë faqet: viti, stërvitjet, pesha, rekordet, vargu dhe karta', async () => {
    renderYear()
    expect(await screen.findByRole('dialog', { name: 'Viti yt në Vrull' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2026' })).toBeInTheDocument()
    expect(screen.getByText('1 janar – 20 dhjetor 2026')).toBeInTheDocument()
    expect(screen.getByText('1 / 6')).toBeInTheDocument()

    next()
    expect(big()).toBe('142')
    expect(screen.getByText('stërvitje të mbyllura')).toBeInTheDocument()
    expect(screen.getByText('186 orë në palestër')).toBeInTheDocument()
    expect(screen.getByText('E para: e hënë, 12 janar.')).toBeInTheDocument()

    next()
    expect(big()).toBe('48,6')
    expect(screen.getByText('ton')).toBeInTheDocument()
    expect(screen.getByText('Pesha × përsëritjet e 2 410 seteve të punës, pa ngrohjet.')).toBeInTheDocument()

    next()
    expect(big()).toBe('37')
    expect(screen.getByText('rekorde të e1RM-së')).toBeInTheDocument()
    expect(screen.getByText('Squat')).toBeInTheDocument()
    expect(screen.getByText(/^84\skg → 106,7\skg e1RM$/)).toBeInTheDocument()
    expect(screen.getByText(/^\+22,7\skg$/)).toBeInTheDocument()

    next()
    expect(big()).toBe('12')
    expect(screen.getByText('javë rresht me qëllimin e stërvitjes')).toBeInTheDocument()
    expect(screen.getByText('Tetori · 18 stërvitje')).toBeInTheDocument()

    next()
    expect(screen.getByText('6 / 6')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Parapamja e kartës: Viti im në Vrull, 2026, 142 stërvitje, 48,6 ton, 37 rekorde/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj në galeri' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ndaj' })).toBeInTheDocument()
    // Faqja e fundit ka zgjedhje: → nuk e mbyll; "Shiko nga fillimi" kthen te viti.
    next()
    expect(screen.getByText('6 / 6')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Shiko nga fillimi' }))
    expect(screen.getByRole('heading', { name: '2026' })).toBeInTheDocument()
  })

  it('hapja e shënon vitin të parë', async () => {
    renderYear()
    await screen.findByRole('dialog')
    await vi.waitFor(() => expect(data.seen).toEqual([2026]))
  })

  it('mbyllja pa histori kthen te Sot', async () => {
    const router = renderYear()
    fireEvent.click(await screen.findByRole('button', { name: 'Mbyll' }))
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('pa rekorde dhe pa varg: fjalitë që i shpjegojnë', async () => {
    data.review = { ...REVIEW, records: 0, topGain: null, bestStreak: 0 }
    renderYear()
    await screen.findByRole('dialog')
    for (let step = 0; step < 3; step++) next()
    expect(screen.getByText('Rekordi vjen kur një set kalon më të mirin e mëparshëm të ushtrimit.')).toBeInTheDocument()
    next()
    expect(screen.getByText('Qëllimi i javës arrihet kur bën të gjitha stërvitjet e saj.')).toBeInTheDocument()
  })

  it('pa kohë të matur nuk thotë "0 orë në palestër" (V250c)', async () => {
    data.review = { ...REVIEW, minutes: 0 }
    renderYear()
    await screen.findByRole('dialog')
    next()
    expect(screen.getByText(/^E para:/)).toBeInTheDocument()
    expect(screen.queryByText(/orë në palestër/)).not.toBeInTheDocument()
  })

  it('një vit pa stërvitje, ose një adresë që s’është vit', async () => {
    data.review = null
    renderYear('/progresi/viti/2031')
    expect(await screen.findByText('Ky vit nuk ka ende stërvitje të mbyllura.')).toBeInTheDocument()
    expect(data.seen).toEqual([])
  })

  it('në lb pesha mbetet në lb, dhe anglishtja', async () => {
    weightUnit.set('lb')
    language.set('en')
    renderYear()
    expect(await screen.findByRole('dialog', { name: 'Your year in Vrull' })).toBeInTheDocument()
    expect(screen.getByText('Here is what you built in the gym this year.')).toBeInTheDocument()
    next()
    expect(screen.getByText('workouts finished')).toBeInTheDocument()
    expect(screen.getByText('186 hours in the gym')).toBeInTheDocument()
    next()
    expect(big()).toBe('107,233')
    expect(screen.getByText('lb')).toBeInTheDocument()
    next()
    expect(screen.getByText(/^\+50\slb$/)).toBeInTheDocument()
    next()
    expect(screen.getByText('October · 18 workouts')).toBeInTheDocument()
  })
})
