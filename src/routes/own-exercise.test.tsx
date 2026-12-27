import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { UndoNotice } from '@/components/layout/undo-notice'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { undoNotice } from '@/lib/undo-notice'
import { sampleWeek, type TestClock } from './programme-test-setup'

// V254 te ekrani: "Vendos 1RM-në" te faqja e ushtrimit; një ushtrim yti ndryshohet, hiqet dhe kthehet.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date(2026, 10, 8, 9, 0) } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`own-screen-${crypto.randomUUID()}`), {
    userId: () => '11111111-1111-4111-8111-111111111111',
    now: () => data.clock.date,
  })
  data.store = store
  return { store, exerciseExplainRemote: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function renderAt(path: string) {
  const { ExercisePage } = await import('./exercise')
  const { CreateExercisePage } = await import('./exercise-create')
  const router = createMemoryRouter(
    [
      { path: '/ushtrimi/:exerciseId', element: <ExercisePage /> },
      { path: '/programi/biblioteka/krijo', element: <CreateExercisePage /> },
      {
        path: '/programi/biblioteka',
        element: (
          <>
            <h1>Biblioteka</h1>
            <UndoNotice />
          </>
        ),
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const benchId = async () => {
  const { exerciseCatalog } = await import('@/data/exercises')
  return (await exerciseCatalog(data.store)).items.find((item) => item.name === 'Bench Press')!.exerciseId!
}

const create = async (name: string) => {
  const { createExercise } = await import('@/data/exercises')
  return createExercise(data.store, { name, equipment: 'barbell', tracking: 'weight_reps', primaryGroups: ['kuadricepsi'], secondaryGroups: [], videoUrl: null })
}

describe('1RM me dorë dhe ushtrimet e mia', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    await sampleWeek(data.store, data.clock)
  })
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('pa rrjet')))))
  afterEach(() => {
    vi.unstubAllGlobals()
    act(() => {
      language.set('sq')
      undoNotice.clear()
    })
  })

  it('vendos 1RM-në nga përsëritjet, e tregon te rekordet dhe e heq', async () => {
    const user = userEvent.setup()
    const id = await benchId()
    const router = await renderAt(`/ushtrimi/${id}`)
    await user.click(await screen.findByRole('button', { name: /Vendos 1RM-në/ }))
    const sheet = await screen.findByRole('dialog', { name: '1RM-ja jote' })
    expect(router.state.location.search).toBe('?ndrysho=1rm')
    const save = within(sheet).getByRole('button', { name: 'Ruaj' })
    expect(save).toBeDisabled()
    await user.type(within(sheet).getByLabelText('Pesha (kg)'), '90')
    await user.clear(within(sheet).getByLabelText('Përsëritjet'))
    await user.type(within(sheet).getByLabelText('Përsëritjet'), '5')
    expect(sheet).toHaveTextContent('1RM-ja: 105 kg')
    await user.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const records = screen.getByRole('region', { name: 'Rekordet e tua' })
    await waitFor(() => expect(records).toHaveTextContent('1RM me dorëPër peshat që llogariten nga 1RM-ja, derisa një set të japë më shumë105 kg'))
    // Te rekordet mbeten setet: vlera me dorë nuk është rekord.
    expect(records).toHaveTextContent('86kge1RM')

    act(() => language.set('en'))
    await user.click(screen.getByRole('button', { name: /1RM set by hand/ }))
    const english = await screen.findByRole('dialog', { name: 'Your 1RM' })
    expect(within(english).getByLabelText('Weight (kg)')).toHaveValue('105')
    expect(within(english).getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.click(within(english).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(records).toHaveTextContent('Set your 1RM'))
  })

  it('një vlerë e re merr datën e sotme, përveç kur data zgjidhet vetë', async () => {
    const user = userEvent.setup()
    const id = await benchId()
    const { manualOneRm, removeManualOneRm, setManualOneRm } = await import('@/data/one-rm')
    // 120 kg e matur një muaj para seteve të javës, që japin 86 kg.
    await setManualOneRm(data.store, id, 120, '2026-10-01')
    await renderAt(`/ushtrimi/${id}`)
    const open = async () => {
      await user.click(await screen.findByRole('button', { name: /1RM me dorë/ }))
      return screen.findByRole('dialog', { name: '1RM-ja jote' })
    }
    const typeWeight = async (sheet: HTMLElement, value: string) => {
      await user.clear(within(sheet).getByLabelText('Pesha (kg)'))
      await user.type(within(sheet).getByLabelText('Pesha (kg)'), value)
      await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }

    await typeWeight(await open(), '70')
    expect(await manualOneRm(data.store, id)).toEqual({ kg: 70, setAt: data.clock.date.toISOString() })
    // Setet para saj nuk e ngrenë më.
    await waitFor(() => expect(screen.getByRole('region', { name: 'Rekordet e tua' })).toHaveTextContent('derisa një set të japë më shumë70 kg'))

    const sheet = await open()
    fireEvent.change(within(sheet).getByLabelText('Data'), { target: { value: '2026-10-02' } })
    await typeWeight(sheet, '75')
    expect(await manualOneRm(data.store, id)).toEqual({ kg: 75, setAt: new Date('2026-10-02T23:59:59').toISOString() })
    await removeManualOneRm(data.store, id)
  })

  it('një ushtrim yti hiqet me “Zhbëj”, kthehet nga faqja e vet, dhe ndryshohet', async () => {
    const user = userEvent.setup()
    const id = await create('Zercher Sqat')
    await renderAt(`/ushtrimi/${id}`)
    await user.click(await screen.findByRole('button', { name: 'Hiqe nga biblioteka' }))
    expect(await screen.findByText('U hoq nga biblioteka: Zercher Sqat')).toBeInTheDocument()
    const { removedExercises } = await import('@/data/own-exercises')
    expect(Object.keys(await removedExercises(data.store))).toEqual([id])
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await removedExercises(data.store)).toEqual({}))
  })

  it('forma e ndryshimit nis me vlerat e ushtrimit dhe ruan emrin e ri', async () => {
    const user = userEvent.setup()
    const id = await create('Front Sqat Mine')
    const router = await renderAt(`/ushtrimi/${id}`)
    await user.click(await screen.findByRole('link', { name: 'Ndrysho të dhënat' }))
    const name = await screen.findByLabelText('Emri')
    expect(name).toHaveValue('Front Sqat Mine')
    expect(screen.getByRole('radio', { name: 'Shufër' })).toBeChecked()
    // Pesha e trupit e kalon te "Pa peshë", dhe shufra e kthen (P14).
    await user.click(screen.getByRole('radio', { name: 'Pesha e trupit' }))
    expect(screen.getByRole('radio', { name: 'Pa peshë' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Shufër' }))
    expect(screen.getByRole('radio', { name: 'Me peshë' })).toBeChecked()
    await user.clear(name)
    await user.type(name, 'Front Squat Mine')
    await user.click(screen.getByRole('button', { name: 'Ruaj ndryshimet' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/ushtrimi/${id}`))
    expect(await screen.findByRole('heading', { level: 1, name: 'Front Squat Mine' })).toBeInTheDocument()
  })

  it('me sete, mënyra e matjes është e mbyllur dhe thuhet pse', async () => {
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const id = await create('Logged Mine')
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot: { ...slot, exerciseId: id }, setNumber: 1, weightKg: 40, reps: 8, rir: null })
    act(() => language.set('en'))
    await renderAt(`/programi/biblioteka/krijo?ushtrimi=${id}`)
    expect(await screen.findByText('How it is logged cannot change: 1 logged set would read wrong.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Timed' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'No weight' })).toBeDisabled()
  })
})
