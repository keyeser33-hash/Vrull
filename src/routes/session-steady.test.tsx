import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Seanca nuk lëviz dhe nuk kundërshton veten (V217): segmenti i kapërcyer, rreshti gjatë rest-pause, rekordi me
// një kuptim, faqja nga kreu, butonat e mbylljes dhe korniza sa lexohen peshat.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-steady-${crypto.randomUUID()}`)
  let clock = new Date(2026, 11, 7, 18, 0).getTime()
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((clock += 1000)) })
  data.store = store
  data.db = db
  return { store, useAppUpdate: () => ({ status: 'idle' }), updater: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

// Peshat e javës mund të mbahen pa përgjigje, që të shihet ekrani para tyre.
const gate = vi.hoisted(() => ({ wait: null as Promise<void> | null }))
vi.mock('@/data/week-weights', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/data/week-weights')>()
  return {
    ...real,
    workoutWeights: async (...args: Parameters<typeof real.workoutWeights>) => {
      if (gate.wait) await gate.wait
      return real.workoutWeights(...args)
    },
  }
})

const scrolls = vi.fn()

beforeEach(async () => {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  scrolls.mockClear()
  window.scrollTo = scrolls
  gate.wait = null
})
afterEach(() => language.set('sq'))

/** Faza 1 · Java 2 · Stërvitja 1, me Java 1: Bench 60 × 13, 12, 11, 10 + 4 dhe pulpat 70 × 30. */
async function atPhaseOneWeekTwo() {
  const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  const { store } = data
  for (let day = 0; day < 4; day++) await skipWorkout(store)
  const java1 = await startWorkout(store)
  const snapshot = (await trainingSnapshot(store))!
  const slotOf = (name: string) => snapshot.plan.slots.find((slot) => snapshot.exercises[slot.exerciseId].name === name)!
  const bench = slotOf('Bench Press')
  for (const [setNumber, reps] of [[1, 13], [2, 12], [3, 11]]) await saveSet(store, { sessionId: java1, slot: bench, setNumber, weightKg: 60, reps })
  await saveSet(store, { sessionId: java1, slot: bench, setNumber: 4, weightKg: 60, reps: 10, technique: 'rest_pause', segments: [{ weightKg: 60, reps: 4 }] })
  await saveSet(store, { sessionId: java1, slot: slotOf('Standing Calf Raise'), setNumber: 1, weightKg: 70, reps: 30 })
  await finishWorkout(store, java1)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  return { bench, calf: slotOf('Standing Calf Raise'), sessionId: await startWorkout(store) }
}

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  return { router, view: render(<RouterProvider router={router} />) }
}

async function atRestPauseSet() {
  const at = await atPhaseOneWeekTwo()
  const { saveSet } = await import('@/data/training')
  for (const setNumber of [1, 2, 3]) await saveSet(data.store, { sessionId: at.sessionId, slot: at.bench, setNumber, weightKg: 62.5, reps: 10 })
  return at
}

const setGroup = (name: string) => screen.findByRole('group', { name })

describe('segmenti i kapërcyer (V217)', () => {
  it('nuk kthehet kur seanca rihapet', async () => {
    await atRestPauseSet()
    const user = userEvent.setup()
    const first = await renderApp()
    await user.click(await screen.findByRole('button', { name: 'Ruaj setin' }))
    await user.click(await screen.findByRole('button', { name: 'Kapërce' }))
    await user.click(await screen.findByRole('button', { name: 'Kapërce segmentin' }))
    expect(await screen.findByText('Incline Bench Press')).toBeInTheDocument()
    first.view.unmount()

    await renderApp()
    await user.click(await screen.findByRole('button', { name: 'Kapërce' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Incline Bench Press' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ruaj segmentin' })).not.toBeInTheDocument()
  })
})

describe('gjatë numërimit të rest-pause (V217)', () => {
  it('rreshti i setit të ruajtur mban vlerën dhe shenjën, me segmentin si shtesë', async () => {
    await atRestPauseSet()
    const user = userEvent.setup()
    await renderApp()
    await user.click(await screen.findByRole('button', { name: 'Ruaj setin' }))
    const row = await screen.findByRole('button', { name: /^Seti 4: 62,5\u00a0kg × 10\. Prek/ })
    expect(row).toHaveTextContent('10+…')
    expect(row).toHaveTextContent('rest-pause')
    expect(row).not.toHaveTextContent('tani')
  })
})

describe('faqja hapet nga kreu kur ndërrohet pamja (V217)', () => {
  it('seti → pushimi → seti; jo kur ndryshon një vlerë ose hapet një fletë', async () => {
    await atPhaseOneWeekTwo()
    const user = userEvent.setup()
    const { router } = await renderApp()
    await setGroup('Seti 1: 62,5 kg, 9 përsëritje')
    scrolls.mockClear()
    await user.click(screen.getByRole('button', { name: /^Rrit peshën me/ }))
    await user.click(screen.getByRole('button', { name: /^Ushtrimet e seancës/ }))
    await screen.findByRole('dialog', { name: 'Ushtrimet e sotme' })
    await router.navigate(-1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(scrolls).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await screen.findByRole('timer')
    expect(scrolls).toHaveBeenLastCalledWith(0, 0)
    scrolls.mockClear()
    await user.click(screen.getByRole('button', { name: 'Shto 15 sekonda te pushimi' }))
    expect(scrolls).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Kapërce' }))
    expect(scrolls).toHaveBeenCalledTimes(1)
  })
})

describe('"rekord" ka një kuptim (V217)', () => {
  it('pesha më e madhe për ato përsëritje ka të njëjtin emër te "Kontrollo setet" dhe te mbyllja, pa kupë', async () => {
    const { calf, sessionId } = await atPhaseOneWeekTwo()
    const { saveSet, finishWorkout } = await import('@/data/training')
    await saveSet(data.store, { sessionId, slot: calf, setNumber: 1, weightKg: 75, reps: 30 })
    const { router } = await renderApp('/seanca?kontrollo=1')
    const card = await screen.findByRole('region', { name: 'Standing Calf Raise' })
    expect(within(card).getByText('Pesha më e madhe për 30 përsëritje: 75 kg')).toBeInTheDocument()
    expect(card.querySelector('.bg-insight')).toBeNull()

    await finishWorkout(data.store, sessionId)
    await router.navigate(`/seanca/mbyllja/${sessionId}`)
    const section = await screen.findByRole('region', { name: 'Pesha më e madhe' })
    expect(section).toHaveTextContent('Standing Calf Raise')
    expect(section).toHaveTextContent('Pesha më e madhe për 30 përsëritje: 75 kg')
    expect(screen.queryByRole('heading', { name: 'Rekord i ri' })).not.toBeInTheDocument()
    language.set('en')
    await waitFor(() => expect(screen.getByRole('region', { name: 'Heaviest weight' })).toHaveTextContent('Heaviest weight for 30 reps: 75 kg'))
    // Butonat rrinë ngjitur poshtë, që kartat e vona të mos i shtyjnë jashtë ekranit.
    const footer = screen.getByRole('button', { name: 'Done' }).parentElement!
    expect(footer).toHaveClass('sticky', 'bottom-0', 'bg-background')
  })
})

describe('sa lexohen peshat (V217)', () => {
  it('korniza, ushtrimi dhe vendi i numrit dalin; vetëm pesha dhe "Ruaj setin" presin', async () => {
    await atPhaseOneWeekTwo()
    let release = () => {}
    gate.wait = new Promise<void>((resolve) => (release = resolve))
    await renderApp()
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mbrapa' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj setin' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Rrit peshën me/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^Shkruaj peshën/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Shkruaj peshën')).not.toBeInTheDocument()
    release()
    expect(await setGroup('Seti 1: 62,5 kg, 9 përsëritje')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj setin' })).toBeEnabled()
  })
})
