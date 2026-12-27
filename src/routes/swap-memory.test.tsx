import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ndërrimi që mbahet mend dhe "Mos e propozo" te ekranet (V243): zëvendësuesi i herës së fundit i pari,
// "Mbaje për gjithë fazën?" te ndërrimi i dytë, dhe butoni te faqja e ushtrimit me shenjën te Biblioteka.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`swap-memory-ui-${crypto.randomUUID()}`)
  // E hënë 07.12.2026, 18:00; ora ecën një sekondë me çdo lexim.
  let clock = new Date(2026, 11, 7, 18, 0).getTime()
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
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.store.now())
}

/** Një seancë e mëparshme me Dumbbell Bench Press te sloti i parë, pastaj e njëjta ditë me të njëjtin ndërrim. */
async function swappedBefore() {
  const { exerciseFromLibrary, finishWorkout, saveSet, skipWorkout, startWorkout, swapExerciseToday, trainingSnapshot } = await import('@/data/training')
  const { loadLibrary } = await import('@/program/library')
  const { workoutKey } = await import('@/data/lighter-day')
  const { store } = data
  const dumbbell = await exerciseFromLibrary(store, (await loadLibrary()).find((entry) => entry.id === 'Dumbbell_Bench_Press')!)
  const first = await startWorkout(store)
  const before = (await trainingSnapshot(store))!
  const slot = before.plan.slots[0]
  await swapExerciseToday(store, { sessionId: first, workout: workoutKey(before.pointer), slotId: slot.slotId, exerciseId: dumbbell })
  await saveSet(store, { sessionId: first, slot: { ...slot, exerciseId: dumbbell }, setNumber: 1, weightKg: 30, reps: 10 })
  await finishWorkout(store, first)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  const second = await startWorkout(store)
  const snapshot = (await trainingSnapshot(store))!
  const change = { sessionId: second, workout: workoutKey(snapshot.pointer), slotId: slot.slotId }
  return { dumbbell, slot, change, swap: () => swapExerciseToday(store, { ...change, exerciseId: dumbbell }) }
}

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('ndërrimi që mbahet mend', () => {
  beforeEach(reset)
  afterEach(() => language.set('sq'))

  it('te "Ndrysho ushtrimin" zëvendësuesi i herës së fundit del i pari, me peshën dhe datën, një herë', async () => {
    await swappedBefore()
    const user = userEvent.setup()
    await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Ushtrimet e sotme' })).getByRole('button', { name: 'Ndrysho ushtrimin' }))
    const region = within(screen.getByRole('dialog', { name: 'Ndrysho ushtrimin' })).getByRole('region', { name: 'Alternativa për të njëjtin muskul' })
    const choices = await within(region).findAllByRole('button')
    expect(choices[0]).toHaveTextContent(/^Dumbbell Bench PressHerën e fundit: 30\skg · 7 dhjetor$/)
    expect(within(region).getAllByText('Dumbbell Bench Press')).toHaveLength(1)
  })

  it('ndërrimi i dytë pyet "Mbaje për gjithë fazën?"; "Jo" mbahet mend', async () => {
    const { swap, slot, dumbbell } = await swappedBefore()
    await swap()
    const user = userEvent.setup()
    await renderApp()
    const question = await screen.findByRole('region', { name: 'Mbaje për gjithë fazën?' })
    expect(question).toHaveTextContent('Dumbbell Bench Press po zë sërish vendin e Bench Press.')
    await user.click(within(question).getByRole('button', { name: 'Jo' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Mbaje për gjithë fazën?' })).toBeNull())
    const reminders = (await data.store.all('user_settings'))[0].reminders as { swap_keep: Record<string, string> }
    expect(reminders.swap_keep[`${slot.slotId}:${dumbbell}`]).toBe('no')
    const { trainingSnapshot } = await import('@/data/training')
    expect(Object.keys((await trainingSnapshot(data.store))!.swaps)).toEqual([slot.slotId])
  })

  it('"Po" e bën ndërrimin për gjithë fazën: pa etiketën "Vetëm sot" dhe pa pyetje', async () => {
    const { swap, dumbbell, slot } = await swappedBefore()
    await swap()
    const user = userEvent.setup()
    await renderApp()
    const question = await screen.findByRole('region', { name: 'Mbaje për gjithë fazën?' })
    await user.click(within(question).getByRole('button', { name: 'Po, mbaje' }))
    await waitFor(() => expect(screen.queryByText('Vetëm sot')).toBeNull())
    expect(screen.queryByRole('region', { name: 'Mbaje për gjithë fazën?' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Dumbbell Bench Press' })).toBeInTheDocument()
    const { trainingSnapshot } = await import('@/data/training')
    const snapshot = (await trainingSnapshot(data.store))!
    expect(snapshot.swaps).toEqual({})
    expect(snapshot.plan.slots.find((entry) => entry.slotId === slot.slotId)!.exerciseId).toBe(dumbbell)
  })

  it('në anglisht', async () => {
    const { swap } = await swappedBefore()
    await swap()
    language.set('en')
    await renderApp()
    const question = await screen.findByRole('region', { name: 'Keep it for the whole phase?' })
    expect(within(question).getByRole('button', { name: 'Yes, keep it' })).toBeInTheDocument()
    expect(question).toHaveTextContent('Dumbbell Bench Press is standing in for Bench Press again.')
  })
})

describe('Mos e propozo', () => {
  beforeEach(reset)
  afterEach(() => language.set('sq'))

  it('faqja e ushtrimit e heq dhe e kthen; Biblioteka e shënon dhe e gjen ende', async () => {
    const user = userEvent.setup()
    const router = await renderApp('/ushtrimi/Dumbbell_Flyes')
    await user.click(await screen.findByRole('button', { name: 'Mos e propozo' }))
    expect(await screen.findByRole('button', { name: 'Propozoje përsëri' })).toBeInTheDocument()
    expect(screen.getByText('Nuk propozohet që nga 7 dhjetor.')).toBeInTheDocument()

    await router.navigate('/programi/biblioteka?kerko=dumbbell+flyes')
    expect(await screen.findByRole('link', { name: /^Dumbbell Flye.*Nuk propozohet$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nuk propozohen · 1' }))
    expect(screen.getAllByRole('link', { name: /Nuk propozohet$/ })).toHaveLength(1)

    await router.navigate('/ushtrimi/Dumbbell_Flyes')
    await user.click(await screen.findByRole('button', { name: 'Propozoje përsëri' }))
    expect(await screen.findByRole('button', { name: 'Mos e propozo' })).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderApp('/ushtrimi/Dumbbell_Flyes')
    await user.click(await screen.findByRole('button', { name: "Don't suggest" }))
    expect(await screen.findByText('Not suggested since 7 December.')).toBeInTheDocument()
  })
})
