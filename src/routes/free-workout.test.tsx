import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { type LibraryExercise, loadLibrary } from '@/program/library'

// Stërvitja e lirë (V231) në ekran: rreshti te Programi, fleta, pyetja për seancën e hapur, seanca pa program me
// ushtrimet që shtohen, lëvizin dhe hiqen, dhe mbyllja. Store i vërtetë, ora e ngrirë: e diel 8 nëntor 2026.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, now: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`free-screen-${crypto.randomUUID()}`)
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
const BENCH = 'Barbell Bench Press - Medium Grip'
let library: LibraryExercise[]
const pick = (name: string) => library.find((exercise) => exercise.name === name)!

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

/** Një stërvitje e lirë e mbyllur, tri ditë më parë. */
async function earlier(names: Record<string, [number, number][]>, daysAgo = 3) {
  const { addFreeExercise, setFreeSets, startFreeSession, sessionSnapshot } = await import('@/data/free-session')
  const { finishWorkout, saveSet } = await import('@/data/training')
  const back = data.now
  data.now = NOW.getTime() - daysAgo * 86_400_000
  const sessionId = await startFreeSession(data.store)
  for (const [name, sets] of Object.entries(names)) {
    const id = await addFreeExercise(data.store, sessionId, pick(name))
    await setFreeSets(data.store, sessionId, id, sets.length)
    const slot = (await sessionSnapshot(data.store))!.plan.slots.find((entry) => entry.exerciseId === id)!
    for (const [index, [weightKg, reps]] of sets.entries()) await saveSet(data.store, { sessionId, slot, setNumber: index + 1, weightKg, reps })
  }
  await finishWorkout(data.store, sessionId)
  data.now = back
  return sessionId
}

const openSessions = async () => (await data.store.all('workout_sessions')).filter((row) => row.status === 'in_progress')

/** Zgjedh një ushtrim te biblioteka e hapur. */
async function choose(user: ReturnType<typeof userEvent.setup>, search: string, name: string) {
  const sheet = await screen.findByRole('dialog', { name: /^(Shto ushtrim|Add exercise)$/ })
  await user.type(within(sheet).getByRole('searchbox'), search)
  await user.click(await within(sheet).findByRole('button', { name: new RegExp(`^${name} ?(Shufër|Gira|Barbell|Dumbbell)`) }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /^(Shto ushtrim|Add exercise)$/ })).not.toBeInTheDocument())
}

describe('te Programi', () => {
  it('rreshti hap fletën; "Nis bosh" hap seancën, dhe mbrapa kthehet te Programi pa fletë', async () => {
    const user = userEvent.setup()
    const router = await renderApp('/', '/programi')
    await user.click(await screen.findByRole('button', { name: 'Stërvitje e lirë' }))
    const sheet = await screen.findByRole('dialog', { name: 'Stërvitje e lirë' })
    expect(path(router)).toBe('/programi?lire=1')
    expect(sheet).toHaveTextContent('Radha e programit nuk lëviz.')
    // Pa asnjë të bërë më parë: vetëm "Nis bosh".
    expect(within(sheet).queryByRole('list')).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Nis bosh' }))
    await waitFor(() => expect(path(router)).toBe('/seanca'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitje e lirë' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    await waitFor(() => expect(path(router)).toBe('/programi'))
  })

  it('"Përsërite" nis me ushtrimet e asaj të bërë, me peshën dhe përsëritjet e saj', async () => {
    await earlier({ 'Barbell Curl': [[30, 10], [30, 9]], [BENCH]: [[60, 8]] })
    const user = userEvent.setup()
    const router = await renderApp('/programi')
    await user.click(await screen.findByRole('button', { name: 'Stërvitje e lirë' }))
    const row = await screen.findByRole('button', { name: 'Përsërite: krahë, gjoks · 5 nëntor' })
    expect(row.closest('li')).toHaveTextContent(`Barbell Curl, Bench Press`)
    await user.click(row)
    await waitFor(() => expect(path(router)).toBe('/seanca'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Barbell Curl' })).toBeInTheDocument()
    expect(screen.getByText('Seti 1 nga 2 · 10 përsëritje')).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Seti 1: 30 kg, 10 përsëritje' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ushtrimet e seancës, 1 nga 2 · / })).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    await earlier({ 'Barbell Curl': [[30, 10]] })
    act(() => language.set('en'))
    const user = userEvent.setup()
    await renderApp('/programi')
    await user.click(await screen.findByRole('button', { name: 'Free workout' }))
    const sheet = await screen.findByRole('dialog', { name: 'Free workout' })
    expect(sheet).toHaveTextContent('Your programme stays where it is.')
    expect(await within(sheet).findByRole('button', { name: 'Repeat: arms · 5 November' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Start empty' })).toBeInTheDocument()
  })
})

describe('një tjetër është e hapur (V231e)', () => {
  it('me një të programit të hapur, e lira pyet; "Vazhdo atë" kthen te ajo', async () => {
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 50, reps: 12 })
    const user = userEvent.setup()
    const router = await renderApp('/', '/programi')
    await user.click(await screen.findByRole('button', { name: 'Stërvitje e lirë' }))
    await user.click(await screen.findByRole('button', { name: 'Nis bosh' }))
    const question = await screen.findByRole('dialog', { name: 'Ke një stërvitje të hapur' })
    expect(question).toHaveTextContent('me 1 set të bërë')
    await user.click(within(question).getByRole('button', { name: 'Vazhdo atë' }))
    await waitFor(() => expect(path(router)).toBe('/seanca'))
    expect(await openSessions()).toMatchObject([{ id: sessionId }])
    await screen.findByRole('heading', { level: 1, name: 'Bench Press' })
    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    await waitFor(() => expect(path(router)).toBe('/programi'))
  })

  it('me një të lirë të hapur, "Fillo stërvitjen" e programit pyet; "Mbylle dhe nis këtë" e ruan si të bërë', async () => {
    const { addFreeExercise, sessionSnapshot, startFreeSession } = await import('@/data/free-session')
    const { saveSet } = await import('@/data/training')
    const free = await startFreeSession(data.store)
    await addFreeExercise(data.store, free, pick('Barbell Curl'))
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId: free, slot, setNumber: 1, weightKg: 30, reps: 10 })
    act(() => language.set('en'))
    const user = userEvent.setup()
    const router = await renderApp('/', '/programi')
    await user.click(await screen.findByRole('button', { name: 'Start workout' }))
    const question = await screen.findByRole('dialog', { name: 'You have a workout open' })
    expect(question).toHaveTextContent('Arms, with 1 set done.')
    await user.click(within(question).getByRole('button', { name: 'Finish it and start this one' }))
    await waitFor(() => expect(path(router)).toBe('/seanca'))
    expect(await data.store.get('workout_sessions', free)).toMatchObject({ status: 'completed' })
    const open = await openSessions()
    expect(open).toHaveLength(1)
    expect(open[0].program_id).toBeTruthy()
  })

  it('një e lirë pa asnjë set hiqet, jo mbyllet', async () => {
    const { addFreeExercise, startFreeSession } = await import('@/data/free-session')
    const free = await startFreeSession(data.store)
    await addFreeExercise(data.store, free, pick('Barbell Curl'))
    const user = userEvent.setup()
    const router = await renderApp('/programi')
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    const question = await screen.findByRole('dialog', { name: 'Ke një stërvitje të hapur' })
    expect(question).toHaveTextContent('s’ka ende asnjë set')
    await user.click(within(question).getByRole('button', { name: 'Hiqe dhe nis këtë' }))
    await waitFor(() => expect(path(router)).toBe('/seanca'))
    // Anulohet, pa e fshirë rreshtin (V264b).
    expect((await data.store.get('workout_sessions', free))?.ended_at).toBeTruthy()
  })
})

describe('seanca e lirë', () => {
  async function start(...names: string[]) {
    const { addFreeExercise, startFreeSession } = await import('@/data/free-session')
    const sessionId = await startFreeSession(data.store)
    for (const name of names) await addFreeExercise(data.store, sessionId, pick(name))
    return sessionId
  }

  it('nga bosh te mbyllja: ushtrimi nga biblioteka, setet, pushimi edhe pas të fundit, mbyllja pa javë', async () => {
    await earlier({ 'Barbell Curl': [[30, 10]] })
    const { trainingSnapshot } = await import('@/data/training')
    const pointer = (await trainingSnapshot(data.store))!.pointer
    const sessionId = await start()
    const user = userEvent.setup()
    const router = await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: 'Shto ushtrim' }))
    expect(path(router)).toBe('/seanca?shto=1')
    await choose(user, 'barbell curl', 'Barbell Curl')
    expect(await screen.findByRole('heading', { level: 1, name: 'Barbell Curl' })).toBeInTheDocument()
    expect(screen.getByText('Seti 1 nga 3 · 10 përsëritje')).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Seti 1: 30 kg, 10 përsëritje' })).toBeInTheDocument()
    // Pa "Përshtate për sot" dhe pa "Pesha e javës".
    expect(screen.queryByText('Pesha e javës')).not.toBeInTheDocument()

    // Dy sete mjaftojnë: numri ulet nga këtu.
    await user.click(screen.getByRole('button', { name: 'Hiq një set' }))
    expect(await screen.findByText('Seti 1 nga 2 · 10 përsëritje')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await user.click(await screen.findByRole('button', { name: /^Ruaj setin 2 · / }))
    // Seti i fundit: pushimi nis prapë, me ushtrimin tjetër si veprim kryesor.
    expect(await screen.findByRole('timer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shto ushtrim' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kapërce' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ushtrimi tjetër' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mbyll stërvitjen' }))
    await waitFor(() => expect(path(router)).toBe(`/seanca/mbyllja/${sessionId}`))
    expect(await screen.findByRole('heading', { level: 1, name: 'Krahë' })).toBeInTheDocument()
    expect(screen.getByText('Stërvitje e lirë')).toBeInTheDocument()
    expect(screen.queryByText(/Stërvitja 0|Java|Pa program/)).not.toBeInTheDocument()
    expect((await trainingSnapshot(data.store))!.pointer).toEqual(pointer)
  })

  it('lista: ushtrimet shtohen, lëvizin dhe hiqen; ai me sete pyet', async () => {
    const sessionId = await start('Barbell Curl', BENCH)
    const user = userEvent.setup()
    const router = await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës, 1 nga 2 / }))
    const list = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    expect(within(list).queryByText('Përshtate për sot')).not.toBeInTheDocument()
    const names = () => within(list).getAllByRole('listitem').map((item) => /(Barbell Curl|Bench Press|Hammer Curls)/.exec(item.textContent ?? '')?.[0])
    expect(names()).toEqual(['Barbell Curl', 'Bench Press'])

    await user.click(within(list).getByRole('button', { name: 'Lëviz ose hiq Bench Press' }))
    expect(within(list).getByRole('button', { name: 'Lëviz poshtë Bench Press' })).toBeDisabled()
    await user.click(within(list).getByRole('button', { name: 'Lëviz lart Bench Press' }))
    await waitFor(() => expect(names()).toEqual(['Bench Press', 'Barbell Curl']))

    await user.click(within(list).getByRole('button', { name: 'Shto ushtrim' }))
    expect(path(router)).toBe('/seanca?shto=lista')
    await choose(user, 'hammer curls', 'Hammer Curls')
    // Kthehet te lista, ku ushtrimi i ri është në fund.
    const again = await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await within(again).findByText('Hammer Curls')
    expect(within(again).getAllByRole('listitem').at(-1)).toHaveTextContent('Hammer Curls')

    // Pa sete hiqet menjëherë.
    await user.click(within(again).getByRole('button', { name: 'Lëviz ose hiq Hammer Curls' }))
    await user.click(within(again).getByRole('button', { name: 'Hiq Hammer Curls nga stërvitja' }))
    await waitFor(() => expect(within(again).queryByText('Hammer Curls')).not.toBeInTheDocument())

    // Me një set të bërë pyet, dhe setet fshihen bashkë me të.
    const { sessionSnapshot } = await import('@/data/free-session')
    const { saveSet } = await import('@/data/training')
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await act(async () => void (await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 60, reps: 8 })))
    await user.click(within(again).getByRole('button', { name: 'Lëviz ose hiq Bench Press' }))
    await user.click(within(again).getByRole('button', { name: 'Hiq Bench Press nga stërvitja' }))
    expect(within(again).getByRole('alert')).toHaveTextContent('Bashkë me të fshihet 1 set i bërë.')
    await user.click(within(again).getByRole('button', { name: 'Po, hiqe' }))
    await waitFor(() => expect(within(again).queryByText('Bench Press')).not.toBeInTheDocument())
    expect(await data.store.where('set_logs', 'session_id', sessionId)).toEqual([])
  })

  it('një set i bërë fshihet te fleta e tij dhe të tjerët rinumërohen', async () => {
    const sessionId = await start('Barbell Curl')
    const { sessionSnapshot } = await import('@/data/free-session')
    const { saveSet } = await import('@/data/training')
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 30, reps: 10 })
    await saveSet(data.store, { sessionId, slot, setNumber: 2, weightKg: 32.5, reps: 8 })
    const user = userEvent.setup()
    await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: /^Seti 1: 30/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho setin 1' })
    await user.click(within(sheet).getByRole('button', { name: 'Fshi setin' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Seti 1 hiqet nga stërvitja.')
    await user.click(within(sheet).getByRole('button', { name: 'Po, fshi setin' }))
    expect(await screen.findByRole('button', { name: /^Seti 1: 32,5/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Seti 2 nga 3 · 8–12 përsëritje')).toBeInTheDocument()
  })

  it('pa asnjë set hiqet dhe kthehet te Programi; në anglisht', async () => {
    const sessionId = await start()
    act(() => language.set('en'))
    const user = userEvent.setup()
    const router = await renderApp('/', '/seanca')
    expect(await screen.findByText('Add the first exercise. Weight and reps come from the last time you did it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Session exercises, Free workout · / })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel workout' }))
    await waitFor(() => expect(path(router)).toBe('/programi'))
    expect(await data.store.get('workout_sessions', sessionId)).toMatchObject({ status: 'in_progress', ended_at: expect.any(String) })
  })

  it('mbyllja nuk zëvendësohet nga një seancë e programit e hapur pa sete', async () => {
    const { startWorkout } = await import('@/data/training')
    await startWorkout(data.store)
    const sessionId = await start('Barbell Curl')
    const { sessionSnapshot, setFreeSets } = await import('@/data/free-session')
    const { saveSet } = await import('@/data/training')
    const [slot] = (await sessionSnapshot(data.store))!.plan.slots
    await setFreeSets(data.store, sessionId, slot.exerciseId, 1)
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 30, reps: 10 })
    const user = userEvent.setup()
    const router = await renderApp('/', '/seanca')
    await user.click(await screen.findByRole('button', { name: 'Mbyll stërvitjen' }))
    await waitFor(() => expect(path(router)).toBe(`/seanca/mbyllja/${sessionId}`))
  })
})

it('një stërvitje e shtuar pasi u bë (importi) hapet te Historiku, pa mbyllje dhe pa festim', async () => {
  const row = await data.store.put('workout_sessions', { program_id: null, run: null, block_id: null, week: null, day_id: null, status: 'completed', date: '2025-03-04', started_at: '2025-03-04T17:00:00.000Z', ended_at: '2025-03-04T18:00:00.000Z' })
  const router = await renderApp('/', `/seanca/mbyllja/${row.id}`)
  await waitFor(() => expect(path(router)).toBe(`/progresi/historiku/${row.id}`))
})


describe('te Historiku', () => {
  it('e lira del me emrin nga muskujt; hapet pa "Stërvitja N" dhe rekordi thotë datën e herës së kaluar', async () => {
    await earlier({ 'Barbell Curl': [[30, 10]] }, 6)
    const last = await earlier({ 'Barbell Curl': [[35, 10]] })
    const user = userEvent.setup()
    const router = await renderApp('/progresi/historiku')
    // Me stërvitje jashtë programit numri nuk quhet i tij.
    expect(await screen.findByText('2 seanca që nga 2 nëntor')).toBeInTheDocument()
    // Pa asnjë stërvitje programi, java quhet me datën e saj.
    expect(screen.getByRole('heading', { name: 'Java që nis më 2 nëntor' })).toBeInTheDocument()
    const [first] = screen.getAllByRole('link', { name: /krahë/ })
    await user.click(first)
    await waitFor(() => expect(path(router)).toContain(`/progresi/historiku/${last}`))
    expect(await screen.findByRole('heading', { level: 1, name: 'Krahë' })).toBeInTheDocument()
    expect(screen.getByText(/nga 40,0 më 2 nëntor \(30 × 10\)/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Stërvitja 0|Pa program/)
  })

  it('grafiku i ushtrimit i thotë javët e stërvitjeve të lira me datë; në anglisht', async () => {
    await earlier({ 'Barbell Curl': [[27.5, 10]] }, 13)
    await earlier({ 'Barbell Curl': [[30, 10]] }, 6)
    const id = (await data.store.all('exercises')).find((row) => row.name === 'Barbell Curl')!.id
    act(() => language.set('en'))
    await renderApp(`/ushtrimi/${id}`)
    expect(await screen.findByRole('img', { name: /26 October .*, 2 November / })).toBeInTheDocument()
    expect(screen.getAllByText(/· Free workout$/)).toHaveLength(2)
    expect(document.body.textContent).not.toMatch(/No programme/)
  })
})
