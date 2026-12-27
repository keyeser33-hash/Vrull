import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { sampleWeek, TODAY, type TestClock } from './programme-test-setup'

// Harta e programit (V183), pasqyra e fazës (V184) dhe rezultati (V185) si i sheh përdoruesi.

const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, updater: {}, useAppUpdate: () => ({ status: 'idle' }), useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const clock: TestClock = { date: TODAY }

async function open(path: string) {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

/** Mbyll stërvitjen e radhës me një set të ushtrimit të parë. */
async function train(weightKg: number, reps: number) {
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  const sessionId = await startWorkout(data.store)
  const [slot] = (await trainingSnapshot(data.store))!.plan.slots
  await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg, reps, rir: null })
  await finishWorkout(data.store, sessionId)
  return sessionId
}

async function skip(count: number) {
  const { skipWorkout } = await import('@/data/training')
  for (let index = 0; index < count; index++) await skipWorkout(data.store)
}

const phaseId = async (index: number) => {
  const { programmeMap } = await import('@/data/programme-map')
  return (await programmeMap(data.store, clock.date))!.phases[index].blockId
}

/** Deri te fundi i programit: një stërvitje në javë, tri të kapërcyera. */
async function finishProgramme() {
  const { activeProgram } = await import('@/data/training')
  let week = 0
  let last = ''
  while (!(await activeProgram(data.store))!.pointer.completed) {
    clock.date = new Date(2026, 10, 8 + 7 * week++, 18, 0)
    await skip(3)
    last = await train(60 + week, 10)
  }
  return last
}

beforeEach(async () => {
  localStorage.clear()
  clock.date = TODAY
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`stage-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => clock.date })
  await sampleWeek(data.store, clock)
})
afterEach(() => {
  cleanup()
  language.set('sq')
})

describe('Harta e programit: java e lehtë dhe pauza (V258b)', () => {
  const prepare = async () => {
    const { programmeMap } = await import('@/data/programme-map')
    const { chooseLightWeek } = await import('@/data/light-week')
    const { startPause } = await import('@/data/pause')
    const map = (await programmeMap(data.store, clock.date))!
    await chooseLightWeek(data.store, { programId: map.programId, run: map.run, blockId: map.phases[1].blockId, week: 2 })
    await startPause(data.store, { reason: 'travel', returnsOn: '2026-11-16' })
  }

  it('i thotë me fjalë dhe formë te java e tanishme, edhe për lexuesin e ekranit', async () => {
    await prepare()
    await open('/programi/harta')
    const week = await screen.findByRole('button', { name: /^Java 2, Java e lehtë, Në pauzë deri më 16.nëntor, 9–11 përsëritje/ })
    expect(within(week).getByText('Java e lehtë')).toBeInTheDocument()
    expect(within(week).getByText(/Në pauzë deri më/)).toBeInTheDocument()
    expect(screen.getAllByText(/Në pauzë deri më/)).toHaveLength(2)
  })

  it('në anglisht, dhe pa datë kthimi nuk fajëson ditët e stërvitjes', async () => {
    const { startPause } = await import('@/data/pause')
    await startPause(data.store, { reason: 'other', returnsOn: null })
    language.set('en')
    await open('/programi/harta')
    expect(await screen.findByRole('button', { name: /^Week 2, Paused, / })).toBeInTheDocument()
    expect(screen.getByText('The pause has no return date, so the workouts ahead have no dates yet.')).toBeInTheDocument()
  })
})

describe('Harta e programit: pauza pa datë që nis nesër (V258b)', () => {
  it('pasi u stërvit sot, fundi i faqes flet për pauzën dhe jo për ditët e stërvitjes, pa shenjë te java', async () => {
    const { startPause } = await import('@/data/pause')
    await train(60, 10)
    await startPause(data.store, { reason: 'illness', returnsOn: null })
    await open('/programi/harta')
    expect(await screen.findByText('Pauza s’ka datë kthimi, ndaj stërvitjet që vijnë ende nuk kanë data.')).toBeInTheDocument()
    expect(screen.queryByText(/Pa ditë stërvitjeje/)).not.toBeInTheDocument()
    expect(screen.queryByText('Në pauzë')).not.toBeInTheDocument()
  })
})

describe('Harta e programit (V183)', () => {
  it('hapet nga karta e blloqeve; java e tanishme është e hapur, një tjetër hapet me prekje dhe mbetet pas kthimit', async () => {
    const user = userEvent.setup()
    const router = await open('/programi')
    // "Java 2 nga 12" mbetet në emrin e lidhjes: aria-label nuk e zëvendëson.
    expect(await screen.findByRole('link', { name: 'Harta e programit, java 2 nga 12' })).toBeInTheDocument()
    await user.click(await screen.findByRole('link', { name: /^Harta e programit, java/ }))
    // Më parë përmbajtja: titulli i skeletit zëvendësohet me atë të faqes.
    expect(await screen.findByText('Java 2 nga 12')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Harta e programit' })).toBeInTheDocument()
    expect(screen.getByText(/mbaron rreth datës 21 janar 2027/).textContent).toContain('21\u00A0janar\u00A02027')
    const first = screen.getByRole('region', { name: 'Faza 1' })
    const current = within(first).getByRole('button', { name: 'Java 2, 9–11 përsëritje · 8–12 nëntor, 0 nga 4 stërvitje të bëra' })
    expect(current).toHaveAttribute('aria-expanded', 'true')
    expect(within(first).getByRole('link', { name: /^Stërvitja 1, Gjoks, triceps, pulpa, E radhës · E diel 8$/ })).toBeInTheDocument()
    // Java e parë është e mbyllur: vetëm një e bërë nga katër.
    const done = within(first).getByRole('button', { name: /^Java 1, 12–15 përsëritje/ })
    expect(done).toHaveAttribute('aria-expanded', 'false')
    // Java hapet në vend, ndaj shigjeta shikon poshtë dhe kthehet lart (V225d).
    expect(done.querySelector('svg')).not.toHaveClass('rotate-180', 'rotate-90')
    expect(current.querySelector('svg')).toHaveClass('rotate-180')
    expect(within(first).queryByRole('link', { name: /Kapërcyer/ })).not.toBeInTheDocument()
    await user.click(done)
    expect(within(first).getAllByRole('link', { name: /Kapërcyer/ })).toHaveLength(3)

    await user.click(within(first).getByRole('link', { name: /^Stërvitja 1, .*Bërë/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitja 1' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(within(await screen.findByRole('region', { name: 'Faza 1' })).getByRole('button', { name: /^Java 1, 12–15 përsëritje/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('anglisht: fazat, javët dhe shënimi i parashikimit; një fazë e pabërë nuk ka pasqyrë', async () => {
    language.set('en')
    await open('/programi/harta')
    expect(await screen.findByText('Week 2 of 12')).toBeInTheDocument()
    expect(screen.getByText('Dates ahead are a forecast: when a workout moves, they move too.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Phase 1' })).getByRole('link', { name: /The phase so far/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Phase 2' })).queryByRole('link', { name: /phase/i })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Week 0' })).queryByRole('link', { name: /phase/i })).not.toBeInTheDocument()
  })
})

describe('Pasqyra e fazës (V184)', () => {
  it('ekrani i mbylljes e hap; forca, ajo që mbeti në vend, matjet dhe peshat e fazës tjetër', async () => {
    const user = userEvent.setup()
    await train(66, 11)
    await skip(10)
    clock.date = new Date(2026, 10, 28, 18, 0)
    const last = await train(80, 5)
    await open(`/seanca/mbyllja/${last}`)
    await user.click(await screen.findByRole('link', { name: /Faza 1 u mbyll/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Faza 1' })).toBeInTheDocument()
    const tile = screen.getByRole('group', { name: '3 nga 16 stërvitje të bëra' })
    expect(tile).toBeInTheDocument()
    // V225b: me shkronja të mëdha pllaka merr gjerësinë e numrit dhe kalon në rreshtin tjetër.
    expect(tile.parentElement).toHaveClass('flex', 'flex-wrap')
    expect(tile).toHaveClass('flex-1', 'min-w-min')
    expect(screen.getByText('Forca u rrit te i vetmi ushtrim që krahasohet')).toBeInTheDocument()
    const strength = screen.getByRole('region', { name: 'Forca' })
    expect(within(strength).getByRole('button', { name: 'Bench Press' })).toBeInTheDocument()
    expect(within(strength).getByText(/^nga [\d,]+ në [\d,]+\skg$/)).toBeInTheDocument()
    // Pa matje në nisje thuhet pse nuk ka krahasim.
    expect(screen.getByRole('link', { name: 'Shëno matjet' })).toHaveAttribute('href', '/progresi/matja')
    const next = screen.getByRole('region', { name: 'Më pas: Faza 2' })
    expect(within(next).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Java 112–1512–15 përsëritje', 'Java 29–119–11 përsëritje', 'Java 36–86–8 përsëritje', 'Java 43–53–5 përsëritje'])
    expect(next).toHaveTextContent(/Ushtrime të reja: .* dhe \d+ të tjera\./)
    expect(within(next).getByRole('link', { name: 'Peshat e javës së parë' })).toHaveAttribute('href', '/programi/peshat')
  })

  it('ushtrimet që nuk u rritën: "Nuk u rritën", me rëniet veç, dhe rreshtat me shigjetë (V225f, V225d)', async () => {
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    /** Një set te secili nga dy ushtrimet e para. */
    const both = async (first: number, second: number) => {
      const sessionId = await startWorkout(data.store)
      const slots = (await trainingSnapshot(data.store))!.plan.slots.slice(0, 2)
      for (const [index, slot] of slots.entries()) await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: index ? second : first, reps: 8, rir: null })
      await finishWorkout(data.store, sessionId)
    }
    clock.date = new Date(2026, 10, 9, 18, 0)
    await skip(3)
    await both(60, 60)
    // Java tjetër: dy stërvitje me të njëjtën orë do të renditeshin sipas ID-së së rastit, dhe prova binte herë pas here.
    clock.date = new Date(2026, 10, 16, 18, 0)
    await skip(3)
    await both(60, 50)
    await open(`/programi/faza/${await phaseId(1)}`)
    const same = await screen.findByRole('region', { name: 'Nuk u rritën' })
    expect(within(same).getByRole('heading', { level: 3, name: 'Ranë' })).toBeInTheDocument()
    const rows = within(same).getAllByRole('listitem')
    expect(rows.length).toBeGreaterThanOrEqual(1)
    expect(rows.at(-1)).toHaveTextContent('−')
    for (const row of rows) expect(row.querySelector('svg')).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByRole('region', { name: 'Did not go up' })).toHaveTextContent('Went down')
  })

  it('një fazë pa stërvitje të bëra e thotë', async () => {
    await open(`/programi/faza/${await phaseId(2)}`)
    expect(await screen.findByText('Këtu ende nuk ka stërvitje të bëra.')).toBeInTheDocument()
  })
})

describe('Rezultati i programit (V185)', () => {
  it('nga Sot te rezultati; rinisja kalon te Programi, dhe harta e mban xhiron e parë', async () => {
    const user = userEvent.setup()
    await data.store.put('body_measurements', { date: '2026-10-26', weight_kg: 80, waist_cm: 84 })
    await finishProgramme()
    await data.store.put('body_measurements', { date: '2027-01-17', weight_kg: 82.4, waist_cm: 84 })
    await open('/')
    const card = await screen.findByRole('region', { name: 'Programi u përfundua' })
    await user.click(within(card).getByRole('link', { name: 'Rezultati i programit' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Rezultati i programit' })).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: '13 nga 52 stërvitje të bëra' })).toBeInTheDocument()
    const body = screen.getByRole('region', { name: 'Trupi' })
    expect(within(body).getAllByRole('listitem').map((item) => item.textContent?.replace(/\s/g, ' '))).toEqual([
      'Pesha80,0 → 82,4 kgnga 80,0 në 82,4 kg+2,4',
      'Beli84,0 → 84,0 cmnga 84,0 në 84,0 cm0,0',
    ])
    await user.click(await screen.findByRole('button', { name: 'Rinis nga Faza 1' }))
    await user.click(await screen.findByRole('link', { name: /^Harta e programit, java/ }))
    await user.click(await screen.findByRole('link', { name: /^Rezultati i xhiros 1/ }))
    expect(await screen.findByRole('group', { name: '13 nga 52 stërvitje të bëra' })).toBeInTheDocument()
    // Një xhiro e vjetër është histori: nuk ka "Pas kësaj".
    expect(screen.queryByRole('button', { name: /Rinis/ })).not.toBeInTheDocument()
  }, 120_000)

  it('me një program tjetër të nisur, harta e hap rezultatin e atij të mbaruar', async () => {
    const { startTemplate } = await import('@/data/program-start')
    const [state] = await data.store.all('program_state')
    await data.store.put('program_state', { id: state.id, completed_at: TODAY.toISOString() })
    await startTemplate(data.store, 'upper_lower_4', { program: { upper_lower_4: 'Upper/Lower' }, block: {}, day: {} } as never)
    const user = userEvent.setup()
    await open('/programi/harta')
    const past = await screen.findByRole('region', { name: 'Programe të mbaruara' })
    await user.click(within(past).getByRole('link', { name: /Shortcut to Size.*25 tetor – 1 nëntor/ }))
    expect(await screen.findByRole('group', { name: '2 nga 52 stërvitje të bëra' })).toBeInTheDocument()
    expect(screen.getByText(/^Shortcut to Size · 25 tetor – 1 nëntor$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Rinis/ })).not.toBeInTheDocument()
    expect(screen.getByText('Forca u rrit te i vetmi ushtrim që krahasohet')).toBeInTheDocument()
  })

  it('programi i kapërcyer deri në fund: pa rezultat, por me "Pas kësaj" dhe dy programe që shkojnë', async () => {
    const { saveTrainingProfile } = await import('@/data/training-profile')
    await saveTrainingProfile(data.store, { level: 'intermediate', goal: 'mass', place: 'gym' })
    const sessions = await data.store.all('workout_sessions')
    for (const session of sessions) await data.store.put('workout_sessions', { id: session.id, status: 'skipped' })
    const [state] = await data.store.all('program_state')
    await data.store.put('program_state', { id: state.id, completed_at: TODAY.toISOString() })
    language.set('en')
    await open('/programi/rezultati')
    expect(await screen.findByText('No workouts done here yet.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Restart from Phase 1' })).toBeInTheDocument()
    const others = screen.getByRole('region', { name: 'Programmes that suit you' })
    const links = within(others).getAllByRole('link')
    expect(links).toHaveLength(2)
    for (const link of links) expect(link.getAttribute('href')).not.toBe('/programet/shortcut_to_size')
  })
})

describe('Krahasimi me xhiron e kaluar (V239)', () => {
  it('te pasqyra e fazës dhe te rezultati i xhiros së dytë: stërvitjet, volumi dhe ushtrimi në të njëjtën javë; në të parën asgjë', async () => {
    await finishProgramme()
    const { activeProgram, restartProgram } = await import('@/data/training')
    const { engine } = (await activeProgram(data.store))!
    const first = [...engine.blocks].sort((a, b) => a.position - b.position)[1]
    clock.date = new Date(2027, 3, 4, 18, 0)
    await restartProgram(data.store, first.id)
    clock.date = new Date(2027, 3, 5, 18, 0)
    await train(90, 10)
    await skip(3)
    clock.date = new Date(2027, 3, 12, 18, 0)
    await train(92.5, 10)

    await open(`/programi/faza/${first.id}`)
    const section = await screen.findByRole('region', { name: 'Kundrejt xhiros 1' })
    // Java 1 e Fazës 1 është mbyllur te të dyja; java 2 është ende e hapur, ndaj jashtë shumave.
    expect(within(section).getByText('Në 1 javë që e kanë të dyja xhirot.')).toBeInTheDocument()
    expect(within(section).getByText('Stërvitje të bëra')).toBeInTheDocument()
    expect(within(section).getByText('Volumi')).toBeInTheDocument()
    // Bench Press-i i ditës 1 krahasohet te java 1: te java 2 xhiroja e parë bëri vetëm ditën 4.
    expect(within(section).getByText(/Faza 1 · Java 1/)).toBeInTheDocument()
    // Pesha e ushtrimit mban njësinë.
    expect(within(section).getByText(/^60 × 13 → 90\skg × 10$/)).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByRole('region', { name: 'Against run 1' })).toBeInTheDocument()
    cleanup()
    language.set('sq')

    await open('/programi/rezultati')
    expect(await screen.findByRole('region', { name: 'Kundrejt xhiros 1' })).toBeInTheDocument()
    cleanup()

    await open('/programi/rezultati?xhiro=1')
    expect(await screen.findByRole('region', { name: 'Forca' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Kundrejt xhiros/ })).not.toBeInTheDocument()
  })
})
