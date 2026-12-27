import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ngrohja te seanca (V156): rreshti "Ngrohja · 3 sete" para setit të parë të ushtrimit të parë të rëndë,
// fleta me 40/60/80 % dhe disqet për anë, shenjat vetëm në telefon, dhe rreshti ikën pas setit të parë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-warmup-${crypto.randomUUID()}`)
  // Ora e fiksuar (e hëna 9 nëntor, 12:00), si te seanca më e lehtë: dita e ushqimit nuk ndërrohet gjatë provës.
  let clock = new Date(2026, 10, 9, 12, 0, 0).getTime()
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

async function reset() {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
}

/** Faza 1 · Java 2 · Stërvitja 1: Bench Press 62,5 kg × 9 në setin e parë, me seancën të hapur. */
async function benchSession() {
  const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  const { store } = data
  for (let day = 0; day < 4; day++) await skipWorkout(store)
  const java1 = await startWorkout(store)
  const snapshot = (await trainingSnapshot(store))!
  const bench = snapshot.plan.slots.find((slot) => snapshot.exercises[slot.exerciseId].name === 'Bench Press')!
  for (const [setNumber, reps] of [[1, 13], [2, 12], [3, 11], [4, 10]]) await saveSet(store, { sessionId: java1, slot: bench, setNumber, weightKg: 60, reps })
  await finishWorkout(store, java1)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  return { sessionId: await startWorkout(store) }
}

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  const view = render(<RouterProvider router={router} />)
  return { router, view }
}

const row = (name: RegExp | string) => screen.findByRole('button', { name })
/** Teksti i një rreshti të fletës: pesha, pastaj përqindja dhe disqet; hapësira që nuk thyhet si e zakonshme. */
const text = (box: HTMLElement) => Array.from(box.querySelectorAll('span:not([aria-hidden]) > span'), (part) => part.textContent?.replace(/\u00a0/g, ' ')).join(' ')

describe('ngrohja te seanca', () => {
  beforeEach(reset)
  afterEach(() => language.set('sq'))

  it('rreshti tregon tre setet, fleta i shënon si të bëra pa ruajtur asnjë set, dhe shenjat mbeten në telefon', async () => {
    const { sessionId } = await benchSession()
    const user = userEvent.setup()
    const { router, view } = await renderApp()

    expect(await screen.findByRole('group', { name: 'Seti 1: 62,5 kg, 9 përsëritje' })).toBeInTheDocument()
    // 62,5 × 0,4 = 25 · × 0,6 = 37,5 · × 0,8 = 50, me shufrën 20 kg.
    const first = await row(/^Ngrohja · 3 sete/)
    expect(first).toHaveTextContent(/^Ngrohja · 3 sete\s*25 × 8 · 37,5 × 5 · 50 × 3$/)
    await user.click(first)
    await waitFor(() => expect(router.state.location.search).toBe('?ngrohja=1'))
    const sheet = screen.getByRole('dialog', { name: 'Ngrohja' })
    expect(sheet).toHaveAccessibleDescription('Para setit të punës: 62,5\u00a0kg · shufra 20\u00a0kg')
    const boxes = within(sheet).getAllByRole('checkbox')
    expect(boxes.map(text)).toEqual(['25 kg × 8 40% · Për anë: 2,5', '37,5 kg × 5 60% · Për anë: 5 + 2,5 + 1,25', '50 kg × 3 80% · Për anë: 15'])
    expect(within(sheet).getByText('Pushim i shkurtër mes tyre. Ngrohja nuk ruhet si set dhe nuk hyn te rekordet.')).toBeInTheDocument()

    await user.click(boxes[0])
    expect(boxes[0]).toHaveAttribute('aria-checked', 'true')
    expect(boxes[1]).toHaveAttribute('aria-checked', 'false')
    await user.click(within(sheet).getByRole('button', { name: 'Te seti i punës' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ngrohja' })).toBeNull())
    expect(await row(/^Ngrohja · 1 nga 3/)).toHaveTextContent(/25 × 8 · 37,5 × 5 · 50 × 3$/)
    // Ngrohja nuk ruhet si set.
    expect(await data.store.where('set_logs', 'session_id', sessionId)).toEqual([])

    // Shenjat mbeten kur ekrani hapet përsëri.
    view.unmount()
    await renderApp()
    await user.click(await row(/^Ngrohja · 1 nga 3/))
    const again = within(screen.getByRole('dialog', { name: 'Ngrohja' })).getAllByRole('checkbox')
    expect(again.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
    // Dy prekje në të njëjtën kohë: të dyja mbeten.
    act(() => {
      again[1].click()
      again[2].click()
    })
    expect(again.map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true'])
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))
    expect(await row(/^Ngrohja u bë/)).toBeInTheDocument()
  })

  it('ikën pasi ruhet seti i parë i punës, dhe nuk del te setet e tjera', async () => {
    await benchSession()
    const user = userEvent.setup()
    await renderApp()
    await row(/^Ngrohja · 3 sete/)
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await screen.findByRole('timer')
    await user.click(screen.getByRole('button', { name: 'Kapërce' }))
    expect(await screen.findByRole('group', { name: /^Seti 2:/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Ngrohja/ })).toBeNull()
  })

  it('një lëvizje e përbërë me muskul të ftohtë merr dy sete (60% dhe 80%); me muskul të ngrohtë asnjë (V245)', async () => {
    const { sessionId } = await benchSession()
    const { saveSet, trainingSnapshot, exerciseFromLibrary, swapExerciseToday } = await import('@/data/training')
    const { loadLibrary } = await import('@/program/library')
    const { workoutKey } = await import('@/data/lighter-day')
    const snapshot = (await trainingSnapshot(data.store))!
    const [bench, incline] = snapshot.plan.slots
    for (let setNumber = 1; setNumber <= bench.sets; setNumber++) await saveSet(data.store, { sessionId, slot: bench, setNumber, weightKg: 60, reps: 9 })
    // Gjoksi është i ngrohtë pas bench-it: Incline Bench Press pa ngrohje.
    await renderApp()
    expect(await screen.findByRole('heading', { level: 1, name: snapshot.exercises[incline.exerciseId].name })).toBeInTheDocument()
    await screen.findByRole('group', { name: /^Seti 1:/ })
    expect(screen.queryByRole('button', { name: /^Ngrohja/ })).toBeNull()
    // Me një squat në vend të tij, kuadricepsi është i ftohtë.
    const squat = await exerciseFromLibrary(data.store, (await loadLibrary()).find((entry) => entry.id === 'Barbell_Squat')!)
    await swapExerciseToday(data.store, { sessionId, workout: workoutKey(snapshot.pointer), slotId: incline.slotId, exerciseId: squat })
    // Pa histori pesha e nisjes është nën 30 kg: me dy hapa arrin 30 kg.
    const user = userEvent.setup()
    await screen.findByRole('heading', { level: 1, name: 'Squat' })
    await user.click(await screen.findByRole('button', { name: /^Rrit peshën/ }))
    await user.click(screen.getByRole('button', { name: /^Rrit peshën/ }))
    expect(await row(/^Ngrohja · 2 sete/)).toBeInTheDocument()
  })

  it('anëtari i dytë i një superset-i me muskul të ftohtë e merr ngrohjen pas setit të parë të të parit (V245)', async () => {
    const { sessionId } = await benchSession()
    const { saveSet, trainingSnapshot, exerciseFromLibrary, swapExerciseToday } = await import('@/data/training')
    const { linkSlotToPrevious } = await import('@/data/program-editor')
    const { loadLibrary } = await import('@/program/library')
    const { workoutKey } = await import('@/data/lighter-day')
    const snapshot = (await trainingSnapshot(data.store))!
    const [bench, incline] = snapshot.plan.slots
    await linkSlotToPrevious(data.store, incline.slotId)
    const squat = await exerciseFromLibrary(data.store, (await loadLibrary()).find((entry) => entry.id === 'Barbell_Squat')!)
    await swapExerciseToday(data.store, { sessionId, workout: workoutKey(snapshot.pointer), slotId: incline.slotId, exerciseId: squat })
    await saveSet(data.store, { sessionId, slot: bench, setNumber: 1, weightKg: 60, reps: 9 })
    const user = userEvent.setup()
    await renderApp()
    await screen.findByRole('heading', { level: 1, name: 'Squat' })
    await user.click(await screen.findByRole('button', { name: /^Rrit peshën/ }))
    await user.click(screen.getByRole('button', { name: /^Rrit peshën/ }))
    expect(await row(/^Ngrohja · 2 sete/)).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    await benchSession()
    language.set('en')
    const user = userEvent.setup()
    await renderApp()
    const first = await row(/^Warm-up · 3 sets/)
    expect(first).toHaveTextContent(/25 × 8 · 37.5 × 5 · 50 × 3$/)
    await user.click(first)
    const sheet = screen.getByRole('dialog', { name: 'Warm-up' })
    expect(sheet).toHaveAccessibleDescription('Before your working set: 62.5\u00a0kg · 20\u00a0kg bar')
    expect(within(sheet).getAllByRole('checkbox').map(text)).toEqual(['25 kg × 8 40% · Each side: 2.5', '37.5 kg × 5 60% · Each side: 5 + 2.5 + 1.25', '50 kg × 3 80% · Each side: 15'])
    await user.click(within(sheet).getAllByRole('checkbox')[0])
    await user.click(within(sheet).getByRole('button', { name: 'Back to the working set' }))
    expect(await row(/^Warm-up · 1 of 3/)).toBeInTheDocument()
  })
})

describe('ngrohja me hapa te seanca (V229)', () => {
  beforeEach(reset)

  it('rreshti mbi setet e ngrohjes çon te /ngrohja me seancën, dhe ikën pas setit të parë të ruajtur', async () => {
    const { sessionId } = await benchSession()
    const user = userEvent.setup()
    const { router } = await renderApp()
    const link = await screen.findByRole('link', { name: /^Ngrohja me hapa · \d min/ })
    expect(link).toHaveAttribute('href', `/ngrohja?seanca=${sessionId}`)
    const warm = await row(/^Ngrohja · 3 sete/)
    expect(link.compareDocumentPosition(warm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Një kartë me rreshtin e ngrohjes, 44 px dhe pa hapësirë mes tyre: në 390 × 844 butonat e peshës mbeten mbi "Ruaj setin".
    expect(link).toHaveClass('min-h-touch', '-mb-3', 'rounded-b-none')
    expect(link).not.toHaveClass('min-h-row')
    expect(warm).toHaveClass('rounded-t-none')
    await user.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/ngrohja'))
    expect(await screen.findByText(/^Para stërvitjes/)).toBeInTheDocument()
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', { name: 'Ruaj setin' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Ngrohja me hapa/ })).toBeNull())
  })
})
