import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Sot i ri (V57, V63, SPEC §0.3f; bordet "Sot", "Sot · Pushim", "Sot · Diela", "Kthimi"): ekrani me app-in e vërtetë mbi një bazë
// lokale prove. Ora e telefonit është e diela 8 nëntor 2026 (data e bordeve), ose dita që zgjedh prova.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 10, 0), weeklyCheck: false }))

vi.mock('@/lib/webgl', () => ({ webglAvailable: () => false }))
// Vendi i kontrollit javor në radhë (V175a), pa rregullat e tij (ato i provon weekly-check-card.test).
vi.mock('./weekly-check-card', () => ({ WeeklyCheckCard: () => (data.weeklyCheck ? <section aria-label="Kontrolli javor" /> : null) }))
vi.mock('@/data/app-data', async () => {
  // Çdo provë ka bazën e vet; ekrani e lexon përmes `store`, si te app-i.
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return {
    store,
    updater: {},
    useAppUpdate: () => ({ status: 'idle' }),
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const USER = '11111111-1111-4111-8111-111111111111'
const at = (day: number, month: number, hours = 10, minutes = 0) => new Date(2026, month - 1, day, hours, minutes)
const PROFILE = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }

async function freshStore() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = at(8, 11)
  data.store = createLocalStore(createDatabase(`today-screen-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  return data.store
}

async function onboarded() {
  const store = await freshStore()
  const { completeOnboarding } = await import('@/data/profile')
  data.clock = at(25, 10, 9)
  await completeOnboarding(store, PROFILE, () => data.clock)
  data.clock = at(8, 11)
  return store
}

/** Java 0 dhe Java 1 e Fazës 1 si te bordi: Bench Press 60 × 13 → sot 62,5 × 9–⁠11. */
async function boardWeek() {
  const store = await onboarded()
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  const train = async (date: Date, sets: { weightKg: number; reps: number; rir?: number }[]) => {
    data.clock = date
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    for (const [index, set] of sets.entries()) await saveSet(store, { sessionId, slot: first, setNumber: index + 1, ...set })
    data.clock = new Date(date.getTime() + 66 * 60_000)
    await finishWorkout(store, sessionId)
  }
  for (const day of [25, 26, 27, 29]) await train(at(day, 10, 17, 15), [{ weightKg: 50, reps: 14, rir: 2 }])
  await train(at(1, 11, 17, 15), [
    { weightKg: 60, reps: 13 },
    { weightKg: 60, reps: 12 },
    { weightKg: 60, reps: 11 },
    { weightKg: 60, reps: 10 },
  ])
  for (const day of [2, 3, 5]) await train(at(day, 11, 17, 15), [{ weightKg: 40, reps: 10 }])
  await store.put('diary_entries', { date: '2026-11-08', meal: 'breakfast_1', food_id: null, grams: 100, kcal: 400, protein_g: 38, carbs_g: 30, fat_g: 10, logged_at: at(8, 11, 8).toISOString() })
  data.clock = at(8, 11)
  return { store, train }
}

async function renderToday() {
  const { TodayPage } = await import('./today')
  const router = createMemoryRouter(
    [
      { path: '/', element: <TodayPage /> },
      { path: '/seanca', element: <h1>Seanca</h1> },
      { path: '/seanca/mbyllja/:sessionId', element: <h1>Mbyllja</h1> },
      { path: '/programet', element: <h1>Programet</h1> },
      { path: '/programi/peshat', element: <h1>Peshat e javës</h1> },
      { path: '/ushqimi', element: <h1>Ushqimi</h1> },
      { path: '/kutia', element: <h1>Kutia</h1> },
      { path: '/progresi/historiku/:sessionId', element: <h1>Seanca e kaluar</h1> },
      { path: '/progresi/java/:monday', element: <h1>Përmbledhja e javës</h1> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const banner = () => screen.getByRole('banner')
/** Çdo ditë e javës me emrin që lexon lexuesi i ekranit: butoni (ditë e bërë) ose rrethi. */
const weekLabels = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('button, [role="img"]')?.getAttribute('aria-label'))
/** Teksti i plotë i një paragrafi, me hapësirat që nuk thyhen (getByText i bën hapësira të zakonshme). */
const paragraph = (text: string) => (_: string, element: Element | null) => element?.tagName === 'P' && element.textContent === text
/** Butonat me prush: veprimi kryesor i ekranit, një ose asnjë. */
const emberButtons = () => screen.queryAllByRole('button').filter((button) => button.className.split(' ').includes('bg-ember'))

describe('Sot', () => {
  afterEach(async () => {
    cleanup()
    data.weeklyCheck = false
    await act(() => language.set('sq'))
  })

  it('të hënën karta e stërvitjes del para kontrollit javor dhe njoftimit të seancës së mbyllur vetë (V175a)', async () => {
    const { store } = await boardWeek()
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock = at(6, 11, 17, 15)
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    data.clock = at(9, 11, 9)
    data.weeklyCheck = true
    await renderToday()
    const closed = await screen.findByText(/u mbyll vetë:/)
    const card = screen.getByRole('region', { name: 'Stërvitja e sotme' })
    for (const later of [screen.getByRole('region', { name: 'Kontrolli javor' }), closed]) {
      expect(card.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('pas stërvitjes: "E bërë sot" para stërvitjes së radhës hap mbylljen; me dy seanca e fundit; edhe në anglisht (V175b)', async () => {
    const user = userEvent.setup()
    const { store, train } = await boardWeek()
    await train(at(8, 11, 8), [{ weightKg: 60, reps: 10 }])
    await train(at(8, 11, 9, 30), [{ weightKg: 40, reps: 10 }, { weightKg: 40, reps: 9 }])
    data.clock = at(8, 11, 11)
    const router = await renderToday()
    const done = await screen.findByRole('link', { name: /^E bërë sot/ })
    expect(done).toHaveTextContent('66 min · 2 sete')
    const next = screen.getByRole('button', { name: /^Nesër · / })
    expect(done.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(emberButtons()).toEqual([])
    act(() => language.set('en'))
    expect(done).toHaveAccessibleName(/^Done today/)
    expect(done).toHaveTextContent('66 min · 2 sets')

    const last = (await store.all('workout_sessions')).filter((row) => row.date === '2026-11-08').sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at))).at(-1)!
    await user.click(done)
    await waitFor(() => expect(router.state.location.pathname).toBe(`/seanca/mbyllja/${last.id}`))
  })

  it('"E bërë sot": stërvitja e programit dhe e lira e së njëjtës ditë, secila me mbylljen e saj (V231c); anglisht', async () => {
    const { store, train } = await boardWeek()
    await train(at(8, 11, 8), [{ weightKg: 60, reps: 10 }])
    const { closeBefore, startFreeSession } = await import('@/data/free-session')
    data.clock = at(8, 11, 10)
    const free = await startFreeSession(store)
    const curl = (await store.all('exercises')).find((row) => row.name === 'Barbell Curl')!
    for (const setNumber of [1, 2, 3]) {
      await store.put('set_logs', { session_id: free, exercise_id: curl.id, slot_id: null, position: 0, set_number: setNumber, weight_kg: 30, reps: 10, seconds: null, rir: null, is_warmup: false, technique: 'none', segments: [], logged_at: at(8, 11, 10, 10 + setNumber).toISOString() })
    }
    await closeBefore(store, free)
    data.clock = at(8, 11, 11)
    await renderToday()
    const rows = await screen.findAllByRole('link', { name: /^E bërë sot/ })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/66 min · 1 set$/)
    expect(rows[0]).not.toHaveTextContent('Krahë')
    expect(rows[1]).toHaveTextContent(/Krahë.*3 sete$/)
    expect(rows[1]).toHaveAttribute('href', `/seanca/mbyllja/${free}`)
    act(() => language.set('en'))
    expect(rows[1]).toHaveAccessibleName(/^Done today.*Arms/)
  })

  it('seanca e harruar mbyllet vetë dhe Sot e thotë një herë, në dy gjuhë (V97a)', async () => {
    const store = await onboarded()
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock = at(6, 11, 17, 15)
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    data.clock = at(8, 11)
    await renderToday()
    expect(await screen.findByText(/^Stërvitja u mbyll vetë: e premte, 6 nëntor$/)).toBeInTheDocument()
    act(() => language.set('en'))
    expect(await screen.findByText(/^The workout of .*6 November was closed automatically$/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByText(/closed automatically/)).not.toBeInTheDocument())
  })

  it('dita e stërvitjes e bordit: rrathët, matësit, ritmi, karta me pilulën, java me pika dhe një veprim prushi; edhe në anglisht', async () => {
    await boardWeek()
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Stërvitja e sotme' })
    expect(screen.getByRole('heading', { level: 1, name: 'Sot' })).toBeInTheDocument()
    // Java e stërvitjeve të bëra këtë javë kalendarike mbetet deri të dielën (V214); karta thotë javën e vet.
    expect(banner()).toHaveTextContent('E diel, 8 nëntor · Faza 1 · Java 1')
    expect(within(banner()).getByRole('link', { name: 'Profili dhe cilësimet' })).toHaveAttribute('href', '/cilesimet')

    // Radha e SPEC §0.3f: rrathët · matësit · ritmi · karta · java · kutia.
    const order = [
      await screen.findByRole('list', { name: 'Rrathët e ditës' }),
      screen.getByRole('region', { name: 'Kaloritë, proteina dhe uji sot' }),
      screen.getByRole('region', { name: /^Ritmi i ditës, nga 07:00 deri në 23:00$/ }),
      card,
      screen.getByRole('region', { name: 'Java 1' }),
      screen.getByRole('link', { name: 'Kutia e AI-së' }),
    ]
    order.slice(1).forEach((element, index) => expect(order[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    // "A e dije?" është rreth (story, §0.3e), jo kartë (bordi "Sot · Stories").
    expect(within(order[0]).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Si ndihesh?, e re', 'A e dije?, e re'])
    // Pa pllakën "Gati", kartën "Si ndihesh sot?", ushqimin dhe ujin e madh, matësit e javës dhe kartën "A e dije?".
    expect(screen.queryByText(/Sfida|Java jote/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'A e dije?' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Uji' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Si ndihesh sot?' })).not.toBeInTheDocument()

    const week = screen.getByRole('region', { name: 'Java 1' })
    expect(within(week).getByRole('link', { name: 'Qëllimet' })).toHaveAttribute('href', '/sot/java')
    expect(within(week).getByText('Pikat: stërvitja · ushqimi · uji')).toBeInTheDocument()
    expect(weekLabels('Java')).toEqual([
      'E hënë 2, e bërë. stërvitja u bë, ushqimi jo, uji jo',
      'E martë 3, e bërë. stërvitja u bë, ushqimi jo, uji jo',
      'E mërkurë 4, pushim. ushqimi jo, uji jo',
      'E enjte 5, e bërë. stërvitja u bë, ushqimi jo, uji jo',
      'E premte 6, pushim. ushqimi jo, uji jo',
      'E shtunë 7, pushim. ushqimi jo, uji jo',
      'Sot, e diel 8, stërvitja e radhës. stërvitja jo, ushqimi jo, uji jo',
    ])

    expect(within(card).getByText('Sot · 17:15 · Java 2 · Stërvitja 1')).toBeInTheDocument()
    expect(within(card).getByText('Pas 7 orë 15 min')).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2, name: 'Gjoks, triceps, pulpa' })).toBeInTheDocument()
    expect(within(card).getByText('9 ushtrime · ~65 min')).toBeInTheDocument()
    expect(within(card).getByText(paragraph('Bench Press: synim 62,5 × 9–⁠11.'))).toBeInTheDocument()
    expect(within(card).getByText('Gjoksi: gati')).toBeInTheDocument()
    // Ora e sotme ndryshohet nga karta (V76).
    expect(await within(card).findByRole('button', { name: /^Ora e stërvitjes \d\d:\d\d\. Ndryshoje$/ })).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Fillo stërvitjen'])
    expect(screen.getByRole('button', { name: 'Kapërce këtë stërvitje' })).toHaveAttribute('aria-haspopup', 'dialog')

    act(() => language.set('en'))
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(banner()).toHaveTextContent('Sunday, 8 November · Phase 1 · Week 1')
    expect(screen.getByRole('list', { name: 'Today’s circles' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'How are you?, new' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Calories, protein and water today' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your day, from 07:00 to 23:00' })).toBeInTheDocument()
    expect(weekLabels('This week').at(-1)).toBe('Today, Sunday 8, next workout. no workout, food not reached, water not reached')
    expect(within(screen.getByRole('region', { name: 'Week 1' })).getByRole('link', { name: 'Goals' })).toBeInTheDocument()
    expect(screen.getByText('Dots: workout · food · water')).toBeInTheDocument()
    const english = screen.getByRole('region', { name: "Today's workout" })
    expect(within(english).getByText('Today · 17:15 · Week 2 · Workout 1')).toBeInTheDocument()
    expect(within(english).getByText('In 7 hr 15 min')).toBeInTheDocument()
    expect(within(english).getByText('9 exercises · ~65 min')).toBeInTheDocument()
    expect(within(english).getByRole('heading', { level: 2, name: 'Chest, triceps, calves' })).toBeInTheDocument()
    expect(within(english).getByText(paragraph('Bench Press: target 62.5 × 9–⁠11.'))).toBeInTheDocument()
    expect(within(english).getByText('Chest: ready')).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Start workout'])
    expect(screen.getByRole('button', { name: 'Skip this workout' })).toBeInTheDocument()
  })

  it('"Fillo stërvitjen" hap seancën e stërvitjes së radhës; kaloritë hapin Ushqimin', async () => {
    const user = userEvent.setup()
    const { store } = await boardWeek()
    const router = await renderToday()
    await user.click(await screen.findByRole('button', { name: 'Fillo stërvitjen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    const open = (await store.all('workout_sessions')).filter((row) => row.status === 'in_progress')
    expect(open).toEqual([expect.objectContaining({ week: 2, date: '2026-11-08' })])

    await act(() => router.navigate('/'))
    await user.click(await screen.findByRole('link', { name: /^Kalori: 400 nga/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi'))
  })

  it('kutia e AI-së rri poshtë, gati; teksti që pret dërgimin del te ajo dhe e hap kutinë', async () => {
    const user = userEvent.setup()
    const { boxText } = await import('@/lib/box-text')
    await boardWeek()
    boxText.set('Në drekë 200 g pulë')
    const router = await renderToday()
    const dock = await screen.findByRole('link', { name: 'Kutia e AI-së: Pret dërgimin' })
    expect(dock).toHaveTextContent('Në drekë 200 g pulë')
    await user.click(dock)
    await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'))
    boxText.set('')
    await act(() => router.navigate('/'))
    expect(await screen.findByRole('link', { name: 'Kutia e AI-së' })).toHaveTextContent('Shkruaj ose thuaj çfarë bëre')
    // Kutia nuk është veprimi kryesor i ekranit: prushi mbetet i stërvitjes.
    expect(emberButtons()).toHaveLength(1)
  })

  it('një ditë e kaluar hap fletën e saj me seancën; "Hap seancën" çon te historiku', async () => {
    const user = userEvent.setup()
    const { store } = await boardWeek()
    const router = await renderToday()
    await user.click(await screen.findByRole('button', { name: /^E enjte 5, e bërë/ }))
    const sheet = await screen.findByRole('dialog', { name: 'E enjte, 5 nëntor' })
    expect(router.state.location.search).toBe('?dita=2026-11-05')
    const thursday = (await store.all('workout_sessions')).find((row) => row.date === '2026-11-05')
    await user.click(await within(sheet).findByRole('link', { name: 'Hap seancën' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/progresi/historiku/${thursday?.id}`))
    expect(await screen.findByRole('heading', { level: 1, name: 'Seanca e kaluar' })).toBeInTheDocument()
  })

  it('fleta e një dite të kaluar pa seancë: pushimi, ushqimi i arritur (60%), uji që nuk u arrit, gjendja; "Hap ditën e ushqimit"', async () => {
    const user = userEvent.setup()
    const { store } = await boardWeek()
    const { dayTargets } = await import('@/data/nutrition')
    const kcal = Math.ceil((await dayTargets(store, '2026-11-04'))!.kcal * 0.6)
    await store.put('diary_entries', { date: '2026-11-04', meal: 'lunch', food_id: null, grams: 100, kcal, protein_g: 100, carbs_g: 0, fat_g: 0, logged_at: at(4, 11, 13).toISOString() })
    await store.put('water_logs', { date: '2026-11-04', ml: 500, logged_at: at(4, 11, 12).toISOString() })
    const { saveDailyState } = await import('@/data/daily-state')
    const state = await saveDailyState(store, '2026-11-04', { mood: 4, energy: 4, sleepMinutes: 450, sleepQuality: 4, soreness: 0, soreGroups: [] })
    const router = await renderToday()
    await user.click(await screen.findByRole('button', { name: /^E mërkurë 4, pushim/ }))
    const sheet = await screen.findByRole('dialog', { name: 'E mërkurë, 4 nëntor' })
    expect(await within(sheet).findByText('Ditë pushimi')).toBeInTheDocument()
    expect(within(sheet).queryByRole('link', { name: 'Hap seancën' })).not.toBeInTheDocument()
    expect(within(sheet).getByText(/^[\d\s]+ \/ [\d\s]+ kcal · 100 g proteinë$/)).toHaveTextContent(new RegExp(`^${String(kcal).slice(0, 1)}.* kcal · 100 g proteinë arritur$`))
    expect(within(sheet).getByText(/^0,5 \/ \d,\d+ L$/)).toHaveTextContent(/jo arritur$/)
    expect(within(sheet).getByText(new RegExp(`^Gati ${state.readiness}% · `))).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByRole('dialog', { name: 'Wednesday, 4 November' })).toBeInTheDocument()
    expect(within(sheet).getByText('Rest day')).toBeInTheDocument()
    expect(within(sheet).getByText(/^[\d,\s]+ \/ [\d,\s]+ kcal · 100 g protein$/)).toHaveTextContent(/protein reached$/)
    expect(within(sheet).getByText(/^0\.5 \/ \d\.\d+ L$/)).toHaveTextContent(/not reached$/)
    act(() => language.set('sq'))
    await user.click(within(sheet).getByRole('link', { name: 'Hap ditën e ushqimit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi'))
    expect(router.state.location.search).toBe('?data=2026-11-04')
  })

  it('fleta e një dite me seancë: stërvitja, minutat dhe setet; prekja e sotmes e mbyll fletën', async () => {
    const user = userEvent.setup()
    await boardWeek()
    const router = await renderToday()
    await user.click(await screen.findByRole('button', { name: /^E hënë 2, e bërë/ }))
    const sheet = await screen.findByRole('dialog', { name: 'E hënë, 2 nëntor' })
    expect(await within(sheet).findByRole('link', { name: 'Hap seancën' })).toBeInTheDocument()
    expect(within(sheet).getByText(/^\d+ min · \d+ sete/)).toBeInTheDocument()
    expect(within(sheet).getByText(/^Stërvitja \d · /)).toBeInTheDocument()
    // Sot e mbyll fletën (butoni mbrapa).
    await user.click(screen.getByRole('button', { name: /^Sot, e diel 8/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.search).toBe('')
  })

  it('e diela pushim: java e re pret vendimin, rreshti "N pesha të reja" hap peshat e javës; pas vendimit del rreshti i zakonshëm; edhe në anglisht', async () => {
    const user = userEvent.setup()
    const store = await freshStore()
    const { completeOnboarding } = await import('@/data/profile')
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock = at(24, 10, 9)
    await completeOnboarding(store, { ...PROFILE, trainingDays: [1, 2, 4, 5] }, () => data.clock)
    for (const day of [26, 27, 29, 30]) {
      data.clock = at(day, 10, 17, 15)
      const sessionId = await startWorkout(store)
      const [first] = (await trainingSnapshot(store))!.plan.slots
      await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 14, rir: 2 })
      data.clock = at(day, 10, 18, 20)
      await finishWorkout(store, sessionId)
    }
    data.clock = at(1, 11)
    const router = await renderToday()
    const row = await screen.findByRole('link', { name: /^Nesër · e hënë, 2 nëntor · Faza 1 · Java 1 · Stërvitja 1/ })
    expect(row).toHaveAttribute('href', '/programi/peshat')
    expect(row).toHaveTextContent('Gjoks, triceps, pulpa')
    expect(row).toHaveTextContent(/12–\u206015 përsëritje · 4 pesha të reja$/)
    expect(row).not.toHaveTextContent('ushtrime')
    act(() => language.set('en'))
    expect(row).toHaveTextContent(/12–\u206015 reps · 4 new weights$/)
    act(() => language.set('sq'))
    await user.click(row)
    expect(await screen.findByRole('heading', { name: 'Peshat e javës' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/programi/peshat')

    // Pas vendimit nuk pret asgjë: rreshti i zakonshëm hap fletën e ditës.
    cleanup()
    const { acceptWeekWeights } = await import('@/data/week-weights')
    const { blockId } = (await trainingSnapshot(store))!.plan
    await acceptWeekWeights(store, { blockId, week: 1 })
    await renderToday()
    const plain = await screen.findByRole('button', { name: /^Nesër · e hënë, 2 nëntor · Faza 1 · Java 1 · Stërvitja 1/ })
    expect(plain).toHaveTextContent('9 ushtrime')
    expect(plain).not.toHaveTextContent('pesha të reja')
  })

  it('seanca e hapur: "Vazhdo stërvitjen" me setet e ruajtura, pa "Kapërce" dhe pa pilulën', async () => {
    const { store } = await boardWeek()
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const sessionId = await startWorkout(store)
    const [bench] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: bench, setNumber: 1, weightKg: 62.5, reps: 12 })
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Stërvitja e sotme' })
    expect(within(card).getByText('Sot · 17:15 · Java 2 · Stërvitja 1 · 1 nga 30 sete')).toBeInTheDocument()
    expect(within(card).queryByText(/^Pas /)).not.toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Vazhdo stërvitjen'])
    expect(screen.queryByRole('button', { name: 'Kapërce këtë stërvitje' })).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('Today · 17:15 · Week 2 · Workout 1 · 1 of 30 sets')).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Continue workout'])
  })

  it('dita e pushimit: pa kartë dhe pa prush, stërvitja e radhës si rresht që hap fletën e ditës së ardhshme (vetëm për ta parë)', async () => {
    const user = userEvent.setup()
    await boardWeek()
    data.clock = at(7, 11)
    await renderToday()
    expect(await screen.findByRole('region', { name: 'Kaloritë, proteina dhe uji sot' })).toBeInTheDocument()
    expect(banner()).toHaveTextContent('E shtunë, 7 nëntor · Faza 1 · Java 1')
    expect(screen.queryByRole('region', { name: /^Stërvitja e/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kapërce këtë stërvitje' })).not.toBeInTheDocument()
    expect(emberButtons()).toEqual([])
    expect(screen.getByRole('img', { name: 'Sot, e shtunë 7, pushim. ushqimi jo, uji jo' })).toBeInTheDocument()
    // Pa pikën e stërvitjes te ritmi i ditës: sot s'ka stërvitje.
    expect(screen.queryByRole('button', { name: /^Stërvitja, / })).not.toBeInTheDocument()
    const next = screen.getByRole('button', { name: /^Nesër · e diel, 8 nëntor · Java 2 · Stërvitja 1/ })
    expect(next).toHaveTextContent('Gjoks, triceps, pulpa')
    expect(next).toHaveTextContent('9 ushtrime · ~65 min')
    await user.click(next)
    const sheet = await screen.findByRole('dialog', { name: 'E diel, 8 nëntor' })
    // Pa "Pa program të hapur" sa kohë leximi i stërvitjes s'ka mbaruar.
    expect(within(sheet).queryByText('Pa program të hapur')).not.toBeInTheDocument()
    expect(await within(sheet).findByText('Stërvitja e planifikuar')).toBeInTheDocument()
    expect(within(sheet).getByText('Gjoks, triceps, pulpa')).toBeInTheDocument()
    expect(within(sheet).getByText('Vetëm për ta parë. Peshat dalin kur nis stërvitja.')).toBeInTheDocument()
    expect(within(sheet).getAllByRole('listitem').length).toBe(9)
    act(() => language.set('en'))
    expect(screen.getByRole('dialog', { name: 'Sunday, 8 November' })).toBeInTheDocument()
    expect(await screen.findByText('Planned workout')).toBeInTheDocument()
  })

  it('dita e humbur: e mërkura pyet për të martën; "Po" e bën sot ditë stërvitjeje', async () => {
    const { train } = await boardWeek()
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    await train(at(9, 11, 17, 15), [{ weightKg: 40, reps: 10 }])
    data.clock = at(11, 11)
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Dje nuk u stërvite' })
    expect(within(card).getByText('E martë, 10 nëntor')).toBeInTheDocument()
    expect(within(card).getByText(/^Stërvitja 3, .+, të pret\. E bën sot\?$/)).toBeInTheDocument()
    expect(within(card).getByText(/^Me "Po", sot bëhet ditë stërvitjeje: .+ kcal dhe vaktet rreth stërvitjes\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^E martë 10, e humbur/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Nesër · e enjte, 12 nëntor · Stërvitja 3/ })).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Po, sot në 17:15'])

    await userEvent.setup().click(within(card).getByRole('button', { name: 'Po, sot në 17:15' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Dje nuk u stërvite' })).not.toBeInTheDocument())
    expect(screen.getByRole('region', { name: 'Stërvitja e sotme' })).toHaveTextContent('Sot · 17:15 · Stërvitja 3')
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Fillo stërvitjen'])
    const { nutritionDay } = await import('@/data/nutrition')
    expect((await nutritionDay(data.store, '2026-11-11', data.clock)).dayType).toBe('training')
    // E marta mbetet e humbur te java.
    expect(screen.getByRole('button', { name: /^E martë 10, e humbur/ })).toBeInTheDocument()
  })

  it('dita e humbur: "Jo, të enjten" e lë pushim; në anglisht', async () => {
    const { train } = await boardWeek()
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    await train(at(9, 11, 17, 15), [{ weightKg: 40, reps: 10 }])
    data.clock = at(11, 11)
    await renderToday()
    act(() => language.set('en'))
    const card = await screen.findByRole('region', { name: 'You didn’t train yesterday' })
    expect(within(card).getByRole('button', { name: 'Yes, today at 17:15' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tuesday 10, missed/ })).toBeInTheDocument()
    act(() => language.set('sq'))
    await userEvent.setup().click(within(screen.getByRole('region', { name: 'Dje nuk u stërvite' })).getByRole('button', { name: 'Jo, të enjten' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Dje nuk u stërvite' })).not.toBeInTheDocument())
    expect(screen.queryByRole('region', { name: 'Stërvitja e sotme' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Nesër · e enjte, 12 nëntor · Stërvitja 3/ })).toBeInTheDocument()
  })

  it('dita e humbur pas orës së stërvitjes: "Po, tani" nis stërvitjen; pas orës së gjumit nuk pyetet (V207)', async () => {
    const { train } = await boardWeek()
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    await train(at(9, 11, 17, 15), [{ weightKg: 40, reps: 10 }])
    // Fleta e njoftimeve është përgjigjur më parë.
    await data.store.writeDevice('rest-notify-choice', 'declined')
    data.clock = at(11, 11, 23, 40)
    await renderToday()
    expect(await screen.findByRole('region', { name: /^Ritmi i ditës/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Dje nuk u stërvite' })).not.toBeInTheDocument()
    cleanup()
    data.clock = at(11, 11, 21, 30)
    const router = await renderToday()
    act(() => language.set('en'))
    expect(await screen.findByRole('button', { name: 'Yes, now' })).toBeInTheDocument()
    act(() => language.set('sq'))
    expect(screen.queryByRole('button', { name: /^Po, sot në/ })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Po, tani' }))
    const { trainingSnapshot } = await import('@/data/training')
    await waitFor(async () => expect((await trainingSnapshot(data.store))!.session).not.toBeNull())
    const { nutritionDay } = await import('@/data/nutrition')
    await waitFor(async () => expect((await nutritionDay(data.store, '2026-11-11', data.clock)).dayType).toBe('training'))
    expect(router).toBeDefined()
  })

  it('pas mesnate kreu thotë të cilës ditë janë kaloritë (V207), në të dyja gjuhët', async () => {
    await onboarded()
    data.clock = at(14, 11, 0, 30)
    await renderToday()
    expect(await screen.findByText(/ushqimi i së premtes$/)).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText(/Friday’s food$/)).toBeInTheDocument()
  })

  it('pas mbylljes së sotme: stërvitja e sotme e bërë te ritmi dhe java, e radhës e hëna si rresht', async () => {
    const { train } = await boardWeek()
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    data.clock = at(8, 11, 19)
    await renderToday()
    const next = await screen.findByRole('button', { name: /^Nesër · e hënë, 9 nëntor · Java \d · Stërvitja 2/ })
    expect(next).toHaveTextContent('Shpinë, biceps, bark')
    expect(screen.getByRole('img', { name: /^Sot, e diel 8, e bërë\. stërvitja u bë/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stërvitja, 17:15, e bërë' })).toBeInTheDocument()
    expect(emberButtons()).toEqual([])
    act(() => language.set('en'))
    expect(screen.getByRole('button', { name: /^Tomorrow · Monday, 9 November · Week \d · Workout 2/ })).toHaveTextContent('Back, biceps, abs')
  })

  it('e diela pas 20:00: rrethi "Java jote" hap përmbledhjen e javës dhe bëhet i shikuar; pa kartën e vjetër', async () => {
    const user = userEvent.setup()
    const { train } = await boardWeek()
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    data.clock = at(8, 11, 20, 30)
    const router = await renderToday()
    const ring = await screen.findByRole('list', { name: 'Rrathët e ditës' })
    // Bordi "Sot · E diela": "Java jote", kuizi (java ka 5 fakte nga ushtrimet dhe ushqimet e saj), "A e dije?".
    expect(within(ring).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Si ndihesh?, e re', 'Java jote, e re', 'Kuizi, e re', 'A e dije?, e re'])
    expect(screen.queryByRole('region', { name: 'Java 2 u mbyll' })).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByRole('button', { name: 'Your week, new' })).toBeInTheDocument()
    act(() => language.set('sq'))
    await user.click(screen.getByRole('button', { name: 'Java jote, e re' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/progresi/java/2026-11-02'))
    expect(await data.store.readDevice('stories-seen')).toEqual({ date: '2026-11-08', ids: ['week:2026-11-02'] })
    await act(() => router.navigate('/'))
    expect(await screen.findByRole('button', { name: 'Java jote' })).toBeInTheDocument()
  })

  it('rrethi "Mentori" del vetëm kur ka shënim të javës; hap titullin, tekstin dhe hapat', async () => {
    const user = userEvent.setup()
    const { store } = await boardWeek()
    await renderToday()
    await screen.findByRole('list', { name: 'Rrathët e ditës' })
    expect(screen.queryByRole('button', { name: /^Mentori/ })).not.toBeInTheDocument()
    cleanup()
    await store.put('mentor_notes', { kind: 'raport_javor', title: 'Java 2 shkoi mirë', body: 'Bench Press u ngjit.', steps: ['Rrit 2,5 kg'], sources: [], language: 'sq', period_start: '2026-11-02', period_end: '2026-11-08' })
    await renderToday()
    await user.click(await screen.findByRole('button', { name: 'Mentori, e re' }))
    const sheet = await screen.findByRole('dialog', { name: 'Java 2 shkoi mirë' })
    expect(within(sheet).getByText('Bench Press u ngjit.')).toBeInTheDocument()
    expect(within(sheet).getByText('Rrit 2,5 kg')).toBeInTheDocument()
  })

  it('e hëna e stërvitjes: karta e stërvitjes; grupi kryesor ende i lodhur', async () => {
    const { store, train } = await boardWeek()
    const { skipWorkout } = await import('@/data/training')
    // E diela: gjoksi; pastaj tri stërvitjet e tjera të javës kapërcehen, e radhës është përsëri gjoksi.
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    for (let skipped = 0; skipped < 3; skipped += 1) await skipWorkout(store)
    data.clock = at(9, 11)
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Stërvitja e sotme' })
    expect(banner()).toHaveTextContent('E hënë, 9 nëntor · Faza 1 · Java 3')
    expect(within(card).getByText('Gjoksi: lodhur')).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Fillo stërvitjen'])
    act(() => language.set('en'))
    expect(screen.getByText('Chest: tired')).toBeInTheDocument()
  })

  it('"Mirë se u ktheve" pas 10 ditësh: pa faj, çelësi "Seanca e parë më e lehtë" ndryshon peshat', async () => {
    const user = userEvent.setup()
    await boardWeek()
    data.clock = at(15, 11)
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Mirë se u ktheve' })
    expect(card).toHaveTextContent('10 ditë pa stërvitje. Ndodh. Programi të pret aty ku e le.')
    expect(within(card).getByText('Sot · 17:15 · Stërvitja 1')).toBeInTheDocument()
    const lighter = within(card).getByRole('switch', { name: /^Seanca e parë më e lehtë/ })
    expect(lighter).toBeChecked()
    expect(within(card).getByText((_, element) => element?.tagName === 'SPAN' && element.textContent === 'Peshat 90%. Bench Press 55 × 9–⁠11 në vend të 62,5.')).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Fillo stërvitjen'])
    expect(screen.queryByRole('button', { name: 'Kapërce këtë stërvitje' })).not.toBeInTheDocument()

    await user.click(lighter)
    await waitFor(() => expect(within(card).getByRole('switch', { name: /^Seanca e parë më e lehtë/ })).not.toBeChecked())
    expect(within(card).getByText('Peshat e javës, si në program.')).toBeInTheDocument()
    const { lighterFirstSession } = await import('@/data/welcome-back')
    expect(await lighterFirstSession(data.store)).toBe(false)

    act(() => language.set('en'))
    const english = screen.getByRole('region', { name: 'Welcome back' })
    expect(english).toHaveTextContent('10 days without training. It happens. Your programme is waiting where you left it.')
    expect(within(english).getByRole('switch', { name: /^Lighter first session/ })).not.toBeChecked()
    expect(within(english).getByText('The week’s weights, as in the programme.')).toBeInTheDocument()
  })

  it('para setit të parë: Java 0, zgjidh peshën, "Fillo stërvitjen e parë"', async () => {
    await onboarded()
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Stërvitja e sotme' })
    expect(banner()).toHaveTextContent('E diel, 8 nëntor · Java 0')
    // Rripi i javës thotë të njëjtën javë si kreu (jo "Java 1" e bllokut me një javë).
    expect(screen.getByRole('region', { name: 'Java 0' })).toBeInTheDocument()
    expect(within(card).getByText('Bench Press: zgjidh peshën ku mbyll 12–⁠15.')).toBeInTheDocument()
    expect(within(card).getByText('9 ushtrime · ~45 min')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Kalori: 0 nga/ })).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Fillo stërvitjen e parë'])
    act(() => language.set('en'))
    expect(banner()).toHaveTextContent('Sunday, 8 November · Week 0')
    expect(screen.getByText('Bench Press: pick a weight you can lift for 12–⁠15.')).toBeInTheDocument()
    expect(emberButtons().map((button) => button.textContent)).toEqual(['Start your first workout'])
  })

  it('"Kapërce këtë stërvitje": fleta ka dy zgjedhje me nga një fjali; pas kapërcimit "u kapërcye" me "Ktheje", pa prush (V210)', async () => {
    const user = userEvent.setup()
    const { store, train } = await boardWeek()
    // Java 1, e diel: "Stërvitja 1" u bë; të hënën pritet "Stërvitja 2".
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    data.clock = at(9, 11)
    await renderToday()
    await user.click(await screen.findByRole('button', { name: 'Kapërce këtë stërvitje' }))
    const dialog = screen.getByRole('dialog', { name: 'Kapërce këtë stërvitje' })
    expect(within(dialog).getByRole('button', { name: 'Shtyje për nesër' })).toHaveAccessibleDescription('Mbetet stërvitja e radhës. E bën nesër, e martë, 10 nëntor, dhe sot bëhet ditë pushimi.')
    expect(within(dialog).getByRole('button', { name: 'Kapërce' })).toHaveAccessibleDescription('Kalon te stërvitja tjetër. Këtë e kthen sot me "Ktheje" nga ky ekran, ose më vonë me "Ktheje te radha" nga Programi.')
    await user.click(within(dialog).getByRole('button', { name: 'Anulo' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const { todayView } = await import('@/data/today')
    const before = await todayView(store)

    await user.click(screen.getByRole('button', { name: 'Kapërce këtë stërvitje' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kapërce' }))
    const card = await screen.findByRole('region', { name: 'Stërvitja 2 u kapërcye' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(card).toHaveTextContent('Nesër · e martë, 10 nëntor · Stërvitja 3')
    expect(emberButtons()).toEqual([])
    expect(screen.queryByRole('button', { name: /Fillo stërvitjen/ })).not.toBeInTheDocument()
    expect(banner()).toHaveTextContent('Faza 1 · Java 2')
    // Lloji i ditës, orët e vakteve dhe objektivat mbeten siç ishin.
    const after = await todayView(store)
    expect({ trainingDay: after.trainingDay, meals: after.meals, food: after.food }).toEqual({ trainingDay: before.trainingDay, meals: before.meals, food: before.food })
    act(() => language.set('en'))
    expect(screen.getByRole('region', { name: 'Workout 2 skipped' })).toHaveTextContent('Undo')
    act(() => language.set('sq'))

    await user.click(within(card).getByRole('button', { name: 'Ktheje' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Shpinë, biceps, bark' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fillo stërvitjen' })).toBeEnabled()
  })

  it('"u kapërcye" vlen deri në mesnatë; "Shtyje për nesër" nga fleta e lë stërvitjen të radhës (V210)', async () => {
    const user = userEvent.setup()
    const { store, train } = await boardWeek()
    const { skipWorkout } = await import('@/data/training')
    await train(at(8, 11, 17, 15), [{ weightKg: 62.5, reps: 12 }])
    data.clock = at(9, 11, 23, 50)
    await skipWorkout(store)
    data.clock = at(10, 11, 0, 10)
    await renderToday()
    expect(await screen.findByRole('region', { name: 'Stërvitja e sotme' })).toBeInTheDocument()
    expect(screen.queryByText(/u kapërcye/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Kapërce këtë stërvitje' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Shtyje për nesër' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Fillo stërvitjen/ })).not.toBeInTheDocument())
    const { trainingSnapshot } = await import('@/data/training')
    expect((await trainingSnapshot(store))?.plan.dayNumber).toBe(3)
  })

  it('programi i përfunduar: rinis nga Faza 1 ose zgjidh një program tjetër', async () => {
    const user = userEvent.setup()
    const { store } = await boardWeek()
    const [state] = await store.all('program_state')
    await store.put('program_state', { id: state.id, completed_at: at(8, 11).toISOString() })
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Programi u përfundua' })
    expect(card).toHaveTextContent('Shortcut to Size')
    expect(banner()).toHaveTextContent('E diel, 8 nëntor')
    expect(banner()).not.toHaveTextContent('Faza')
    expect(screen.queryByRole('list', { name: 'Java' })).not.toBeInTheDocument()
    expect(screen.getByText('Rinise nga Faza 1: peshat e sugjeruara dalin nga 1RM-të e reja.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Zgjidh një program tjetër' })).toHaveAttribute('href', '/programet')
    act(() => language.set('en'))
    expect(screen.getByRole('heading', { level: 2, name: 'Programme complete' })).toBeInTheDocument()
    // Rezultati është veprimi kryesor (V185); rinisja pranë tij.
    expect(emberButtons()).toEqual([])
    expect(screen.getByRole('link', { name: 'Programme results' })).toHaveAttribute('href', '/programi/rezultati')
    act(() => language.set('sq'))

    await user.click(screen.getByRole('button', { name: 'Rinis nga Faza 1' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Gjoks, triceps, pulpa' })).toBeInTheDocument()
    expect(banner()).toHaveTextContent('Faza 1 · Java 1')
  })

  it('rinisja e një programi pa Javë 0 nis nga blloku i parë, jo nga i dyti (V167b)', async () => {
    const user = userEvent.setup()
    const store = await onboarded()
    const { startTemplate } = await import('@/data/program-start')
    const blocks = { volume: 'Vëllimi', strength: 'Forca', peak: 'Kulmi', deload: 'Ulja' }
    const programId = await startTemplate(store, 'ppl_periodized_6', { program: { ppl_periodized_6: 'PPL' } as never, block: blocks, day: {} })
    const stateOf = async () => (await store.where('program_state', 'program_id', programId))[0]
    const state = await stateOf()
    await store.put('program_state', { id: state.id, completed_at: at(8, 11).toISOString() })
    await renderToday()
    await user.click(await screen.findByRole('button', { name: 'Rinis nga Vëllimi' }))
    await waitFor(async () => expect((await stateOf()).completed_at).toBeNull())
    const restarted = await stateOf()
    expect((await store.get('program_blocks', String(restarted.block_id)))?.position).toBe(0)
  })

  it('"Ktheje" kur një seancë tjetër e hapur ka sete: butoni i ndalur me arsyen; anglisht', async () => {
    const store = await onboarded()
    const { skipWorkout } = await import('@/data/training')
    await skipWorkout(store)
    const [skipped] = await store.all('workout_sessions')
    const other = await store.put('workout_sessions', { program_id: skipped.program_id, run: 1, block_id: skipped.block_id, week: 3, day_id: skipped.day_id, date: skipped.date, status: 'in_progress', started_at: new Date(data.clock.getTime() - 13 * 3_600_000).toISOString() })
    const [exercise] = await store.all('exercises')
    await store.put('set_logs', { session_id: other.id, exercise_id: exercise.id, set_number: 1, weight_kg: 50, reps: 10, logged_at: data.clock.toISOString() })
    // Seanca e hapur nuk është ajo e treguesit dhe u nis para mbi 12 orësh (V264c): Sot mban kartën e kapërcimit.
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Stërvitja 1 u kapërcye' })
    expect(await within(card).findByText('Ke një seancë të hapur me sete. Mbylle atë, pastaj ktheje këtë.')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Ktheje' })).toBeDisabled()
    act(() => language.set('en'))
    expect(within(card).getByText('You have an open session with sets. Finish it, then bring this one back.')).toBeInTheDocument()
    act(() => language.set('sq'))
  })

  it('"Mirë se u ktheve" pas një rinisjeje: pa "Programi të pret aty ku e le"; anglisht', async () => {
    const store = await onboarded()
    const { restartProgram, finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock = at(1, 11, 17)
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
    await finishWorkout(store, sessionId)
    data.clock = at(20, 11, 10)
    await restartProgram(store, (await trainingSnapshot(store))!.blocks[1].id)
    await renderToday()
    expect(await screen.findByText('19 ditë pa stërvitje. Ndodh. Fillo me qetësi.')).toBeInTheDocument()
    expect(screen.queryByText(/Programi të pret/)).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('19 days without training. It happens. Ease back in.')).toBeInTheDocument()
    act(() => language.set('sq'))
  })

  it('pa program aktiv: hap programet', async () => {
    await freshStore()
    await renderToday()
    expect(await screen.findByRole('heading', { level: 2, name: 'Pa program aktiv' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Sot' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Zgjidh programin' })).toHaveAttribute('href', '/programet')
    act(() => language.set('en'))
    expect(screen.getByRole('heading', { level: 2, name: 'No active programme' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose a programme' })).toBeInTheDocument()
  })
})

// "Mirë se erdhe" (V104, bordi "Sot, dita e parë"): tri hapat e javës së parë. Hapat e parë: e shtuna 7 nëntor, 19:30.
describe('Sot · javën e parë', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  async function firstDay(now: Date) {
    const store = await freshStore()
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(store, PROFILE, () => at(7, 11, 19, 30))
    data.clock = now
    return store
  }

  it('dita e parë: tri hapat, stërvitja nesër dhe lidhja te programi, pa veprim në prush; edhe në anglisht', async () => {
    // Pas vaktit të fundit: mëngjesi nesër (V224e).
    await firstDay(at(7, 11, 23, 45))
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Mirë se erdhe' })
    expect(card).toHaveTextContent('Tri hapa për javën e parë. Kjo kartë ikën kur i mbaron.')
    const steps = within(within(card).getByRole('list', { name: 'Hapat e javës së parë' })).getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(steps[0]).toHaveTextContent('Programi është gati')
    expect(steps[0]).toHaveTextContent('Shortcut to Size')
    expect(within(steps[0]).getByRole('img', { name: 'E kryer' })).toBeInTheDocument()
    expect(steps[1]).toHaveTextContent('2Stërvitja e parë: nesër, 17:15')
    expect(steps[1]).toHaveTextContent('Gjoks, triceps, pulpa · 9 ushtrime · ~45 min')
    expect(steps[2]).toHaveTextContent('3Shëno mëngjesin nesër')
    expect(steps[2]).toHaveTextContent('Një prekje: "Si në plan" ose "Çfarë hëngre?"')
    expect(within(card).getByRole('link', { name: 'Shiko stërvitjen e nesërme' })).toHaveAttribute('href', '/programi')
    expect(card.querySelector('.bg-ember')).toBeNull()
    // Karta është e para pas kreut.
    expect(card.compareDocumentPosition(await screen.findByRole('list', { name: 'Rrathët e ditës' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    act(() => language.set('en'))
    expect(screen.getByRole('region', { name: 'Welcome' })).toHaveTextContent('Three steps for your first week.')
    expect(screen.getByText('First workout: tomorrow, 17:15')).toBeInTheDocument()
    expect(screen.getByText('Log breakfast tomorrow')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See tomorrow’s workout' })).toBeInTheDocument()
  })

  it('pas mesnate "nesër" nuk thuhet për mëngjesin e së njëjtës ditë; edhe në anglisht', async () => {
    await firstDay(at(9, 11, 0, 30))
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Mirë se erdhe' })
    expect(card).toHaveTextContent('Stërvitja e parë: sot, 17:15')
    expect(card).toHaveTextContent('3Shëno mëngjesin')
    expect(card).not.toHaveTextContent('nesër')
    act(() => language.set('en'))
    expect(screen.getByRole('region', { name: 'Welcome' })).toHaveTextContent('3Log breakfast')
    expect(screen.queryByText('Log breakfast tomorrow')).not.toBeInTheDocument()
  })

  it('stërvitja e parë sot me orën e kaluar thotë "kur të mundesh", pa orë (V143); edhe në anglisht', async () => {
    await firstDay(at(8, 11, 18, 30))
    await renderToday()
    await screen.findByRole('region', { name: 'Mirë se erdhe' })
    expect(screen.getByText('Stërvitja e parë: sot, kur të mundesh')).toBeInTheDocument()
    expect(screen.queryByText(/Stërvitja e parë: sot, 17:15/)).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('First workout: today, whenever you can')).toBeInTheDocument()
  })

  it('ushqimi i shënuar e kryen hapin 3; stërvitja e mbyllur hapin 2; kur kryhen të tre karta ikën', async () => {
    const store = await firstDay(at(8, 11, 9))
    await renderToday()
    await screen.findByRole('region', { name: 'Mirë se erdhe' })
    expect(screen.getByText('Stërvitja e parë: sot, 17:15')).toBeInTheDocument()
    // V160: dita e stërvitjes nis nga karta, me butonin e vetëm në prush.
    const welcome = screen.getByRole('region', { name: 'Mirë se erdhe' })
    expect(within(welcome).getByRole('button', { name: 'Fillo stërvitjen e parë' })).toHaveClass('bg-ember')
    expect(document.querySelectorAll('.bg-ember')).toHaveLength(1)
    cleanup()

    await store.put('diary_entries', { date: '2026-11-08', meal: 'breakfast_1', food_id: null, grams: 100, kcal: 400, protein_g: 38, carbs_g: 30, fat_g: 10, logged_at: at(8, 11, 8).toISOString() })
    await renderToday()
    expect(await screen.findByText('Ushqimi i parë u shënua')).toBeInTheDocument()
    expect(screen.getByText('Stërvitja e parë: sot, 17:15')).toBeInTheDocument()
    cleanup()

    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock = at(8, 11, 17, 15)
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10, rir: 2 })
    data.clock = at(8, 11, 18, 20)
    await finishWorkout(store, sessionId)
    await renderToday()
    await screen.findByRole('list', { name: 'Rrathët e ditës' })
    expect(screen.queryByRole('region', { name: 'Mirë se erdhe' })).not.toBeInTheDocument()
  })

  it('stërvitja e mbyllur pa ushqim: hapi 2 i kryer dhe butoni shënon vaktin e radhës; edhe në anglisht', async () => {
    const store = await firstDay(at(8, 11, 17, 15))
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10, rir: 2 })
    data.clock = at(8, 11, 18, 20)
    await finishWorkout(store, sessionId)
    await renderToday()
    const card = await screen.findByRole('region', { name: 'Mirë se erdhe' })
    expect(card).toHaveTextContent('Stërvitja e parë u bë')
    // V224e: mbetet vetëm ushqimi, butoni dhe rreshti shënojnë vaktin e radhës të sotëm.
    const links = within(card).getAllByRole('link', { name: /Shëno vaktin pas stërvitjes/ })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/ushqimi?vakti=post_workout', '/ushqimi?vakti=post_workout'])
    expect(card.querySelector('.bg-ember')).toBeNull()
    act(() => language.set('en'))
    expect(within(screen.getByRole('region', { name: 'Welcome' })).getAllByRole('link', { name: /Log the post-workout meal/ })).toHaveLength(2)
  })

  it('del 7 ditë: hapat e parë më 7, ende më 13 (dita e 7-të), jo më 14', async () => {
    await firstDay(at(13, 11, 12))
    await renderToday()
    expect(await screen.findByRole('region', { name: 'Mirë se erdhe' })).toBeInTheDocument()
    cleanup()
    data.clock = at(14, 11, 12)
    await renderToday()
    await screen.findByRole('list', { name: 'Rrathët e ditës' })
    expect(screen.queryByRole('region', { name: 'Mirë se erdhe' })).not.toBeInTheDocument()
  })

  it('mes dy fazave karta e radhës thotë edhe fazën (V266f); edhe në anglisht', async () => {
    const { store } = await boardWeek()
    const [state] = await store.all('program_state')
    const current = await store.get('program_blocks', String(state.block_id))
    const next = (await store.where('program_blocks', 'program_id', String(state.program_id))).find((block) => Number(block.position) === Number(current!.position) + 1)!
    await store.put('program_state', { id: state.id, block_id: next.id, week: 1 })
    await renderToday()
    expect(await screen.findByText(/Faza 2 · Java 1 · Stërvitja/)).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText(/Phase 2 · Week 1 · Workout/)).toBeInTheDocument()
  })
})
