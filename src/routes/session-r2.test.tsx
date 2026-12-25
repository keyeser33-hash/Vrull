import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ndreqjet e rishikimit të Valës 24 (R2): kronometri pas ndreqjes dhe "Zhbëj", seti i dytë pas ndreqjes së të parit,
// segmenti te superset-i, rreshti i peshës në pushim, setet me kohë që ndreqen dhe mbyllja. Ora është e rreme (`Date`).
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, time: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-r2-${crypto.randomUUID()}`)
  let clock = 0
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(data.time + ++clock * 1000) })
  data.store = store
  data.db = db
  return {
    store,
    useAppUpdate: () => ({ status: 'idle' }),
    updater: {},
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const scroll = vi.fn()

function pass(seconds: number) {
  act(() => {
    data.time += seconds * 1000
    vi.setSystemTime(data.time)
  })
}

async function reset(sex: 'male' | null = null) {
  vi.useFakeTimers({ toFake: ['Date'], now: (data.time = Date.parse('2026-11-10T18:00:00Z')) })
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  scroll.mockClear()
  Element.prototype.scrollIntoView = scroll
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  if (sex) await (await import('@/data/training-profile')).saveSex(data.store, sex)
}

afterEach(() => {
  cleanup()
  language.set('sq')
  vi.useRealTimers()
})

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })
const rows = async (sessionId: string) => (await data.store.where('set_logs', 'session_id', sessionId)).sort((a, b) => Number(a.set_number) - Number(b.set_number))

async function atPlank() {
  const { skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  for (let day = 0; day < 8; day++) {
    const snapshot = (await trainingSnapshot(data.store))!
    const slot = snapshot.plan.slots.find((entry) => snapshot.exercises[entry.exerciseId].name === 'Plank')
    if (slot) return { slot, sessionId: await startWorkout(data.store) }
    await skipWorkout(data.store)
  }
  throw new Error('Pa Plank')
}

async function openPlank(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Plank/ }))
  await heading('Plank')
}

async function holdFor(user: ReturnType<typeof userEvent.setup>, seconds: number) {
  await user.click(button(/^Nis · /))
  pass(5 + seconds)
  await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent(new RegExp(`^${seconds}nga`)))
  await user.click(button('Ndal'))
}

describe('kronometri (10, 12, 16)', () => {
  beforeEach(() => reset())

  it('10: ndreqja e sekondave të mbajtura nuk e ndryshon synimin: "Nga fillimi" kthen 60 s', async () => {
    await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await holdFor(user, 18)
    await user.click(button('Pesë sekonda më shumë'))
    await user.click(button('Pesë sekonda më shumë'))
    expect(screen.getByRole('timer')).toHaveTextContent('28U mbajt')
    await user.click(button('Nga fillimi'))
    expect(button(/^Nis · 60\ss$/)).toBeInTheDocument()
  })

  it('10: "Zhbëj" kthen sekondat e mbajtura, dhe synimi mbetet 60 s', async () => {
    const { sessionId } = await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await holdFor(user, 4)
    await user.click(button('Ruaj setin 1'))
    await user.click(await screen.findByRole('button', { name: /^Zhbëj/ }))
    await heading('Plank')
    expect(screen.getByRole('timer')).toHaveTextContent('4U mbajt')
    await user.click(button('Nga fillimi'))
    expect(button(/^Nis · 60\ss$/)).toBeInTheDocument()
    expect(await rows(sessionId)).toEqual([])
  })

  it('12: "Nis" e sjell numrin në pamje, edhe kur rikthehet te një mbajtje', async () => {
    await atPlank()
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    expect(scroll).not.toHaveBeenCalled()
    await user.click(button(/^Nis · /))
    expect(scroll).toHaveBeenCalledWith({ block: 'center' })
    expect(scroll.mock.contexts[0]).toBe(screen.getByRole('timer'))
    pass(20)
    await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent('15nga'))
    expect(scroll).toHaveBeenCalledTimes(1)
    cleanup()
    await renderApp()
    await heading('Plank')
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(2))
  })

  it('16: seti me kohë ndreqet te fleta me sekonda, edhe pasi ikën "Zhbëj"', async () => {
    const { sessionId, slot } = await atPlank()
    const { saveSet } = await import('@/data/training')
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: null, reps: null, seconds: 3 })
    const user = userEvent.setup()
    await renderApp()
    await openPlank(user)
    await user.click(button(/^Seti 1: 3\ss\. Prek/))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho setin 1' })
    expect(within(sheet).queryByText(/e1RM/)).not.toBeInTheDocument()
    for (let tap = 0; tap < 3; tap++) await user.click(within(sheet).getByRole('button', { name: 'Pesë sekonda më shumë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Shkruaj sekondat, 18' }))
    await user.clear(within(sheet).getByRole('textbox', { name: 'Sekondat' }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Sekondat' }), '42{Enter}')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj ndryshimin' }))
    await waitFor(async () => expect((await rows(sessionId))[0]).toMatchObject({ seconds: 42, reps: null }))
  })
})

/** Java 0, Stërvitja 1: seti 1 i Dumbbell Flye (ushtrim i ri) pas Bench dhe Incline. */
async function atFlye() {
  const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  const sessionId = await startWorkout(data.store)
  const [bench, incline, flye] = (await trainingSnapshot(data.store))!.plan.slots
  for (const slot of [bench, incline]) {
    for (let setNumber = 1; setNumber <= slot.sets; setNumber++) await saveSet(data.store, { sessionId, slot, setNumber, weightKg: 60, reps: 12 })
  }
  return { sessionId, flye }
}

describe('ushtrimi i ri (11, 15)', () => {
  beforeEach(() => reset('male'))

  async function firstFlyeSet(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByRole('group', { name: /^Seti 1: / })
    await user.click(button(/^Shkruaj peshën/))
    const keypad = await screen.findByRole('dialog', { name: 'Pesha' })
    await user.keyboard('16{Enter}')
    await waitFor(() => expect(keypad).not.toBeInTheDocument())
    for (let rep = 0; rep < 8; rep++) await user.click(button('Rrit përsëritjet'))
    await user.click(button('Ruaj setin'))
  }

  async function fixFirstSet(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /^Seti 1: .*Prek/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho setin 1' })
    for (let rep = 0; rep < 8; rep++) await user.click(within(sheet).getByRole('button', { name: 'Ul përsëritjet' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj ndryshimin' }))
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
  }

  it('11: ndreqja e setit 1 e kthen setin 2 te pesha e tij, dhe ajo ruhet', async () => {
    const { sessionId, flye } = await atFlye()
    const user = userEvent.setup()
    await renderApp()
    await firstFlyeSet(user)
    await user.click(await screen.findByRole('button', { name: 'Kapërce' }))
    await screen.findByRole('group', { name: /^Seti 2: 18 kg/ })
    await fixFirstSet(user)
    await screen.findByRole('group', { name: /^Seti 2: 16 kg/ })
    expect(screen.queryByText(/^Seti i parë doli/)).not.toBeInTheDocument()
    await user.click(button('Ruaj setin'))
    await waitFor(async () => expect((await rows(sessionId)).filter((row) => row.slot_id === flye.slotId).map((row) => Number(row.weight_kg))).toEqual([16, 16]))
  })

  it('11: pesha e shkruar vetë për setin 2 mbetet edhe kur ndreqet seti 1', async () => {
    await atFlye()
    const user = userEvent.setup()
    await renderApp()
    await firstFlyeSet(user)
    await user.click(await screen.findByRole('button', { name: 'Kapërce' }))
    await screen.findByRole('group', { name: /^Seti 2: 18 kg/ })
    await user.click(button(/^Shkruaj peshën/))
    const keypad = await screen.findByRole('dialog', { name: 'Pesha' })
    await user.keyboard('22{Enter}')
    await waitFor(() => expect(keypad).not.toBeInTheDocument())
    await fixFirstSet(user)
    expect(await screen.findByRole('group', { name: /^Seti 2: 22 kg, 12 / })).toBeInTheDocument()
  })

  it('15: te pushimi rreshti i peshës dhe "një dumbbell" vijnë para tabelës', async () => {
    await atFlye()
    const user = userEvent.setup()
    await renderApp()
    await firstFlyeSet(user)
    const note = await screen.findByText(/^Seti i parë doli i lehtë/)
    const dumbbell = screen.getByText('një dumbbell')
    const table = screen.getByRole('region', { name: 'Setet e ushtrimit' })
    for (const line of [note, dumbbell]) expect(line.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Njësia nuk del vetëm, pa numër: rreshti rri ngjitur me peshën.
    expect(screen.queryByText(/^kg · /)).not.toBeInTheDocument()
    expect(dumbbell.previousElementSibling).toHaveTextContent(/18 kg × /)
    act(() => language.set('en'))
    expect(await screen.findByText('one dumbbell')).toBeInTheDocument()
  })

  it('15: te karta e ushtrimit të ri rreshti i peshës vjen para saj', async () => {
    const { sessionId } = await atFlye()
    const { trainingSnapshot, undoSet } = await import('@/data/training')
    const incline = (await trainingSnapshot(data.store))!.plan.slots[1]
    const last = (await rows(sessionId)).find((row) => row.slot_id === incline.slotId && Number(row.set_number) === incline.sets)!
    await undoSet(data.store, last.id)
    const user = userEvent.setup()
    await renderApp()
    await screen.findByRole('group', { name: new RegExp(`^Seti ${incline.sets}: `) })
    await user.click(button('Ruaj setin'))
    expect(await screen.findByText('Ushtrim i ri')).toBeInTheDocument()
    const card = screen.getByRole('region', { name: /Flye/ })
    expect(screen.getByText(/^Pesha e nisjes, /).compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(card).getByText(/kg × .* · një dumbbell$/)).toBeInTheDocument()
    expect(screen.queryByText(/^kg · /)).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(await within(card).findByText(/kg × .* · one dumbbell$/)).toBeInTheDocument()
  })
})

/** Bench Press (seti i fundit me rest-pause) dhe Incline në superset, Java 1; setet 1–3 të të dyve janë bërë. */
async function superset() {
  const { saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  for (let day = 0; day < 4; day++) await skipWorkout(data.store)
  const [bench, incline] = (await trainingSnapshot(data.store))!.plan.slots
  // Incline merr po aq sete sa bench-i, dhe njërin e mban të hapur, që grupi të ketë ku të kalojë pas segmentit.
  await data.store.put('program_slots', { id: bench.slotId, superset_group: 1 })
  await data.store.put('program_slots', { id: incline.slotId, superset_group: 1, sets: 4 })
  const sessionId = await startWorkout(data.store)
  const [first, second] = (await trainingSnapshot(data.store))!.plan.slots
  expect(first.technique.type).toBe('rest_pause')
  expect(second.sets).toBe(4)
  for (let setNumber = 1; setNumber < first.sets; setNumber++) {
    await saveSet(data.store, { sessionId, slot: first, setNumber, weightKg: 60, reps: 12 })
    if (setNumber < second.sets) await saveSet(data.store, { sessionId, slot: second, setNumber, weightKg: 40, reps: 12 })
  }
  return { sessionId, bench: first, incline: second }
}

describe('segmenti te superset-i (13)', () => {
  beforeEach(() => reset())

  async function lastBenchSet(user: ReturnType<typeof userEvent.setup>) {
    await heading('Bench Press')
    await user.click(button('Ruaj setin'))
    expect(await screen.findByRole('button', { name: /^Ruaj segmentin( · |$)/ })).toBeInTheDocument()
    await user.click(button('Kapërce'))
    await heading('Bench Press')
    await screen.findByRole('button', { name: /^Ruaj segmentin( · |$)/ })
  }

  it('segmenti del para ushtrimit tjetër; pas ruajtjes vjen Incline pa pushim', async () => {
    const { sessionId, bench } = await superset()
    const user = userEvent.setup()
    await renderApp()
    await lastBenchSet(user)
    await user.click(button(/^Ruaj segmentin( · |$)/))
    await heading('Incline Bench Press')
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    await waitFor(async () => expect((await rows(sessionId)).find((row) => row.slot_id === bench.slotId && Number(row.set_number) === bench.sets)?.segments).toHaveLength(1))
  })

  it('"Zhbëj" i segmentit e kërkon sërish segmentin', async () => {
    await superset()
    const user = userEvent.setup()
    await renderApp()
    await lastBenchSet(user)
    await user.click(button(/^Ruaj segmentin( · |$)/))
    await heading('Incline Bench Press')
    await user.click(button(/^Zhbëj/))
    await heading('Bench Press')
    expect(screen.getByRole('button', { name: /^Ruaj segmentin( · |$)/ })).toBeInTheDocument()
  })

  it('segmenti del edhe kur ushtrimi i tij zgjidhet nga lista, me butonat e vet; "Zhbëj" dhe ruajtja mbeten', async () => {
    const { sessionId, bench } = await superset()
    const user = userEvent.setup()
    await renderApp()
    await lastBenchSet(user)
    // `pass`: ora është e rreme, dhe dy prekje pa kohë mes tyre janë një prekje e dyfishtë (V217).
    const pick = async (name: RegExp) => {
      pass(1)
      await user.click(button(/^Ushtrimet e seancës/))
      pass(1)
      const list = await screen.findByRole('dialog')
      await user.click(within(list).getByRole('button', { name }))
      await waitFor(() => expect(list).not.toBeInTheDocument())
    }
    await pick(/^Incline Dumbbell Flye/)
    await heading('Incline Dumbbell Flye')
    expect(screen.queryByRole('button', { name: /^Ruaj segmentin/ })).not.toBeInTheDocument()
    await pick(/^(E bërë)?Bench Press/)
    await heading('Bench Press')
    expect(button(/^Ruaj segmentin( · |$)/)).toBeInTheDocument()
    expect(button('Kapërce segmentin')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Vazhdo te / })).not.toBeInTheDocument()
    await user.click(button(/^Ruaj segmentin( · |$)/))
    await heading('Incline Bench Press')
    await waitFor(async () => expect((await rows(sessionId)).find((row) => row.slot_id === bench.slotId && Number(row.set_number) === bench.sets)?.segments).toHaveLength(1))
  })

  it('"Kapërce segmentin" te ushtrimi i zgjedhur nga lista nuk e kthen segmentin', async () => {
    await superset()
    const user = userEvent.setup()
    await renderApp()
    await lastBenchSet(user)
    pass(1)
    await user.click(button(/^Ushtrimet e seancës/))
    const list = await screen.findByRole('dialog')
    pass(1)
    await user.click(within(list).getByRole('button', { name: /^(E bërë)?Bench Press/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(await screen.findByRole('button', { name: 'Kapërce segmentin' }))
    await heading('Incline Bench Press')
    expect(screen.queryByRole('button', { name: /^Ruaj segmentin/ })).not.toBeInTheDocument()
  })

  it('"Tani" i listës hap ushtrimin e radhës, dhe "Vazhdo te" thotë ushtrimin e segmentit që pret', async () => {
    const { saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
    for (let day = 0; day < 4; day++) await skipWorkout(data.store)
    const sessionId = await startWorkout(data.store)
    const [bench, incline] = (await trainingSnapshot(data.store))!.plan.slots
    for (let setNumber = 1; setNumber <= bench.sets; setNumber++) await saveSet(data.store, { sessionId, slot: bench, setNumber, weightKg: 60, reps: 12 })
    for (let setNumber = 1; setNumber < incline.sets; setNumber++) await saveSet(data.store, { sessionId, slot: incline, setNumber, weightKg: 40, reps: 12 })
    const user = userEvent.setup()
    await renderApp()
    await heading('Incline Bench Press')
    await user.click(button('Ruaj setin'))
    await screen.findByRole('button', { name: /^Ruaj segmentin( · |$)/ })
    await user.click(button('Kapërce'))
    await screen.findByRole('button', { name: /^Ruaj segmentin( · |$)/ })
    const pick = async (name: RegExp) => {
      pass(1)
      await user.click(button(/^Ushtrimet e seancës/))
      pass(1)
      const list = await screen.findByRole('dialog')
      await user.click(within(list).getByRole('button', { name }))
      await waitFor(() => expect(list).not.toBeInTheDocument())
    }
    await pick(/^\d*Incline Dumbbell Flye/)
    await heading('Incline Dumbbell Flye')
    await pick(/^(E bërë)?Bench Press/)
    await heading('Bench Press')
    pass(1)
    await user.click(button('Vazhdo te Incline Bench Press'))
    await heading('Incline Bench Press')
    expect(button(/^Ruaj segmentin( · |$)/)).toBeInTheDocument()
  })

  it('njoftimi ndjek të njëjtën radhë edhe kur ekrani e ka mbajtur ushtrimin e zgjedhur', async () => {
    const { sessionId, bench, incline } = await superset()
    const { saveSet, trainingHistory, trainingSnapshot } = await import('@/data/training')
    await saveSet(data.store, { sessionId, slot: bench, setNumber: bench.sets, weightKg: 60, reps: 12, technique: 'rest_pause' })
    const { notificationSteps } = await import('@/lib/session-notification')
    const snapshot = (await trainingSnapshot(data.store))!
    const { steps } = notificationSteps({
      snapshot: { ...snapshot, session: snapshot.session! },
      history: await trainingHistory(data.store),
      weights: new Map(),
      view: { sessionId, selected: bench.slotId, dismissedSegment: null },
    })
    expect(steps.slice(0, 2).map((step) => [step.slotId, step.segment])).toEqual([
      [bench.slotId, 'rest_pause'],
      [incline.slotId, null],
    ])
  })
})

describe('mbyllja (18, 49)', () => {
  beforeEach(() => reset())

  it('49: ushtrimi pa rekord të kaluar nuk thotë "nga rekordi i kaluar" dhe nuk del i pari; 18: pllakat kalojnë rresht', async () => {
    const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
    const java1 = await startWorkout(data.store)
    const [bench] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId: java1, slot: bench, setNumber: 1, weightKg: 60, reps: 10 })
    await finishWorkout(data.store, java1)
    for (let day = 0; day < 3; day++) await skipWorkout(data.store)
    const java2 = await startWorkout(data.store)
    const [again, incline] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId: java2, slot: again, setNumber: 1, weightKg: 62.5, reps: 10 })
    await saveSet(data.store, { sessionId: java2, slot: incline, setNumber: 1, weightKg: 20, reps: 15 })
    await saveSet(data.store, { sessionId: java2, slot: incline, setNumber: 2, weightKg: 25, reps: 13 })
    await finishWorkout(data.store, java2)

    await renderApp(`/seanca/mbyllja/${java2}`)
    const hero = await screen.findByRole('region', { name: /^Rekord i ri: Bench Press/ })
    expect(hero).toHaveTextContent('nga rekordi i kaluar')
    const others = screen.getByRole('region', { name: 'Rekorde të tjera' })
    expect(others).toHaveTextContent('Incline Bench Press')
    expect(others).not.toHaveTextContent('+')
    const tile = screen.getByRole('group', { name: /sete pune/ })
    expect(tile.parentElement).toHaveClass('flex-wrap')
    expect(tile).toHaveClass('flex-1', 'min-w-fit')
    act(() => language.set('en'))
    expect(await screen.findByRole('region', { name: /^New personal best: Bench Press/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Other personal bests' })).not.toHaveTextContent('+')
  })
})
