import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { SAMPLE_PROFILE } from './programme-test-setup'

// Forca te Progresi (V218b–e) dhe ushtrimi i hapur prej saj (V219): Shortcut to Size nga 6 shtatori 2026, një javë
// Bench Press dhe Squat (i shtuar te ditari si ushtrim i programit), me një stërvitje më të lehtë në fund.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 8, 6, 17, 30) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`strength-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  return {
    store,
    photos: { timeline: async () => [] },
    exerciseExplainRemote: { explain: async () => ({ kind: 'offline' }) },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const id = async (name: string) => (await data.store.all('exercises')).find((row) => row.name === name)!.id

let plan: { program_id: string; block_id: string; day_id: string }

/** Një seancë e mbyllur me nga një set [ushtrimi, kg, përsëritjet] në ditën `date`. */
async function session(date: string, sets: [string, number, number][]) {
  const at = new Date(`${date}T17:30:00`)
  const row = await data.store.put('workout_sessions', { ...plan, date, status: 'completed', run: 1, week: 1, started_at: at.toISOString(), ended_at: at.toISOString() })
  for (const [index, [name, kg, reps]] of sets.entries()) {
    await data.store.put('set_logs', { session_id: row.id, exercise_id: await id(name), set_number: index + 1, weight_kg: kg, reps, rir: 0, is_warmup: false, logged_at: new Date(at.getTime() + index * 60_000).toISOString() })
  }
}

async function renderAt(path: string) {
  const [{ ExercisePage }, { ProgressPage }] = await Promise.all([import('./exercise'), import('./progress')])
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <ProgressPage /> },
      { path: '/progresi/ushtrimi/:exerciseId', element: <ExercisePage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const strength = () => screen.findByRole('region', { name: /^(Forca|Strength) · e1RM/ })

describe('Forca (V218) dhe ushtrimi nga Progresi (V219)', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock)
    const { rangeProgram } = await import('@/test/range-program')
    plan = await rangeProgram(data.store, await Promise.all(['Bench Press', 'Squat'].map(id)))
    // Javë pas jave: Bench +10%, Squat pa ndryshim; pulpat me më shumë sete dhe shrug-u si ushtrimi i fundit.
    for (const [date, bench] of [['2026-11-26', 60], ['2026-12-03', 61], ['2026-12-10', 62], ['2026-12-17', 64], ['2026-12-24', 66]] as const) {
      await session(date, [['Bench Press', bench, 10], ['Squat', 100, 5], ['Seated Calf Raise', 40, 15], ['Barbell Shrug', 80, 12]])
    }
    data.clock = new Date(2026, 11, 25, 12, 0)
  })
  afterEach(() => act(() => language.set('sq')))

  it('numri i madh është mesatarja e ushtrimeve kryesore; lista tregon ato dhe "Vendos një synim"', async () => {
    await renderAt('/progresi')
    const region = await strength()
    expect(region).toHaveTextContent('+5%forca në 28 ditë1 nga 2 ushtrimet kryesore u rrit')
    const links = within(region).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/progresi/ushtrimi/${await id('Squat')}`,
      `/progresi/ushtrimi/${await id('Bench Press')}`,
      `/progresi/ushtrimi/${await id('Squat')}?ndrysho=synimi`,
      '/progresi/rekordet',
    ])
    expect(links[0]).toHaveTextContent(/Pa rritje që më/)
    expect(links[1]).toHaveTextContent(/\+8\s?kg nga 26 nëntor/)
    expect(region).not.toHaveTextContent('Barbell Shrug')
    act(() => language.set('en'))
    expect(region).toHaveTextContent('+5%strength over 28 days1 of 2 main lifts went up')
    expect(region).toHaveTextContent('Set a target')
  })

  it('një stërvitje më e lehtë nuk e ul numrin', async () => {
    await session('2026-12-25', [['Bench Press', 40, 5], ['Squat', 60, 5]])
    const { setReadinessChoice } = await import('@/data/daily-state')
    await setReadinessChoice(data.store, '2026-12-25', 'lighter', { workout: `${plan.block_id}|1|${plan.day_id}` })
    await renderAt('/progresi')
    expect(await strength()).toHaveTextContent('+5%')
    // Pa vendimin, ajo ditë numërohet dhe numri bie.
    await setReadinessChoice(data.store, '2026-12-25', null)
    await waitFor(async () => expect(await strength()).toHaveTextContent(/−\d+%/))
    for (const row of await data.store.where('workout_sessions', 'date', '2026-12-25')) await data.store.remove('workout_sessions', row.id)
  })

  it('me synim: ushtrimi del i pari me ndryshimin dhe synimin, dhe "Vendos një synim" nuk del më', async () => {
    const { saveExerciseGoal } = await import('@/data/exercise-goals')
    await saveExerciseGoal(data.store, { exerciseId: await id('Bench Press'), kg: 90, reps: 5, by: '2027-03-01' })
    await renderAt('/progresi')
    const region = await strength()
    const [first] = within(region).getAllByRole('link')
    await waitFor(() => expect(first).toHaveTextContent(/Bench Press.*\+\d.*kg · synimi 90\s?kg × 5/))
    expect(region).not.toHaveTextContent('Vendos një synim')
    cleanup()
    const { removeExerciseGoal } = await import('@/data/exercise-goals')
    await removeExerciseGoal(data.store, await id('Bench Press'))
  })

  it('"Vendos një synim" hap fletën e ushtrimit të parë; faqja nis me rekordet dhe historinë', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi')
    await user.click(await within(await strength()).findByRole('link', { name: /Vendos një synim/ }))
    expect(await screen.findByRole('dialog', { name: 'Synimi' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/progresi/ushtrimi/${await id('Squat')}`)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mbyll' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/progresi'))
    cleanup()
    await renderAt(`/progresi/ushtrimi/${await id('Bench Press')}`)
    const records = await screen.findByRole('region', { name: 'Rekordet e tua' })
    const after = (node: Element) => Boolean(records.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(after(screen.getByRole('heading', { level: 1 }))).toBe(false)
    expect(after(screen.getByRole('region', { name: 'Historia e seteve' }))).toBe(true)
    expect(after(screen.getByRole('region', { name: 'Muskujt' }))).toBe(true)
    expect(after(await screen.findByRole('img', { name: 'Bench Press, fillimi i lëvizjes' }))).toBe(true)
    expect(screen.getAllByRole('button', { name: 'Mbrapa' })).toHaveLength(1)
  })

  it('me një ushtrim kryesor me ndryshim numri i madh është 1RM-ja e tij', async () => {
    for (const row of await data.store.all('set_logs')) if (row.exercise_id === (await id('Squat'))) await data.store.remove('set_logs', row.id)
    await renderAt('/progresi')
    const region = await strength()
    expect(region).not.toHaveTextContent('forca në 28 ditë')
    expect(within(region).getAllByRole('link')[0]).toHaveTextContent('Bench Press')
  })
})
