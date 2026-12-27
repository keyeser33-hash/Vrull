import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// V251 te ekranet: "Anulo stërvitjen", "Kapërce" deri te seti i parë, ushtrimi i ndërruar në mes, pas mesnate.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, clock: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-truth-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((data.clock += 1000)) })
  data.store = store
  data.db = db
  return {
    store,
    useAppUpdate: () => ({ status: 'idle' }),
    updater: {},
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const at = (day: number, hours: number, minutes = 0) => {
  const date = new Date(2026, 11, day, hours, minutes)
  data.clock = date.getTime()
  vi.setSystemTime(date)
}

async function reset() {
  at(7, 18)
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.store.now())
}

async function render_(path: string) {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

async function start() {
  const { startWorkout } = await import('@/data/training')
  return startWorkout(data.store)
}

async function logSet(sessionId: string, setNumber = 1) {
  const { saveSet, trainingSnapshot } = await import('@/data/training')
  const [slot] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId, slot, setNumber, weightKg: 60, reps: 8 })
}

beforeAll(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterAll(() => vi.useRealTimers())
beforeEach(reset)
afterEach(async () => {
  await act(() => language.set('sq'))
})

it.each([
  ['sq', /^Ushtrimet e seancës/, 'Ushtrimet e sotme', 'Anulo stërvitjen', /^Fillo stërvitjen/, 'Mbyll stërvitjen'],
  ['en', /^Session exercises/, 'Today’s exercises', 'Cancel workout', /^Start your first workout/, 'Finish workout'],
] as const)('%s: pa asnjë set lista ofron anulimin, jo mbylljen; Sot e lë stërvitjen e radhës', async (lang, list, title, cancel, begin, finish) => {
  const user = userEvent.setup()
  await act(() => language.set(lang))
  const id = await start()
  const router = await render_('/seanca')
  await user.click(await screen.findByRole('button', { name: list }))
  const sheet = screen.getByRole('dialog', { name: title })
  expect(within(sheet).queryByRole('button', { name: finish })).not.toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: cancel }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(await screen.findByRole('button', { name: begin })).toBeInTheDocument()
  // Treguesi nuk lëvizi: karta është ende ajo e Stërvitjes 1 dhe asnjë kapërcim.
  expect((await data.store.all('program_state'))[0].week).toBe(1)
  const row = (await data.store.get('workout_sessions', id))!
  expect(row.status).toBe('in_progress')
  expect(row.ended_at).not.toBeNull()
})

it('"Kontrollo setet" pa asnjë set ofron anulimin', async () => {
  await start()
  await render_('/seanca?kontrollo=1')
  expect(await screen.findByRole('button', { name: 'Anulo stërvitjen' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Mbyll stërvitjen' })).not.toBeInTheDocument()
})

it.each([
  ['sq', 'Kapërce këtë stërvitje', 'Vazhdo stërvitjen'],
  ['en', 'Skip this workout', 'Continue workout'],
] as const)('%s: Sot e mban "Kapërce" deri te seti i parë', async (lang, skip, resume) => {
  await act(() => language.set(lang))
  const id = await start()
  await render_('/')
  expect(await screen.findByRole('link', { name: resume }).catch(() => screen.findByRole('button', { name: resume }))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: skip })).toBeInTheDocument()
  await act(() => logSet(id))
  await waitFor(() => expect(screen.queryByRole('button', { name: skip })).not.toBeInTheDocument())
})

it('pas një ndërrimi në mes, seti i bërë mbetet nën emrin e ushtrimit me të cilin u bë', async () => {
  const user = userEvent.setup()
  const id = await start()
  await logSet(id)
  const { swapExerciseToday, trainingSnapshot, saveSet } = await import('@/data/training')
  const { loadLibrary } = await import('@/program/library')
  const before = (await trainingSnapshot(data.store))!
  const [slot] = before.plan.slots
  const old = before.exercises[slot.exerciseId].name
  const library = (await loadLibrary()).find((entry) => entry.name === 'Dumbbell Bench Press')!
  const exerciseId = await swapExerciseToday(data.store, { sessionId: id, workout: `${before.plan.blockId}|${before.plan.week}|${before.plan.dayId}`, slotId: slot.slotId, library })
  await saveSet(data.store, { sessionId: id, slot: { ...slot, exerciseId }, setNumber: 2, weightKg: 22, reps: 8 })

  await render_('/seanca?kontrollo=1')
  const earlier = await screen.findByRole('region', { name: old })
  const current = screen.getByRole('region', { name: 'Dumbbell Bench Press' })
  expect(within(earlier).getByRole('button', { name: /^Seti 1: / })).toBeInTheDocument()
  expect(within(current).queryByRole('button', { name: /^Seti 1: / })).not.toBeInTheDocument()
  expect(within(current).getByRole('button', { name: /^Seti 2: / })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: '2 ushtrime' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Kthehu te seanca' }))
  await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
  const sheet = screen.getByRole('dialog', { name: 'Ushtrimet e sotme' })
  expect(within(sheet).getByText(old)).toBeInTheDocument()
  expect(within(sheet).getByText('60 kg · 8')).toBeInTheDocument()
})

it.each([
  ['sq', 'E bërë dje', /Stërvitja, 23:50/],
  ['en', 'Done yesterday', /Workout, 23:50/],
] as const)('%s: stërvitja e mbyllur pas mesnate mbetet te Sot', async (lang, caption, point) => {
  await act(() => language.set(lang))
  at(7, 23, 50)
  const id = await start()
  await logSet(id)
  at(8, 0, 46)
  const { finishWorkout } = await import('@/data/training')
  await finishWorkout(data.store, id)
  await render_('/')
  expect(await screen.findByText(caption)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: point })).toBeInTheDocument()
})

it.each([
  ['sq', /Stërvitja, /],
  ['en', /Workout, /],
] as const)('%s: stërvitja e nisur pas mesnate ka pikën në vijën e ditës, e hapur dhe e mbyllur', async (lang, point) => {
  await act(() => language.set(lang))
  at(8, 0, 10)
  const id = await start()
  await logSet(id)
  await render_('/')
  expect(await screen.findByRole('button', { name: point })).toBeInTheDocument()
  const { finishWorkout } = await import('@/data/training')
  await act(() => finishWorkout(data.store, id))
  await waitFor(() => expect(screen.getByRole('button', { name: point }).textContent).toContain('00:10'))
})

it('me lb: ndryshimi i përsëritjeve nuk e prek peshën (V251a)', async () => {
  const user = userEvent.setup()
  const { weightUnit } = await import('@/lib/weight-unit')
  const { saveSet, trainingSnapshot } = await import('@/data/training')
  const id = await start()
  const snapshot = (await trainingSnapshot(data.store))!
  const [slot] = snapshot.plan.slots
  await saveSet(data.store, { sessionId: id, slot, setNumber: 1, weightKg: 62.5, reps: 8 })
  act(() => weightUnit.set('lb'))
  try {
    await render_('/programi/shenoje')
    const [row, ...others] = await screen.findAllByRole('listitem')
    for (const other of others) await user.click(within(other).getByRole('checkbox'))
    const reps = within(row).getByRole('textbox', { name: `Përsëritjet, ${snapshot.exercises[slot.exerciseId].name}` })
    await user.clear(reps)
    await user.type(reps, '7')
    await user.click(screen.getByRole('button', { name: /^Ruaj/ }))
    await waitFor(async () => expect((await data.store.get('workout_sessions', id))!.status).toBe('completed'))
    const set = (await data.store.where('set_logs', 'session_id', id)).find((entry) => Number(entry.set_number) === 1 && entry.slot_id === slot.slotId)!
    expect(set).toMatchObject({ weight_kg: 62.5, reps: 7 })
  } finally {
    act(() => weightUnit.set('kg'))
  }
})
