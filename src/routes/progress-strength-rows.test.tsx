import { act, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { weightUnit } from '@/lib/weight-unit'

// Rreshtat e Forcës dhe faqja e ushtrimit pas rishikimit të Valës 25: ndryshimi është diferenca e numrave që shihen
// (V221e), ngjyra ka pragun e numëruesit (+1%), të ngecurit nuk priten (V218d), pa katër javë thuhet kur del ndryshimi,
// dhe historia e një ushtrimi me kohë shkruan sekondat.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 11, 25, 12, 0) }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return {
    store,
    photos: { timeline: async () => [] },
    exerciseExplainRemote: { explain: async () => ({ kind: 'offline' }) },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const id = async (name: string) => (await data.store.all('exercises')).find((row) => row.name === name)!.id

/** Program me këto ushtrime dhe seancat [data, java, [ushtrimi, kg, përsëritjet, sekondat?][]]. */
async function seed(exercises: string[], sessions: [string, number, [string, number | null, number | null, number?][]][]) {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const { rangeProgram } = await import('@/test/range-program')
  const { SAMPLE_PROFILE } = await import('./programme-test-setup')
  data.store = createLocalStore(createDatabase(`strength-rows-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock)
  const plan = await rangeProgram(data.store, await Promise.all(exercises.map(id)))
  for (const [date, week, sets] of sessions) {
    const at = new Date(`${date}T17:30:00`)
    const row = await data.store.put('workout_sessions', { ...plan, date, status: 'completed', run: 1, week, started_at: at.toISOString(), ended_at: at.toISOString() })
    for (const [index, [name, kg, reps, seconds]] of sets.entries()) {
      await data.store.put('set_logs', { session_id: row.id, exercise_id: await id(name), set_number: index + 1, weight_kg: kg, reps, seconds: seconds ?? null, rir: 0, is_warmup: false, logged_at: new Date(at.getTime() + index * 60_000).toISOString() })
    }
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
  return render(<RouterProvider router={router} />)
}

const strength = () => screen.findByRole('region', { name: /^(Forca|Strength) · e1RM/ })
const WEEKS = ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24']
const weekly = (sets: (index: number) => [string, number | null, number | null][]) => WEEKS.map((date, index): [string, number, [string, number | null, number | null][]] => [date, index + 1, sets(index)])

describe('rreshtat e Forcës', () => {
  beforeAll(async () => void (await import('@/data/app-data')))
  afterEach(() =>
    act(() => {
      language.set('sq')
      weightUnit.set('kg')
    }),
  )

  it('me lb dhe me synim ndryshimi është diferenca e numrave që shihen', async () => {
    await seed(['Bench Press', 'Squat'], weekly((index) => [['Bench Press', index === 4 ? 73.1 : 66, 10], ['Squat', 100 + index * 2, 5]]))
    const { saveExerciseGoal } = await import('@/data/exercise-goals')
    await saveExerciseGoal(data.store, { exerciseId: await id('Bench Press'), kg: 90, reps: 5, by: '2027-03-01' })
    weightUnit.set('lb')
    await renderAt('/progresi')
    const region = await strength()
    expect(within(region).getByRole('link', { name: /^Bench Press/ })).toHaveTextContent(/\+21\slb · /)
  })

  it('pa ndryshim prej 1% rreshti nuk ngjyroset dhe nuk numërohet', async () => {
    await seed(['Bench Press', 'Squat'], weekly((index) => [['Bench Press', index === 4 ? 54 : 53.85, 10], ['Squat', 100 + index * 2, 5]]))
    await renderAt('/progresi')
    const region = await strength()
    expect(region).toHaveTextContent('1 nga 2 ushtrimet kryesore u rrit')
    const bench = within(region).getByRole('link', { name: /^Bench Press/ })
    expect(bench).toHaveTextContent(/\+0,2\skg nga/)
    expect(bench.querySelector('.text-data')).toBeNull()
    expect(within(region).getByRole('link', { name: /^Squat/ }).querySelector('.text-data')).not.toBeNull()
  })

  it('me gjashtë kryesore, asnjë ushtrim i ngecur nuk mbetet jashtë', async () => {
    const main = ['Squat', 'Romanian Deadlift', 'Bench Press', 'Dumbbell Shoulder Press', 'Dumbbell Bent-Over Row', 'Wide-Grip Pulldown']
    const stalled = ['Barbell Curl', 'Barbell Shrug', 'Leg Extension']
    await seed([...main, ...stalled], weekly((index) => [...main.map((name): [string, number, number] => [name, 60 + index, 8]), ...stalled.map((name): [string, number, number] => [name, 30, 10])]))
    await renderAt('/progresi')
    const region = await strength()
    for (const name of [...main, ...stalled]) expect(within(region).getByRole('link', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
  })

  it('pa dy herë të krahasueshme del 1RM-ja, dhe me më pak se katër javë thuhet kur del ndryshimi', async () => {
    await seed(['Squat'], [['2026-12-17', 1, [['Squat', 100, 5]]], ['2026-12-24', 2, [['Squat', 100, 5]]]])
    await renderAt('/progresi')
    const region = await strength()
    expect(region).toHaveTextContent('Ndryshimi del pas katër javësh.')
    act(() => language.set('en'))
    expect(region).toHaveTextContent('The change shows after four weeks.')
  })

  it('faqja e ushtrimit: shtesa është diferenca e dy vlerave te grafiku', async () => {
    await seed(['Cable Crossover'], [['2026-12-17', 1, [['Cable Crossover', 23.5, 10]]], ['2026-12-24', 2, [['Cable Crossover', 23.75, 10]]]])
    await renderAt(`/progresi/ushtrimi/${await id('Cable Crossover')}`)
    const records = await screen.findByRole('region', { name: 'Rekordet e tua' })
    expect(records).toHaveTextContent(/\+0,4\skg nga/)
  })

  it('historia e një ushtrimi me kohë shkruan sekondat', async () => {
    await seed(['Plank'], [['2026-12-24', 1, [['Plank', null, null, 45], ['Plank', null, null, 45], ['Plank', null, null, 40]]]])
    await renderAt(`/progresi/ushtrimi/${await id('Plank')}`)
    const history = await screen.findByRole('region', { name: 'Historia e seteve' })
    expect(history).toHaveTextContent(/45, 45, 40\ss/)
    expect(history).not.toHaveTextContent('×')
  })
})
