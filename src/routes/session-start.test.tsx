import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Store i vërtetë mbi IndexedDB në memorie, asnjë kërkesë rrjeti.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`start-${crypto.randomUUID()}`)
  // Ora e store-it ecën një sekondë me çdo lexim, që setet e ruajtura shpejt të kenë radhë të qartë.
  let clock = Date.UTC(2026, 10, 9, 12)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((clock += 1000)) })
  data.store = store
  data.db = db
  return {
    store,
    useAppUpdate: () => ({ status: 'idle' }),
    updater: {},
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

// Pesha e nisjes (V212): ushtrimi pa histori vjen me një peshë vlerësimi dhe e thotë nga vjen; seti i dytë
// ndreqet nga i pari; dumbbell-i thotë "një dumbbell" (a9).
const fetchSpy = vi.spyOn(globalThis, 'fetch')

/** Java 0, Stërvitja 1, pa asnjë set: burrë 80 kg, ose pa gjini. */
async function firstWorkout(sex: 'male' | null = 'male') {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { saveSex } = await import('@/data/training-profile')
  const { startWorkout, trainingSnapshot } = await import('@/data/training')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  if (sex) await saveSex(data.store, sex)
  const sessionId = await startWorkout(data.store)
  const snapshot = (await trainingSnapshot(data.store))!
  // Bench Press dhe Incline Bench Press me shufër, pastaj Incline Dumbbell Flye.
  const [first, incline, second] = snapshot.plan.slots
  return { sessionId, snapshot, first, incline, second, name: (id: string) => snapshot.exercises[id].name }
}

/** Setet e dy ushtrimeve me shufër, që ekrani të jetë te ushtrimi me dumbbell. */
async function logBench(at: Awaited<ReturnType<typeof firstWorkout>>) {
  const { saveSet } = await import('@/data/training')
  for (const slot of [at.first, at.incline]) {
    for (let setNumber = 1; setNumber <= slot.sets; setNumber++) {
      await saveSet(data.store, { sessionId: at.sessionId, slot, setNumber, weightKg: 60, reps: 12 })
    }
  }
}

async function renderApp() {
  const { appRoutes } = await import('@/router')
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/seanca'] })} />)
}

const weights = async (at: Awaited<ReturnType<typeof firstWorkout>>) => (await import('@/data/week-weights')).workoutWeights(data.store, at.snapshot.plan)

const save = () => screen.getByRole('button', { name: /^(Ruaj setin|Log set)$/ })

describe('pesha e nisjes (V212)', () => {
  afterEach(() => {
    language.set('sq')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('pa histori: pesha nga trupi te numri, me burimin; pesha e javës mbetet null', async () => {
    const at = await firstWorkout()
    const row = (await weights(at)).get(at.first.slotId)!
    expect(at.name(at.first.exerciseId)).toBe('Bench Press')
    expect(row.weightKg).toBeNull()
    expect(row.start).toEqual({ weightKg: 25, from: { kind: 'body' } })

    await renderApp()
    expect(await screen.findByRole('group', { name: /^Seti 1: 25 kg/ })).toBeInTheDocument()
    expect(screen.getByText('Pesha e nisjes, nga pesha e trupit')).toBeInTheDocument()
    expect(screen.queryByText(/^Zgjidh peshën/)).not.toBeInTheDocument()
    expect(screen.queryByText('kg · një dumbbell')).not.toBeInTheDocument()
    expect(save()).toBeEnabled()
    // Nga vjen pesha rri te kreu i kartës, mbi numrat: asnjë rresht i ri mbi RIR-in, dhe vendi mbetet kur pesha ndryshon.
    const source = screen.getByText(/^Pesha e nisjes, /)
    expect(source.compareDocumentPosition(screen.getByRole('button', { name: /^Rrit peshën/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByText(/^Pesha e nisjes, /)).toHaveLength(1)
    expect(source).toBeVisible()
    await userEvent.setup().click(screen.getByRole('button', { name: /^Rrit peshën/ }))
    expect(source).toBeInTheDocument()
    expect(source).toHaveClass('invisible')

    act(() => language.set('en'))
    expect(await screen.findByText('Starting weight, from your body weight')).toBeInTheDocument()
  })

  it('kur shufra bosh do të ishte e rëndë: asnjë propozim, "Zgjidh peshën"', async () => {
    const at = await firstWorkout(null)
    expect((await weights(at)).get(at.first.slotId)!.start).toBeNull()
    await renderApp()
    expect(await screen.findByText(/^Zgjidh peshën ku mbyll/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj setin' })).toBeDisabled()
  })

  it('pasi zgjodhe peshën te seti 1, seti 2 nuk thotë më "Zgjidh peshën"', async () => {
    const at = await firstWorkout(null)
    const { saveSet } = await import('@/data/training')
    await saveSet(data.store, { sessionId: at.sessionId, slot: at.first, setNumber: 1, weightKg: 40, reps: 13 })
    await renderApp()
    expect(await screen.findByRole('group', { name: /^Seti 2: 40 kg/ })).toBeInTheDocument()
    expect(screen.queryByText(/^Zgjidh peshën ku mbyll/)).not.toBeInTheDocument()
  })

  it('nga forca te ushtrimi tjetër për të njëjtin muskul; "një dumbbell" në kartë dhe te tastiera', async () => {
    const at = await firstWorkout()
    await logBench(at)
    const user = userEvent.setup()
    await renderApp()

    const exercise = at.name(at.second.exerciseId)
    expect(await screen.findByRole('heading', { level: 1, name: exercise })).toBeInTheDocument()
    const start = (await weights(at)).get(at.second.slotId)!.start!
    expect(start.from).toEqual({ kind: 'exercise', name: 'Incline Bench Press' })
    expect(await screen.findByRole('group', { name: new RegExp(`^Seti 1: ${start.weightKg} kg`) })).toBeInTheDocument()
    expect(screen.getByText('Pesha e nisjes, nga Incline Bench Press')).toBeInTheDocument()
    expect(screen.getByText('kg · një dumbbell')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Shkruaj peshën/ }))
    const keypad = await screen.findByRole('dialog', { name: 'Pesha' })
    expect(within(keypad).getByText(`${exercise} · seti 1 · kg · një dumbbell`)).toBeInTheDocument()

    act(() => language.set('en'))
    expect(await within(keypad).findByText(`${exercise} · set 1 · kg · one dumbbell`)).toBeInTheDocument()
    expect(screen.getByText('Starting weight, from Incline Bench Press')).toBeInTheDocument()
  })

  it('seti 1 doli i lehtë: seti 2 propozon më shumë dhe e thotë, te seti, te tabela dhe te njoftimi', async () => {
    const at = await firstWorkout()
    await logBench(at)
    const { saveSet, trainingHistory, trainingSnapshot } = await import('@/data/training')
    await saveSet(data.store, { sessionId: at.sessionId, slot: at.second, setNumber: 1, weightKg: 16, reps: 20, rir: 2 })

    const { notificationSteps } = await import('@/lib/session-notification')
    const snapshot = (await trainingSnapshot(data.store))!
    const { steps } = notificationSteps({ snapshot: { ...snapshot, session: snapshot.session! }, history: await trainingHistory(data.store), weights: await weights(at) })
    expect(steps[0]).toMatchObject({ setNumber: 2, weightKg: 18, reps: at.second.target.kind === 'reps' ? at.second.target.min : 0 })

    await renderApp()
    expect(await screen.findByRole('group', { name: /^Seti 2: 18 kg/ })).toBeInTheDocument()
    const reason = screen.getByText('Seti i parë doli i lehtë, prandaj 18 kg')
    expect(reason.compareDocumentPosition(screen.getByRole('group', { name: /RIR/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    act(() => language.set('en'))
    expect(await screen.findByText('Your first set was light, so 18 kg')).toBeInTheDocument()
  })

  it('ndreqja bëhet një herë: seti 3 mban peshën e setit 2, te ekrani dhe te njoftimi', async () => {
    const at = await firstWorkout()
    for (const rule of await data.store.where('slot_prescriptions', 'slot_id', at.second.slotId)) await data.store.put('slot_prescriptions', { id: rule.id, sets: 4 })
    await logBench(at)
    const { saveSet, trainingHistory, trainingSnapshot } = await import('@/data/training')
    await saveSet(data.store, { sessionId: at.sessionId, slot: at.second, setNumber: 1, weightKg: 16, reps: 20, rir: 2 })
    await saveSet(data.store, { sessionId: at.sessionId, slot: at.second, setNumber: 2, weightKg: 18, reps: 20, rir: 2 })
    const { notificationSteps } = await import('@/lib/session-notification')
    const snapshot = (await trainingSnapshot(data.store))!
    const { steps } = notificationSteps({ snapshot: { ...snapshot, session: snapshot.session! }, history: await trainingHistory(data.store), weights: await weights(at) })
    expect(steps[0]).toMatchObject({ setNumber: 3, weightKg: 18 })
    await renderApp()
    expect(await screen.findByRole('group', { name: /^Seti 3: 18 kg/ })).toBeInTheDocument()
    expect(screen.queryByText(/^Seti i parë doli/)).not.toBeInTheDocument()
  })

  it('te pushimi pas setit 1 pesha e re dhe arsyeja; "Ruaj setin 2" e ruan atë', async () => {
    const at = await firstWorkout()
    await logBench(at)
    const user = userEvent.setup()
    await renderApp()
    await screen.findByRole('group', { name: /^Seti 1: / })
    await user.click(screen.getByRole('button', { name: /^Shkruaj peshën/ }))
    const keypad = await screen.findByRole('dialog', { name: 'Pesha' })
    await user.keyboard('16{Enter}')
    await waitFor(() => expect(keypad).not.toBeInTheDocument())
    for (let rep = 0; rep < 8; rep++) await user.click(screen.getByRole('button', { name: 'Rrit përsëritjet' }))
    await user.click(save())

    expect(await screen.findByText(/^Seti i parë doli i lehtë, prandaj/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Ruaj setin 2 · / }))
    await waitFor(async () => {
      const sets = (await data.store.all('set_logs')).filter((row) => row.slot_id === at.second.slotId)
      expect(sets.map((row) => Number(row.weight_kg)).sort((a, b) => a - b)[1]).toBe(18)
    })
  })

  it('ushtrimi me histori: seti 2 mban peshën e setit 1, sado përsëritje të dalin', async () => {
    const at = await firstWorkout()
    await logBench(at)
    // Një seancë e mëparshme me po atë flye.
    const past = crypto.randomUUID()
    await data.store.put('workout_sessions', { id: past, program_id: at.snapshot.programId, date: '2026-10-01', status: 'completed', run: 1, week: 1 })
    await data.store.put('set_logs', { id: crypto.randomUUID(), session_id: past, exercise_id: at.second.exerciseId, set_number: 1, weight_kg: 14, reps: 12, logged_at: '2026-10-01T10:00:00.000Z' })
    const { saveSet } = await import('@/data/training')
    await saveSet(data.store, { sessionId: at.sessionId, slot: at.second, setNumber: 1, weightKg: 14, reps: 30, rir: 2 })
    await renderApp()
    expect(await screen.findByRole('group', { name: /^Seti 2: 14 kg/ })).toBeInTheDocument()
    expect(screen.queryByText(/^Seti i parë doli/)).not.toBeInTheDocument()
  })
})
