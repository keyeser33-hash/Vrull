import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// "Ndrysho ushtrimin" te seanca me "Vetëm sot" (V111, SPEC §0.3k): alternativat për të njëjtin muskul, ushtrimi
// në ekran ndryshon vetëm për këtë seancë, me etiketën "Vetëm sot", dhe "Kthe ushtrimin e programit" e zhbën.
// Store i vërtetë mbi IndexedDB në memorie, me orë të fiksuar; asnjë kërkesë rrjeti. Skedar më vete nga
// session.test.tsx, që punët paralele te seanca të mos përplasen.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-swap-${crypto.randomUUID()}`)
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

// Leximi i peshave mbahet, që prova të shohë çastin mes ndërrimit dhe peshës së re (V197).
const weightsGate = vi.hoisted(() => ({ wait: null as Promise<void> | null }))
vi.mock('@/data/week-weights', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/data/week-weights')>()
  return {
    ...real,
    workoutWeights: async (...args: Parameters<typeof real.workoutWeights>) => {
      await weightsGate.wait
      return real.workoutWeights(...args)
    },
  }
})

const fetchSpy = vi.spyOn(globalThis, 'fetch')

async function reset() {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { startWorkout } = await import('@/data/training')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.store.now())
  await startWorkout(data.store)
}

async function renderSession(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />)
}

/** Ruan të gjitha setet e slotit të parë (60 kg × 8); me `technique`, seti i fundit pret segmentin. */
async function finishFirstSlot(technique?: 'rest_pause') {
  const { trainingSnapshot, saveSet } = await import('@/data/training')
  const snapshot = (await trainingSnapshot(data.store))!
  const slot = snapshot.plan.slots[0]
  for (let setNumber = 1; setNumber <= slot.sets; setNumber++) {
    await saveSet(data.store, { sessionId: snapshot.session!.id, slot, setNumber, weightKg: 60, reps: 8, technique: setNumber === slot.sets ? technique : undefined })
  }
  const nameOf = (index: number) => snapshot.exercises[snapshot.plan.slots[index].exerciseId].name
  return { slot, first: nameOf(0), second: nameOf(1), exerciseId: slot.exerciseId }
}

const LIST = { list: /^Ushtrimet e seancës/, listTitle: 'Ushtrimet e sotme', change: 'Ndrysho ushtrimin' }
const pickFirst = async (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) => {
  const region = within(sheet).getByRole('region', { name: 'Alternativa për të njëjtin muskul' })
  const [choice] = await within(region).findAllByRole('button')
  await user.click(choice)
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ndrysho ushtrimin' })).not.toBeInTheDocument())
}
const loggedExercises = async () => [...new Set((await data.db.set_logs.toArray()).map((row) => row.exercise_id))]

/** Lista e ushtrimeve → "Ndrysho ushtrimin": fleta e ndërrimit. */
async function openChange(user: ReturnType<typeof userEvent.setup>, texts: { list: RegExp; listTitle: string; change: string }) {
  await user.click(screen.getByRole('button', { name: texts.list }))
  const list = screen.getByRole('dialog', { name: texts.listTitle })
  await user.click(within(list).getByRole('button', { name: texts.change }))
  return screen.getByRole('dialog', { name: texts.change })
}

/** Plani i programit, pa ndërrimet e sotme: ushtrimi i parë i stërvitjes së radhës. */
async function programFirst() {
  const { programView } = await import('@/data/training')
  const view = (await programView(data.store))!
  const { blockId, week, dayId } = view.pointer
  return view.exercises[view.plan(blockId, week, dayId).slots[0].exerciseId].name
}

describe('"Vetëm sot" te seanca (V111)', () => {
  beforeEach(reset)
  afterEach(() => {
    language.set('sq')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('zgjedh "Vetëm sot" nga alternativat: ushtrimi në ekran ndryshon me etiketën; "Kthe ushtrimin e programit" e zhbën', async () => {
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    const texts = { list: /^Ushtrimet e seancës/, listTitle: 'Ushtrimet e sotme', change: 'Ndrysho ushtrimin' }

    let sheet = await openChange(user, texts)
    const scope = within(sheet).getByRole('group', { name: 'Sa vlen ndërrimi' })
    expect(within(scope).getByRole('button', { name: 'Vetëm sot' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(scope).getByRole('button', { name: 'Për gjithë fazën' })).toHaveAttribute('aria-pressed', 'false')
    expect(sheet).toHaveTextContent('Zëvendëson Bench Press vetëm në këtë seancë. Programi nuk ndryshon.')
    // Alternativat dalin para kërkimit; ushtrimet e tjera të seancës nuk janë aty.
    const choices = within(sheet).getByRole('region', { name: 'Alternativa për të njëjtin muskul' })
    const dumbbell = await within(choices).findByRole('button', { name: /^Dumbbell Bench Press/ })
    expect(within(choices).getAllByRole('button').length).toBeLessThanOrEqual(6)
    expect(within(choices).queryByRole('button', { name: /^Incline Bench Press/ })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /^Kthe ushtrimin e programit/ })).not.toBeInTheDocument()
    await user.click(dumbbell)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dumbbell Bench Press' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ndrysho ushtrimin' })).not.toBeInTheDocument())
    expect(screen.getByText('Vetëm sot')).toBeInTheDocument()
    // Pa histori: ushtrimi i ri vjen me një peshë nisjeje (V212).
    expect(await screen.findByText(/^Pesha e nisjes, nga /)).toBeInTheDocument()
    expect(await programFirst()).toBe('Bench Press')

    sheet = await openChange(user, texts)
    expect(sheet).toHaveTextContent('Zëvendëson Dumbbell Bench Press vetëm në këtë seancë.')
    await user.click(within(sheet).getByRole('button', { name: 'Kthe ushtrimin e programit: Bench Press' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ndrysho ushtrimin' })).not.toBeInTheDocument())
    expect(screen.queryByText('Vetëm sot')).not.toBeInTheDocument()
  })

  it('ushtrimi i zgjedhur "Vetëm sot" ekziston te tabela exercises para setit të parë (V144)', async () => {
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    const sheet = await openChange(user, { list: /^Ushtrimet e seancës/, listTitle: 'Ushtrimet e sotme', change: 'Ndrysho ushtrimin' })
    await user.click(await within(within(sheet).getByRole('region', { name: 'Alternativa për të njëjtin muskul' })).findByRole('button', { name: /^Dumbbell Bench Press/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dumbbell Bench Press' })).toBeInTheDocument()
    const rows = await data.db.exercises.toArray()
    const chosen = rows.filter((row) => row.name === 'Dumbbell Bench Press' && !row.deleted_at)
    expect(chosen).toHaveLength(1)
    const { trainingSnapshot, saveSet } = await import('@/data/training')
    const snapshot = (await trainingSnapshot(data.store))!
    const slot = snapshot.plan.slots[0]
    expect(slot.exerciseId).toBe(chosen[0].id)
    await saveSet(data.store, { sessionId: snapshot.session!.id, slot, setNumber: 1, weightKg: 20, reps: 10 })
    const [log] = await data.db.set_logs.toArray()
    expect(rows.some((row) => row.id === log.exercise_id)).toBe(true)
  })

  it('"Për gjithë fazën" ndryshon programin, pa etiketën; edhe anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    const texts = { list: /^Session exercises/, listTitle: 'Today’s exercises', change: 'Change exercise' }

    let sheet = await openChange(user, texts)
    expect(within(within(sheet).getByRole('group', { name: 'How long the change lasts' })).getByRole('button', { name: 'Just today' })).toHaveAttribute('aria-pressed', 'true')
    expect(sheet).toHaveTextContent('Replaces Bench Press in this session only. The programme stays the same.')
    const choices = within(sheet).getByRole('region', { name: 'Alternatives for the same muscle' })
    await user.click(await within(choices).findByRole('button', { name: /^Dumbbell Bench Press/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dumbbell Bench Press' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: texts.change })).not.toBeInTheDocument())
    expect(screen.getByText('Just today')).toBeInTheDocument()

    sheet = await openChange(user, texts)
    expect(within(sheet).getByRole('button', { name: 'Back to the programme exercise: Bench Press' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'For the whole phase' }))
    expect(sheet).toHaveTextContent('Replaces Bench Press in Week 0.')
    await user.click(await within(within(sheet).getByRole('region', { name: 'Alternatives for the same muscle' })).findByRole('button', { name: /^Dumbbell Flyes/ }))
    // Ushtrimi i bibliotekës që programi e ka tashmë (Dumbbell Flye) ripërdoret, që historia të mbetet bashkë.
    expect(await screen.findByRole('heading', { level: 1, name: 'Dumbbell Flye' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Just today')).not.toBeInTheDocument())
    expect(await programFirst()).toBe('Dumbbell Flye')
  })
})

describe('"Ndrysho" te lista ndërron ushtrimin e rreshtit (V197)', () => {
  beforeEach(reset)
  afterEach(() => {
    weightsGate.wait = null
    language.set('sq')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('nga një ushtrim i bërë në ekran: ndërrohet ai i rreshtit, dhe setet e bëra mbajnë emrin e tyre', async () => {
    const { first, second, exerciseId } = await finishFirstSlot()
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('heading', { level: 1, name: second })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: LIST.list }))
    await user.click(within(screen.getByRole('dialog', { name: LIST.listTitle })).getByText(first))
    expect(await screen.findByRole('heading', { level: 1, name: first })).toBeInTheDocument()

    const sheet = await openChange(user, LIST)
    expect(sheet).toHaveTextContent(`Zëvendëson ${second} vetëm në këtë seancë.`)
    await pickFirst(user, sheet)
    await waitFor(() => expect(screen.getByText('Vetëm sot')).toBeInTheDocument())
    expect(screen.queryByRole('heading', { level: 1, name: first })).not.toBeInTheDocument()
    expect(await loggedExercises()).toEqual([exerciseId])
  })

  it('me segmentin e fundit në pritje: ndërrohet rreshti i listës, jo ushtrimi i segmentit', async () => {
    const { first, second, exerciseId } = await finishFirstSlot('rest_pause')
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('heading', { level: 1, name: first })).toBeInTheDocument()
    const sheet = await openChange(user, LIST)
    expect(sheet).toHaveTextContent(`Zëvendëson ${second} vetëm në këtë seancë.`)
    await pickFirst(user, sheet)
    expect(screen.getByRole('heading', { level: 1, name: first })).toBeInTheDocument()
    expect(await loggedExercises()).toEqual([exerciseId])
  })

  it('një adresë me slotin e një ushtrimi të bërë nuk hap fletë', async () => {
    const { slot, second } = await finishFirstSlot()
    await renderSession(`/seanca?ndrysho=${slot.slotId}`)
    expect(await screen.findByRole('heading', { level: 1, name: second })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('pas ndërrimit pesha e ushtrimit të mëparshëm nuk del për të riun, derisa të vijë e tija', async () => {
    const { changeWeekWeight } = await import('@/data/week-weights')
    const { trainingSnapshot } = await import('@/data/training')
    const { plan } = (await trainingSnapshot(data.store))!
    await changeWeekWeight(data.store, { blockId: plan.blockId, week: plan.week }, plan.slots[0].slotId, 60)
    const user = userEvent.setup()
    await renderSession()
    expect(await screen.findByRole('group', { name: /^Seti 1: 60 kg/ })).toBeInTheDocument()
    let release = () => {}
    weightsGate.wait = new Promise<void>((resolve) => (release = resolve))
    await pickFirst(user, await openChange(user, LIST))
    expect(await screen.findByText('Vetëm sot')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^Seti 1: 0 kg/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj setin' })).toBeDisabled()
    release()
  })
})
