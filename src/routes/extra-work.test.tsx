import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { type LibraryExercise, loadLibrary } from '@/program/library'

// "Shto ushtrim", "Edhe një set", "Shto set" dhe stërvitja e lirë e një dite të shkuar (V241), dhe "Bëje sot këtë" (V242),
// në ekran. Store i vërtetë, ora e ngrirë: e diel 8 nëntor 2026, dita e parë e Shortcut to Size.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, now: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`extra-screen-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((data.now += 1000)) })
  data.store = store
  data.db = db
  return { store, useAppUpdate: () => ({ status: 'idle' }), updater: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
vi.mock('@/lib/rest-alarm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rest-alarm')>()),
  prepareRestNotifications: async () => {},
  restNotificationsPrompt: async () => false,
}))

const NOW = new Date(2026, 10, 8, 10, 0)
let library: LibraryExercise[]

beforeAll(async () => {
  library = await loadLibrary()
})
beforeEach(async () => {
  await import('@/data/app-data')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  data.now = NOW.getTime()
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
})
afterEach(() => {
  vi.useRealTimers()
  act(() => language.set('sq'))
})

async function renderApp(...entries: string[]) {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: entries, initialIndex: entries.length - 1 })
  render(<RouterProvider router={router} />)
  return router
}
const path = (router: Awaited<ReturnType<typeof renderApp>>) => router.state.location.pathname + router.state.location.search

const snapshot = async () => (await (await import('@/data/training')).trainingSnapshot(data.store))!

/** Nis stërvitjen e ditës me `sets` sete te ushtrimi i parë (null: te të gjithë, me setet e planit). */
async function started(sets: number | null) {
  const { saveSet, startWorkout } = await import('@/data/training')
  const sessionId = await startWorkout(data.store)
  const { plan } = await snapshot()
  for (const slot of sets === null ? plan.slots : plan.slots.slice(0, 1)) {
    for (let setNumber = 1; setNumber <= (sets ?? slot.sets); setNumber++) await saveSet(data.store, { sessionId, slot, setNumber, weightKg: 60, reps: 10 })
  }
  return { sessionId, plan }
}

const rowsOf = async (sessionId: string) => (await data.store.where('set_logs', 'session_id', sessionId)).sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))

/** Zgjedh një ushtrim te biblioteka e hapur. */
async function choose(user: ReturnType<typeof userEvent.setup>, search: string, name: string) {
  const sheet = await screen.findByRole('dialog', { name: /^(Shto ushtrim|Add exercise)$/ })
  await user.type(within(sheet).getByRole('searchbox'), search)
  await user.click(await within(sheet).findByRole('button', { name: new RegExp(`^${name} ?(Shufër|Gira|Barbell|Dumbbell)`) }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /^(Shto ushtrim|Add exercise)$/ })).not.toBeInTheDocument())
  return sheet
}

describe('"Shto ushtrim" te "Ushtrimet e sotme"', () => {
  it('ushtrimi del në fund të listës me 3 sete, hapet dhe hiqet', async () => {
    const { plan } = await started(1)
    const user = userEvent.setup()
    const router = await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    const list = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await user.click(within(list).getByRole('button', { name: 'Shto ushtrim' }))
    expect(path(router)).toBe('/seanca?shto=lista')
    expect(await screen.findByRole('dialog', { name: 'Shto ushtrim' })).toHaveAccessibleDescription('Ushtrimi hyn në fund, me 3 sete, vetëm për sot. Programi nuk ndryshon.')
    await choose(user, 'barbell curl', 'Barbell Curl')
    const again = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    const row = await within(again).findByRole('button', { name: /Barbell Curl.*3 sete/ })
    expect(row).toHaveTextContent(`${plan.slots.length + 1}`)
    // Setet e planit nuk ndryshojnë nga shtesa.
    const total = plan.slots.reduce((sum, slot) => sum + slot.sets, 0)
    expect(again).toHaveAccessibleDescription(new RegExp(`^1 nga ${total} sete`))
    await user.click(row)
    expect(await screen.findByRole('heading', { level: 1, name: 'Barbell Curl' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Ushtrimet e seancës/ }))
    const open = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await user.click(within(open).getByRole('button', { name: 'Hiq Barbell Curl nga stërvitja', expanded: false }))
    await user.click(within(open).getAllByRole('button', { name: 'Hiq Barbell Curl nga stërvitja' }).at(-1)!)
    await waitFor(() => expect(within(open).queryByText('Barbell Curl')).not.toBeInTheDocument())
  })
})

describe('videoja e formës te ushtrimi i shtuar përsëri (V270a)', () => {
  it('seti i parë i rreshtit të ri nuk merr numrin e setit të bërë para ndërrimit', async () => {
    const { sessionId, plan } = await started(1)
    const [first] = plan.slots
    const { exerciseFromLibrary } = await import('@/data/training')
    const { swapToday } = await import('@/data/session-swap')
    const { addTodayExercise } = await import('@/data/extra-work')
    const { workoutKey } = await import('@/data/lighter-day')
    const original = (await snapshot()).exercises[first.exerciseId]
    const key = { sessionId, workout: workoutKey((await snapshot()).pointer) }
    const cable = await exerciseFromLibrary(data.store, library.find((exercise) => exercise.name === 'Cable Crossover')!)
    await swapToday(data.store, { ...key, slotId: first.slotId, exerciseId: cable })
    await addTodayExercise(data.store, key, library.find((exercise) => exercise.id === original.libraryId)!)
    const user = userEvent.setup()
    await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    const list = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await user.click(within(list).getByRole('button', { name: new RegExp(`^${original.name}`) }))
    await user.click(await screen.findByRole('button', { name: 'Filmo veten' }))
    expect(await screen.findByText(`${original.name} · Seti 2`)).toBeInTheDocument()
  })
})

describe('pas "Jo sot" (V270f)', () => {
  it('seti i bërë i planit nuk quhet shtesë dhe s\'ka buton "Hiqe"', async () => {
    const { sessionId, plan } = await started(1)
    const { dropToday } = await import('@/data/session-order')
    const { workoutKey } = await import('@/data/lighter-day')
    await dropToday(data.store, { sessionId, workout: workoutKey((await snapshot()).pointer), slotId: plan.slots[0].slotId })
    const user = userEvent.setup()
    await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    const list = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await user.click(within(list).getByRole('button', { name: (name) => name.includes('Bench Press') && !name.includes('Incline') && !name.startsWith('Jo sot') && !name.startsWith('Kthe') && !name.startsWith('Hiq') }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText('Set shtesë, jashtë planit.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Hiqe/ })).not.toBeInTheDocument()
  })
})

describe('"Edhe një set"', () => {
  it('te pushimi pas setit të fundit: rreshti i ri, pastaj seti ruhet pa slot', async () => {
    const { sessionId, plan } = await started(null)
    const [first] = plan.slots
    // Mbetet vetëm seti i fundit i ushtrimit të parë.
    const mine = (await rowsOf(sessionId)).filter((row) => row.slot_id === first.slotId)
    await data.store.remove('set_logs', mine.at(-1)!.id)
    const rest = (await rowsOf(sessionId)).filter((row) => row.slot_id === plan.slots.at(-1)!.slotId)
    await data.store.remove('set_logs', rest.at(-1)!.id)
    const user = userEvent.setup()
    await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: 'Ruaj setin' }))
    const more = await screen.findByRole('button', { name: `Edhe një set te ${(await snapshot()).exercises[first.exerciseId].name}` })
    expect(more).toHaveTextContent('Edhe një set')
    await user.click(more)
    await user.click(await screen.findByRole('button', { name: 'Kapërce' }))
    expect(await screen.findByText(new RegExp(`^Seti ${first.sets + 1} nga ${first.sets + 1}`))).toBeInTheDocument()
    expect(screen.getByText('Set shtesë, jashtë planit.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await waitFor(async () => expect((await rowsOf(sessionId)).at(-1)).toMatchObject({ slot_id: null, exercise_id: first.exerciseId, set_number: first.sets + 1 }))
  })

  it('te ushtrimi i bërë shtohet dhe hiqet; në anglisht', async () => {
    const { plan } = await started(null)
    const { exercises } = await snapshot()
    const name = exercises[plan.slots.at(-1)!.exerciseId].name
    act(() => language.set('en'))
    const user = userEvent.setup()
    await renderApp('/', '/seanca')
    // Të gjitha setet janë bërë: "Kontrollo setet" i ofron të dyja.
    expect(await screen.findByRole('heading', { level: 1, name: 'Check your sets' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `One more set of ${name}` }))
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
    expect(screen.getByText('Extra set, outside the plan.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Remove the extra set of ${name}` }))
    expect(await screen.findByRole('button', { name: `One more set of ${name}` })).toBeInTheDocument()
  })
})

describe('"Shto set" te një stërvitje e mbyllur', () => {
  it('fleta vjen me vlerat e setit të fundit; seti del te lista dhe rekordi rillogaritet', async () => {
    const { sessionId } = await started(2)
    const { finishWorkout } = await import('@/data/training')
    await finishWorkout(data.store, sessionId)
    const user = userEvent.setup()
    const router = await renderApp('/progresi/historiku', `/progresi/historiku/${sessionId}`)
    await user.click(await screen.findByRole('button', { name: 'Ndrysho një set' }))
    await user.click(await screen.findByRole('button', { name: 'Shto set te Bench Press' }))
    const sheet = await screen.findByRole('dialog', { name: 'Shto set' })
    expect(within(sheet).getByRole('group', { name: 'Seti 3: 60 kg, 10 përsëritje' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Rrit peshën me 2,5 kg' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj setin' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(path(router)).toBe(`/progresi/historiku/${sessionId}?ndrysho=1`)
    expect(await screen.findByRole('button', { name: 'Ndrysho setin 3 të Bench Press: 62,5 × 10' })).toBeInTheDocument()
    act(() => language.set('en'))
    expect(await screen.findByRole('button', { name: 'Add a set of Bench Press' })).toHaveTextContent('Add set')
  })
})

describe('stërvitja e lirë e një dite të shkuar', () => {
  it('nga fleta "Stërvitje e lirë": dita, ushtrimi, vlerat dhe mbyllja', async () => {
    const user = userEvent.setup()
    const router = await renderApp('/', '/programi')
    await user.click(await screen.findByRole('button', { name: 'Stërvitje e lirë' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Stërvitje e lirë' })).getByRole('link', { name: 'E bëra, po e shënoj' }))
    await waitFor(() => expect(path(router)).toBe('/programi/shenoje?lira=1'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Shëno stërvitjen' })).toBeInTheDocument()
    const date = screen.getByLabelText('Data')
    expect(date).toHaveValue('2026-11-07')
    expect(date).toHaveAttribute('max', '2026-11-08')
    expect(screen.queryByRole('button', { name: 'Ruaj dhe mbyll stërvitjen' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Shto ushtrim' }))
    await choose(user, 'barbell curl', 'Barbell Curl')
    const save = await screen.findByRole('button', { name: 'Ruaj dhe mbyll stërvitjen' })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText('Pesha në kg, Barbell Curl'), '30')
    await user.click(screen.getByRole('button', { name: 'Shto një set' }))
    expect(screen.getByText('4 sete')).toBeInTheDocument()
    await user.click(save)
    await waitFor(() => expect(path(router)).toMatch(/^\/seanca\/mbyllja\//))
    const [session] = await data.store.all('workout_sessions')
    expect(session).toMatchObject({ program_id: null, date: '2026-11-07', status: 'completed' })
    expect(await rowsOf(session.id)).toHaveLength(4)
  })

  it('një numër që serveri nuk e mban nuk ruhet, dhe rreshti e thotë; në të dyja gjuhët', async () => {
    const user = userEvent.setup()
    await renderApp('/programi/shenoje?lira=1')
    await user.click(await screen.findByRole('button', { name: 'Shto ushtrim' }))
    await choose(user, 'barbell curl', 'Barbell Curl')
    await user.type(await screen.findByLabelText('Pesha në kg, Barbell Curl'), '30')
    const reps = screen.getByLabelText('Përsëritjet, Barbell Curl')
    const save = screen.getByRole('button', { name: 'Ruaj dhe mbyll stërvitjen' })
    for (const wrong of ['300', '8,5']) {
      await user.clear(reps)
      expect(screen.queryByText(/numër i plotë/)).not.toBeInTheDocument()
      await user.type(reps, wrong)
      expect(reps).toHaveAccessibleDescription('Përsëritjet: numër i plotë, nga 1 deri në 200.')
      expect(reps).toBeInvalid()
      expect(save).toBeDisabled()
    }
    act(() => language.set('en'))
    expect(await screen.findByText('Reps: a whole number from 1 to 200.')).toBeInTheDocument()
    act(() => language.set('sq'))
    await user.clear(reps)
    await user.type(reps, '200')
    expect(reps).toBeValid()
    expect(save).toBeEnabled()
  })

  it('merr ushtrimet e një të bëre më parë, në anglisht', async () => {
    const { freeAfterRow, saveFreeAfter } = await import('@/data/workout-after')
    const { exerciseFromLibrary } = await import('@/data/training')
    const row = (await freeAfterRow(data.store, await exerciseFromLibrary(data.store, library.find((item) => item.name === 'Barbell Curl')!)))!
    await saveFreeAfter(data.store, '2026-11-05', [{ ...row, sets: [{ weightKg: 30, reps: 10, seconds: null }] }])
    act(() => language.set('en'))
    const user = userEvent.setup()
    await renderApp('/programi/shenoje?lira=1')
    expect(await screen.findByText('Pick the day and the exercises you did. Your programme stays where it is.')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Repeat: arms · 5 November' }))
    expect(await screen.findByLabelText('Weight in kg, Barbell Curl')).toHaveValue('30')
    expect(screen.getByText('Exercises you have done before come with their last values. Change only what changed.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeInTheDocument()
  })
})

describe('"Bëje sot këtë" te faqja e stërvitjes', () => {
  async function thirdDay() {
    const { programView } = await import('@/data/training')
    const [week] = (await programView(data.store))!.overview.weeks
    return `/programi/${week.blockId}/${week.week}/${week.days[2].dayId}`
  }

  it('fleta thotë çfarë ndodh; pas zgjedhjes Sot e nis atë, dhe "Kthehu te radha" e heq', async () => {
    const user = userEvent.setup()
    const router = await renderApp('/programi', await thirdDay())
    await user.click(await screen.findByRole('button', { name: 'Bëje sot këtë' }))
    expect(path(router)).toMatch(/\?sot=1$/)
    const sheet = await screen.findByRole('dialog', { name: 'Bëje sot këtë' })
    expect(sheet).toHaveTextContent(/Sot: .+\. .+ mbetet për (nesër|të \S+)\./)
    expect(sheet).toHaveTextContent('asgjë nuk quhet e kapërcyer')
    await user.click(within(sheet).getByRole('button', { name: 'Bëje sot këtë' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText(/^E zgjedhur vetëm për sot\./)).toBeInTheDocument()
    expect((await snapshot()).plan.dayNumber).toBe(3)
    expect(screen.getByRole('button', { name: 'Fillo stërvitjen' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kthehu te radha e programit' }))
    expect(await screen.findByRole('button', { name: 'Bëje sot këtë' })).toBeInTheDocument()
    expect((await snapshot()).plan.dayNumber).toBe(1)
  })

  it('paralajmëron kur muskuli u stërvit para më pak se 48 orësh, në anglisht', async () => {
    const { freeAfterRow, saveFreeAfter } = await import('@/data/workout-after')
    const { exerciseFromLibrary } = await import('@/data/training')
    const press = (await freeAfterRow(data.store, await exerciseFromLibrary(data.store, library.find((item) => item.name === 'Dumbbell Shoulder Press')!)))!
    await saveFreeAfter(data.store, '2026-11-08', [{ ...press, sets: [{ weightKg: 20, reps: 10, seconds: null }] }])
    act(() => language.set('en'))
    const user = userEvent.setup()
    await renderApp('/programi', await thirdDay())
    await user.click(await screen.findByRole('button', { name: 'Do this one today' }))
    const sheet = await screen.findByRole('dialog', { name: 'Do this one today' })
    expect(sheet).toHaveTextContent('Today: shoulder day. Chest day stays for tomorrow.')
    expect(sheet).toHaveTextContent(/^.*Shoulders: last trained .+ less than 48 hours of rest\./)
    expect(sheet).toHaveTextContent('nothing counts as skipped')
  })

  it('me një seancë të hapur me sete nuk zgjidhet: fleta thotë pse', async () => {
    await started(1)
    const user = userEvent.setup()
    await renderApp('/programi', await thirdDay())
    await user.click(await screen.findByRole('button', { name: 'Bëje sot këtë' }))
    const sheet = await screen.findByRole('dialog', { name: 'Bëje sot këtë' })
    expect(sheet).toHaveTextContent('Ke një seancë të hapur me sete.')
    expect(sheet).not.toHaveTextContent('mbetet për')
    expect(within(sheet).getByRole('button', { name: 'Bëje sot këtë' })).toBeDisabled()
  })
})
