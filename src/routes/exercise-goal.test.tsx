import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { weightUnit } from '@/lib/weight-unit'
import { SAMPLE_PROFILE } from './programme-test-setup'

// Synimi për një ushtrim (V186) te faqja e tij, te Progresi › Forca, te mbyllja e seancës dhe te java; ngecja (V188).
// Shortcut to Size, Bench Press një herë në javë nga e diela 6 shtator 2026.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, clock: new Date(2026, 8, 6, 17, 30) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`goal-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  data.db = db
  return {
    store,
    photos: { timeline: async () => [] },
    exerciseExplainRemote: { explain: async () => ({ kind: 'offline' }) },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

/** Stërvitja 1 e javës së radhës me një set Bench Press; tri të tjerat kapërcehen, pastaj kalon një javë. */
async function benchWeek(weightKg: number, reps: number, rir: number | null = null) {
  const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  const sessionId = await startWorkout(data.store)
  const [slot] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg, reps, rir })
  await finishWorkout(data.store, sessionId)
  for (let day = 0; day < 3; day++) await skipWorkout(data.store)
  const on = data.clock
  data.clock = new Date(on.getTime() + 7 * 86_400_000)
  return { sessionId, exerciseId: slot.exerciseId }
}

const LADDER: [number, number][] = [[60, 14], [70, 10], [77.5, 7], [85, 4]]
/** Java 0 dhe një fazë e gjysmë; `gain` e rrit fazën e dytë. */
async function history(gain = 1) {
  const { exerciseId } = await benchWeek(50, 14, 2)
  for (const [kg, reps] of [...LADDER, ...LADDER.slice(0, 3).map(([kg, reps]): [number, number] => [kg * gain, reps])]) await benchWeek(kg, reps)
  return exerciseId
}

const saveGoal = async (exerciseId: string, kg: number, reps = 5, by = '2027-03-01') => (await import('@/data/exercise-goals')).saveExerciseGoal(data.store, { exerciseId, kg, reps, by })
const outlook = async (exerciseId: string) => (await import('@/data/exercise-goals')).liftOutlook(data.store, exerciseId)

async function renderAt(path: string) {
  const [{ ExercisePage }, { ProgressPage }, { SessionSummaryPage }, { WeekSummaryPage }] = await Promise.all([import('./exercise'), import('./progress'), import('./session-summary'), import('./week-summary')])
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Sot</p> },
      { path: '/ushtrimi/:exerciseId', element: <ExercisePage /> },
      { path: '/progresi', element: <ProgressPage /> },
      { path: '/seanca/mbyllja/:sessionId', element: <SessionSummaryPage /> },
      { path: '/progresi/java/:monday', element: <WeekSummaryPage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const card = async () => screen.findByRole('region', { name: 'Rekordet e tua' })
const sheet = () => screen.getByRole('dialog', { name: 'Synimi' })

beforeAll(async () => {
  await import('@/data/app-data')
})
beforeEach(async () => {
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  data.clock = new Date(2026, 8, 6, 17, 30)
  await completeOnboarding(data.store, SAMPLE_PROFILE, () => data.clock)
})
afterEach(async () => {
  cleanup()
  await act(() => {
    language.set('sq')
    weightUnit.set('kg')
  })
})

describe('faqja e ushtrimit', () => {
  it('synimi vendoset me një peshë të propozuar mbi të tanishmen, del te rekordet me datën nga ritmi, dhe hiqet', async () => {
    const user = userEvent.setup()
    const exerciseId = await history(1.05)
    await renderAt(`/ushtrimi/${exerciseId}`)
    await user.click(await within(await card()).findByRole('button', { name: /^Vendos një synim/ }))
    // 1RM-ja e tanishme është 100 kg: 5% më shumë me 5 përsëritje, te hapi i shufrës lart.
    expect(within(sheet()).getByRole('group', { name: 'Synimi: 92,5 kg, 5 përsëritje' })).toBeInTheDocument()
    expect(sheet()).toHaveTextContent('1RM rreth 108 kg, 8% mbi të tanishmen')
    expect(sheet()).toHaveTextContent(/Me ritmin e tanishëm arrin rreth \d+ [a-zë]+/)
    await user.click(within(sheet()).getByRole('button', { name: 'Ul peshën me 2,5 kg' }))
    expect(within(sheet()).getByRole('group', { name: 'Synimi: 90 kg, 5 përsëritje' })).toBeInTheDocument()
    fireEvent.change(within(sheet()).getByLabelText('Deri më'), { target: { value: '2027-03-01' } })
    await user.click(within(sheet()).getByRole('button', { name: 'Ruaj' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const row = await within(await card()).findByRole('button', { name: /^Synimi/ })
    expect(row).toHaveTextContent('90 kg × 5')
    expect(row).toHaveTextContent('deri më 1 mars')
    expect(row).toHaveTextContent('Me ritmin e tanishëm arrin rreth')
    expect((await outlook(exerciseId)).goal).toMatchObject({ kg: 90, reps: 5, by: '2027-03-01', createdOn: '2026-11-01' })

    await user.click(row)
    // Pa ndryshim nuk ka çfarë të ruhet.
    expect(within(sheet()).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    await user.click(within(sheet()).getByRole('button', { name: 'Hiqe' }))
    expect(await within(await card()).findByRole('button', { name: /^Vendos një synim/ })).toBeInTheDocument()
    expect((await outlook(exerciseId)).goal).toBeNull()
  })

  it('një synim që data e zgjedhur nuk e pret: thotë datën e vërtetë dhe e zgjedh me një prekje', async () => {
    const user = userEvent.setup()
    const exerciseId = await history(1.05)
    await saveGoal(exerciseId, 95, 5, '2026-11-20')
    await renderAt(`/ushtrimi/${exerciseId}`)
    const row = await within(await card()).findByRole('button', { name: /^Synimi/ })
    expect(row).toHaveTextContent('pas datës që zgjodhe')
    await user.click(row)
    const use = within(sheet()).getByRole('button', { name: /^Zgjidh \d+/ })
    await user.click(use)
    expect(sheet()).not.toHaveTextContent('pas datës që zgjodhe')
    await user.click(within(sheet()).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect((await outlook(exerciseId)).status).toMatchObject({ kind: 'date', late: false }))
  })

  it('një peshë që sapo u bë nuk është synim; numrat shkruhen edhe me tastierë, deri në 15 përsëritje', async () => {
    const user = userEvent.setup()
    const exerciseId = await history()
    await renderAt(`/ushtrimi/${exerciseId}`)
    await user.click(await within(await card()).findByRole('button', { name: /^Vendos një synim/ }))
    await user.click(within(sheet()).getByRole('button', { name: /^Shkruaj peshën/ }))
    await user.clear(within(sheet()).getByRole('textbox'))
    await user.type(within(sheet()).getByRole('textbox'), '77,5')
    // Numri i shkruar ende pa u vendosur: ruajtja pret, që të mos ruhet ai i vjetri.
    expect(within(sheet()).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    await user.click(within(sheet()).getByRole('button', { name: 'Vendos' }))
    expect(sheet()).toHaveTextContent('E ke bërë më 25 tetor. Zgjidh më shumë peshë ose përsëritje.')
    expect(within(sheet()).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    // "+" e mbyll fushën e hapur: vlera e vjetër e saj nuk e mbulon dot hapin.
    await user.click(within(sheet()).getByRole('button', { name: /^Shkruaj peshën/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Rrit peshën me 2,5 kg' }))
    expect(within(sheet()).queryByRole('textbox')).not.toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: 'Ul peshën me 2,5 kg' }))
    // Fusha e tjetrës mbetet hapur: numri i shkruar nuk humbet dhe "Ruaj" pret.
    await user.click(within(sheet()).getByRole('button', { name: /^Shkruaj peshën/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Rrit përsëritjet' }))
    expect(within(sheet()).getByRole('textbox')).toBeInTheDocument()
    expect(within(sheet()).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    await user.click(within(sheet()).getByRole('button', { name: /^Shkruaj përsëritjet/ }))
    await user.clear(within(sheet()).getByRole('textbox'))
    await user.type(within(sheet()).getByRole('textbox'), '16{Enter}')
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('15')
    await user.clear(within(sheet()).getByRole('textbox'))
    await user.type(within(sheet()).getByRole('textbox'), '8{Enter}')
    // Forca nuk u rrit mes fazave: pa datë të shpikur.
    expect(sheet()).toHaveTextContent('1RM rreth 98 kg, 2% mbi të tanishmen')
    expect(sheet()).toHaveTextContent('Në javët e fundit forca nuk është rritur, ndaj nuk ka datë.')
    await user.click(within(sheet()).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect((await outlook(exerciseId)).goal).toMatchObject({ kg: 77.5, reps: 8 }))
  })

  it('synimi i arritur: fleta hapet me një të ri, jo me atë që u bë', async () => {
    const user = userEvent.setup()
    const { exerciseId } = await benchWeek(50, 14, 2)
    await saveGoal(exerciseId, 60)
    await benchWeek(60, 14)
    await renderAt(`/ushtrimi/${exerciseId}`)
    await user.click(await within(await card()).findByRole('button', { name: /^Synimi.*U arrit/ }))
    expect(within(sheet()).queryByRole('group', { name: 'Synimi: 60 kg, 5 përsëritje' })).not.toBeInTheDocument()
    expect(within(sheet()).getByRole('button', { name: 'Hiqe' })).toBeEnabled()
    await user.click(within(sheet()).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect((await outlook(exerciseId)).goal?.kg).toBeGreaterThan(60))
    expect((await outlook(exerciseId)).status?.kind).not.toBe('reached')
  })

  it('ngecja del si një rresht i qetë me një hap; në humbje yndyre mbajtja e forcës është rezultat; edhe në anglisht dhe lb', async () => {
    const exerciseId = await history()
    await renderAt(`/ushtrimi/${exerciseId}`)
    expect(await within(await card()).findByText(/^Forca këtu nuk është rritur që më 11 tetor\. Provo një variant/)).toBeInTheDocument()
    await act(async () => {
      await (await import('@/data/training-profile')).saveTrainingProfile(data.store, { level: 'beginner', goal: 'fat_loss', place: 'gym' })
    })
    expect(await within(await card()).findByText(/Kur humb yndyrë, ta mbash është rezultat i mirë\./)).toBeInTheDocument()
    await saveGoal(exerciseId, 100)
    act(() => {
      language.set('en')
      weightUnit.set('lb')
    })
    const records = await screen.findByRole('region', { name: 'Your records' })
    expect(within(records).getByText(/^Your strength here hasn’t gone up since 11 October\./)).toBeInTheDocument()
    expect(await within(records).findByRole('button', { name: /^Target/ })).toHaveTextContent('220.5 lb × 5by 1 March')
  })
})

describe('Progresi, mbyllja dhe java', () => {
  it('Forca: ushtrimi me synim del i pari me synimin; ai që ka ngecur e thotë në vend të ndryshimit', async () => {
    const exerciseId = await history()
    await renderAt('/progresi')
    const strength = await screen.findByRole('region', { name: /^Forca/ })
    expect(strength).toHaveTextContent('Pa rritje që më 11 tetor')
    await act(() => saveGoal(exerciseId, 100))
    await waitFor(() => expect(strength).toHaveTextContent('· synimi 100 kg × 5, pa rritje'))
    expect(strength).not.toHaveTextContent('Pa rritje që më')
  })

  it('mbyllja e seancës dhe përmbledhja e asaj jave thonë "Synimi u arrit"; të tjerat jo', async () => {
    const { exerciseId } = await benchWeek(50, 14, 2)
    await saveGoal(exerciseId, 80)
    const before = await benchWeek(75, 6)
    const { sessionId } = await benchWeek(80, 5)
    await renderAt(`/seanca/mbyllja/${sessionId}`)
    const link = await within(await screen.findByRole('list', { name: 'Synimi u arrit' })).findByRole('link')
    expect(link).toHaveTextContent('Bench Press 80 kg × 5')
    expect(link).toHaveAttribute('href', `/ushtrimi/${exerciseId}`)
    cleanup()
    await renderAt(`/seanca/mbyllja/${before.sessionId}`)
    await screen.findByRole('button', { name: 'Mbaro' })
    expect(screen.queryByRole('list', { name: 'Synimi u arrit' })).not.toBeInTheDocument()
    cleanup()
    await renderAt('/progresi/java/2026-09-14')
    expect(await screen.findByRole('list', { name: 'Synimi u arrit' })).toHaveTextContent('Bench Press 80 kg × 5')
    cleanup()
    await renderAt(`/ushtrimi/${exerciseId}`)
    expect(await within(await card()).findByRole('button', { name: /^Synimi/ })).toHaveTextContent('U arrit më 20 shtator.')
  })
})
