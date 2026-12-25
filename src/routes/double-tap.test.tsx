import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { installDoubleTapGuard } from '@/lib/double-tap'
import { tap } from '@/test/tap'
import { sampleWeek, TODAY } from './programme-test-setup'

// Prekja e dyfishtë te ekranet e vërteta, me rojën e instaluar si te `main.tsx`: prekja e dytë (120 ms më pas,
// te e njëjta pikë) bie mbi atë që sapo doli dhe nuk bën asgjë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, clock: { date: new Date(2026, 10, 8, 9, 0) } }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`double-tap-${crypto.randomUUID()}`)
  let ticks = 0
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(data.clock.date.getTime() + ++ticks * 1000) })
  data.store = store
  data.db = db
  return {
    store,
    useAppUpdate: () => ({ status: 'idle' }),
    updater: {},
    db,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})
vi.mock('@/lib/rest-alarm', () => ({ prepareRestNotifications: async () => {}, restNotificationsPrompt: async () => false }))

let remove = () => {}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: TODAY })
  await import('@/data/app-data')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await sampleWeek(data.store, data.clock)
  remove = installDoubleTapGuard()
})
afterEach(() => {
  cleanup()
  remove()
  vi.useRealTimers()
})

async function renderAt(...entries: string[]) {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: entries })
  render(<RouterProvider router={router} />)
  return router
}

const find = (name: string | RegExp) =>
  screen.findByRole("button", { name }, { timeout: 8000 }).catch(() => {
    throw new Error(`Pa ${name}: ${document.body.textContent?.slice(0, 600)} || ${[...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent).join("; ")}`)
  })
/** Sa i duhet një veprimi të prekjes së dytë të duket, po të kalonte. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 300))
const openSession = async () => (await data.store.all('workout_sessions')).find((row) => row.status === 'in_progress')

/** Seanca e hapur ku mbeten vetëm `left` setet e fundit të planit. */
async function sessionNearEnd(left: number) {
  const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  const sessionId = await startWorkout(data.store)
  const { plan } = (await trainingSnapshot(data.store))!
  const sets = plan.slots.flatMap((slot) => Array.from({ length: slot.sets }, (_, index) => ({ slot, setNumber: index + 1 })))
  for (const { slot, setNumber } of sets.slice(0, sets.length - left)) await saveSet(data.store, { sessionId, slot, setNumber, weightKg: 40, reps: 10 })
  return { sessionId, plan }
}

describe('prekja e dyfishtë te ekranet', () => {
  it('"Ktheje te radha" nuk e nis stërvitjen', async () => {
    // Ekrani i seancës ngarkohet me `import()`: pa e pasur gati, adresa s'do të ndërronte brenda pritjes.
    await import('./session')
    const { skipWorkout, startWorkout, programView } = await import('@/data/training')
    const before = new Set((await data.store.all('workout_sessions')).map((row) => row.id))
    await skipWorkout(data.store)
    const skipped = (await data.store.all('workout_sessions')).find((row) => !before.has(row.id))!
    // Seancë bosh e hapur e stërvitjes së radhës, si te gjetja.
    await startWorkout(data.store)
    const view = (await programView(data.store))!
    const router = await renderAt(`/programi/${view.pointer!.blockId}/${skipped.week}/${skipped.day_id}`)
    await tap(await find('Ktheje te radha'), 1000)
    await tap(await find(/^(Fillo|Vazhdo) stërvitjen$/), 1120)
    await settle()
    expect(router.state.location.pathname).not.toBe('/seanca')
  })

  it('seti i fundit nuk e mbyll stërvitjen pa "Kontrollo setet"', async () => {
    await sessionNearEnd(1)
    const router = await renderAt('/seanca')
    await tap(await find('Ruaj setin'), 1000)
    await tap(await find(/^Ruaj segmentin ·/), 2000)
    await tap(await find('Mbyll stërvitjen'), 2120)
    await settle()
    expect(router.state.location.pathname).toBe('/seanca')
    expect(await openSession()).toBeDefined()
  })

  it('"Ruaj setin" nuk e kapërcen segmentin e drop set-it', async () => {
    const { programView, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
    const { skippedSegments } = await import('@/data/session-skips')
    // Java 3 ka drop set te seti i fundit.
    while ((await programView(data.store))!.pointer!.week !== 3) await skipWorkout(data.store)
    const sessionId = await startWorkout(data.store)
    const [bench] = (await trainingSnapshot(data.store))!.plan.slots
    for (let setNumber = 1; setNumber < bench.sets; setNumber++) await saveSet(data.store, { sessionId, slot: bench, setNumber, weightKg: 60, reps: 8 })
    await renderAt('/seanca')
    await tap(await find('Ruaj setin'), 1000)
    await tap(await find('Kapërce segmentin'), 1120)
    await settle()
    expect(screen.getByRole('button', { name: 'Kapërce segmentin' })).toBeInTheDocument()
    expect(await skippedSegments(data.store, sessionId)).toEqual([])
  })

  it('"Mbyll stërvitjen" nuk hap shtrirjen, dhe "Mbaro" nuk hap Ushqimin', async () => {
    await import('./nutrition')
    await sessionNearEnd(0)
    const router = await renderAt('/seanca')
    await tap(await find('Mbyll stërvitjen'), 1000)
    const stretch = await waitFor(() => {
      const link = document.querySelector('a[href^="/shtrirja"]')
      expect(link).not.toBeNull()
      return link!
    })
    await tap(stretch, 1120)
    await settle()
    expect(router.state.location.pathname).toContain('/mbyllja/')
    await tap(await find('Mbaro'), 2000)
    await tap(await screen.findByRole('link', { name: 'Ushqimi' }), 2120)
    await settle()
    expect(router.state.location.pathname).toBe('/')
  })

  it('"Zhbëj" nuk prek hapësit e përsëritjeve', async () => {
    const { startWorkout } = await import('@/data/training')
    await startWorkout(data.store)
    await renderAt('/seanca')
    await tap(await find('Ruaj setin'), 1000)
    await tap(await find('Zhbëj setin 1'), 2000)
    const plus = await find('Rrit përsëritjet')
    const reps = () => plus.closest('[role="group"]')!.textContent
    const before = reps()
    await tap(plus, 2120)
    await settle()
    expect(reps()).toBe(before)
  })

  it('"Fshi programin" pyet para se të fshijë', async () => {
    const { createFromTemplate } = await import('@/data/program-editor')
    const programId = await createFromTemplate(data.store, 'upper_lower_4', templateNames)
    await renderAt(`/programi/editori/${programId}`)
    await tap(await find('Më shumë për programin'), 1000)
    await tap(await find(/^Fshi programin/), 2000)
    const sheet = await screen.findByRole('dialog', { name: 'Fshi programin' })
    await tap(within(sheet).getByRole('button', { name: 'Fshi programin' }), 2120)
    await settle()
    expect(await data.store.get('programs', programId)).toMatchObject({ deleted_at: null })
  })

  it('dy prekje te "Kopjo programin" bëjnë një kopje (e njëjta gjë kalon rojën, e ndal `busy`)', async () => {
    const { createFromTemplate } = await import('@/data/program-editor')
    const programId = await createFromTemplate(data.store, 'upper_lower_4', templateNames)
    const before = (await data.store.all('programs')).length
    await renderAt(`/programi/editori/${programId}`)
    await tap(await find('Më shumë për programin'), 1000)
    const copy = await find(/^Kopjo programin/)
    await tap(copy, 2000)
    await tap(copy, 2120)
    await settle()
    expect(await data.store.all('programs')).toHaveLength(before + 1)
  })

  it('"Hiq ndryshimet" nuk hap "Shto ushtrim"', async () => {
    const { createFromTemplate, programEditor } = await import('@/data/program-editor')
    const view = (await programEditor(data.store, await createFromTemplate(data.store, 'upper_lower_4', templateNames)))!
    const [day] = view.days
    const dayPath = `/programi/editori/${view.id}/dita/${day.id}`
    const router = await renderAt(dayPath, `/programi/editori/${view.id}/sloti/${day.slots[0].id}`)
    await tap(await find('Një set më shumë'), 1000)
    await tap(screen.getByRole('button', { name: 'Mbrapa te dita' }), 2000)
    await tap(await find('Hiq ndryshimet'), 3000)
    await tap(await find(/^Shto ushtrim/), 3120)
    await settle()
    expect(router.state.location.search).toBe('')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('"Ruaj peshën" nuk i pranon peshat e javës', async () => {
    // Një propozim i dytë, që "Prano peshat" të mbetet pas ndryshimit të Bench Press.
    const { saveSet, trainingSnapshot } = await import('@/data/training')
    const [, incline] = (await trainingSnapshot(data.store))!.plan.slots
    const last = (await data.store.all('workout_sessions')).filter((row) => row.status === 'completed').at(-1)!
    await saveSet(data.store, { sessionId: last.id, slot: incline, setNumber: 1, weightKg: 40, reps: 10 })
    const router = await renderAt('/programi', '/programi/peshat')
    await tap(await find('Ndrysho peshën e Bench Press'), 1000)
    const sheet = await screen.findByRole('dialog', { name: 'Bench Press' })
    await tap(within(sheet).getByRole('button', { name: 'Ruaj peshën' }), 2000)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await tap(await find('Prano peshat'), 2120)
    await settle()
    expect(router.state.location.pathname).toBe('/programi/peshat')
    expect((await data.store.all('week_weights')).filter((row) => row.status === 'accepted')).toEqual([])
  })
})

/** Prekjet e qëllimshme me radhë dhe mbulesat (gjetjet e kontrollit të dytë), te ekranet e vërteta. */
describe('prekja e shpejtë me radhë te ekranet', () => {
  it('katër prekje te rrethi i ujit te Sot janë katër gota', async () => {
    await renderAt('/')
    const ring = await find(/Shto 250\sml ujë/)
    for (const at of [1000, 1120, 1240, 1360]) await tap(ring, at)
    await waitFor(async () => expect(await data.store.all('water_logs')).toHaveLength(4))
  })

  it('katër prekje te "Muaji i kaluar" te Historiku kthejnë katër muaj', async () => {
    const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    data.clock.date = new Date(2026, 5, 1, 17, 0)
    const sessionId = await startWorkout(data.store)
    const [bench] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot: bench, setNumber: 1, weightKg: 40, reps: 10 })
    await finishWorkout(data.store, sessionId)
    data.clock.date = TODAY
    const router = await renderAt('/progresi/historiku')
    const previous = await find(/^Muaji i kaluar/)
    for (const at of [1000, 1120, 1240, 1360]) await tap(previous, at)
    await waitFor(() => expect(router.state.location.search).toBe('?muaji=2026-07'))
    const next = await find(/^Muaji tjetër/)
    for (const at of [1480, 1600]) await tap(next, at)
    // Shigjeta tjetër e ka shenjën e vet: e para prej tyre bie si prekje e dytë mbi diçka tjetër.
    await waitFor(() => expect(router.state.location.search).toBe('?muaji=2026-07'))
    for (const at of [3000, 3120]) await tap(next, at)
    await waitFor(() => expect(router.state.location.search).toBe('?muaji=2026-09'))
  })

  it('ditët te Ushqimi dhe muajt te raporti: prekjet me radhë numërohen të gjitha', async () => {
    const router = await renderAt('/ushqimi')
    const previous = await find('Dita e kaluar')
    for (const at of [1000, 1120, 1240]) {
      await tap(previous, at)
      await settle()
    }
    expect(router.state.location.search).toBe('?data=2026-11-05')
    await act(() => router.navigate('/progresi/muaji/2026-11'))
    for (const at of [3000, 3120, 3240]) {
      await tap(await screen.findByRole('link', { name: 'Muaji i kaluar' }), at)
      await settle()
    }
    expect(router.state.location.pathname).toBe('/progresi/muaji/2026-08')
  })

  it('tri prekje te "+" i një ushqimi janë tri porcione, edhe pse butoni ndërrohet pas së parës', async () => {
    const { createCustomFood } = await import('@/data/foods')
    const { setFavorite } = await import('@/data/quick-food')
    const yogurt = await createCustomFood(data.store, { name: 'Kos', kcal: 60, proteinG: 3.5, carbsG: 4.7, fatG: 3.3, servingG: 200, servingLabel: '1 gotë' })
    await setFavorite(data.store, yogurt, 200)
    await renderAt('/ushqimi/shto/lunch')
    await tap(await find('Shto Kos në shportë'), 1000)
    for (const at of [1200, 1400]) await tap(await find('Një porcion më shumë: Kos'), at)
    expect(await screen.findByRole('group', { name: 'Kos: 3 në shportë' })).toBeInTheDocument()
    // "−" nuk e ka shenjën e "+".
    await tap(await find('Një porcion më pak: Kos'), 1500)
    expect(screen.getByRole('group', { name: 'Kos: 3 në shportë' })).toBeInTheDocument()
  })

  it('dy prekje te "Si në plan" i vaktit të radhës shënojnë vetëm atë vakt', async () => {
    const { currentFoodDate } = await import('@/data/nutrition')
    const date = await currentFoodDate(data.store, TODAY)
    const logged = async () => new Set((await data.store.where('diary_entries', 'date', date)).filter((row) => !row.deleted_at).map((row) => row.meal))
    await renderAt('/ushqimi')
    const card = () =>
      waitFor(() => {
        const element = document.querySelector<HTMLElement>('[aria-labelledby="next-meal"]')
        expect(element).not.toBeNull()
        return element!
      })
    const first = within(await card()).getByRole('button', { name: 'Si në plan' })
    const meal = (await card()).querySelector('h2')!.textContent
    await tap(first, 1000)
    await waitFor(async () => expect((await card()).querySelector('h2')!.textContent).not.toBe(meal))
    await tap(within(await card()).getByRole('button', { name: 'Si në plan' }), 1150)
    await settle()
    expect([...(await logged())]).toHaveLength(1)
    // Me qëllim, më vonë: vakti i radhës shënohet.
    await tap(within(await card()).getByRole('button', { name: 'Si në plan' }), 2000)
    await waitFor(async () => expect([...(await logged())]).toHaveLength(2))
  })

  it('suplementi i njëjtë te grupi i radhës nuk shënohet nga prekja e dytë', async () => {
    const { saveSupplement } = await import('@/data/supplements')
    await saveSupplement(data.store, { name: 'Magnez', kind: 'capsule', doseAmount: 1, doseUnit: 'capsule', scoopG: null, timing: ['breakfast_1', 'lunch'], macros: null, countsAsFood: false })
    await renderAt('/ushqimi')
    const chip = () => find(/Magnez/)
    await tap(await chip(), 1000)
    await settle()
    await tap(await chip(), 1150)
    await settle()
    expect(await data.store.all('supplement_logs')).toHaveLength(1)
  })

  it('dy prekje mbi sfondin e fletës së ujit nuk shtojnë gotën poshtë', async () => {
    const router = await renderAt('/ushqimi', '/ushqimi?fleta=uji')
    await screen.findByRole('dialog')
    await tap(document.querySelector('.bg-scrim')!, 1000)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await tap(await find(/^Shto 250\sml ujë/), 1150)
    await settle()
    expect(await data.store.all('water_logs')).toEqual([])
    expect(router.state.location.search).toBe('')
  })

  it('rrethi i muskulit te "Krijo ushtrim" kalon nëpër gjendjet me prekje të shpejta', async () => {
    await renderAt('/programi/biblioteka/krijo')
    const [chip] = await screen.findAllByRole('button', { name: /: pa zgjedhur$/ })
    for (const at of [1000, 1120]) await tap(chip, at)
    expect(chip.getAttribute('aria-label')).toMatch(/: ndihmës/)
  })
  it('tri prekje te "+" i Listës së Vrullit janë tri porcione, dhe rreshti mbetet në vend', async () => {
    const { createCustomFood } = await import('@/data/foods')
    await createCustomFood(data.store, { name: 'Patate e nënës', kcal: 90, proteinG: 2, carbsG: 20, fatG: 0.1 })
    await renderAt('/ushqimi/shto/lunch?q=patate')
    const listed = () => screen.getByRole('region', { name: 'Lista e Vrullit' })
    const second = await waitFor(() => within(listed()).getAllByRole('button', { name: /^Shto .* në shportë$/ })[1], { timeout: 8000 })
    const food = second.getAttribute('aria-label')!.replace(/^Shto (.*) në shportë$/, '$1')
    const rows = () => within(listed()).getAllByRole('listitem').length
    const before = rows()
    await tap(second, 1000)
    for (const at of [1200, 1400]) {
      await settle()
      await tap(screen.getByRole('button', { name: `Një porcion më shumë: ${food}` }), at)
    }
    await settle()
    expect(screen.getByRole('group', { name: `${food}: 3 në shportë` })).toBeInTheDocument()
    expect(listed()).toContainElement(screen.getByRole('group', { name: `${food}: 3 në shportë` }))
    expect(rows()).toBe(before)
    expect(within(screen.getByRole('region', { name: 'Të tuat' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('tri prekje te e njëjta pikë nuk e regjistrojnë vaktin nga rripi që sapo doli', async () => {
    const { createCustomFood } = await import('@/data/foods')
    const { setFavorite } = await import('@/data/quick-food')
    const yogurt = await createCustomFood(data.store, { name: 'Kos', kcal: 60, proteinG: 3.5, carbsG: 4.7, fatG: 3.3, servingG: 200, servingLabel: '1 gotë' })
    await setFavorite(data.store, yogurt, 200)
    const router = await renderAt('/ushqimi/shto/lunch')
    await tap(await find('Shto Kos në shportë'), 1000)
    const submit = await find(/^Shto te Dreka/)
    for (const at of [1200, 1400]) await tap(submit, at)
    await settle()
    expect(router.state.location.pathname).toBe('/ushqimi/shto/lunch')
    expect(await data.store.all('diary_entries')).toEqual([])
    // Me qëllim, më vonë.
    await tap(submit, 2200)
    await waitFor(async () => expect(await data.store.all('diary_entries')).toHaveLength(1))
  })

  it('dy klikime radhazi te "Si në plan" i një vakti të kaluar e shënojnë një herë', async () => {
    vi.setSystemTime(new Date(2026, 10, 8, 16, 30))
    data.clock.date = new Date(2026, 10, 8, 16, 30)
    await renderAt('/ushqimi')
    const [button] = await screen.findAllByRole('button', { name: /^Si në plan: / }, { timeout: 8000 })
    fireEvent.click(button)
    fireEvent.click(button)
    await settle()
    await settle()
    const rows = await data.store.all('diary_entries')
    const keys = rows.map((row) => `${row.meal}|${row.food_id}|${row.grams}`)
    expect(rows.length).toBeGreaterThan(0)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('prekja e dytë te pika e një vakti te Sot nuk e mbyll fletën që doli', async () => {
    await import('./nutrition')
    const router = await renderAt('/')
    const area = await waitFor(
      () => {
        const element = document.querySelector('.touch-pan-y')
        expect(element).not.toBeNull()
        return element!
      },
      { timeout: 8000 },
    )
    const point = { clientX: 180, clientY: 730, pointerId: 1, pointerType: 'touch', button: 0 }
    fireEvent.pointerDown(area, point)
    fireEvent.pointerUp(area, point)
    const click = createEvent.click(area, { ...point, detail: 1 })
    Object.defineProperty(click, 'timeStamp', { value: 1000 })
    await act(async () => void fireEvent(area, click))
    await screen.findByRole('dialog', {}, { timeout: 8000 })
    await tap(document.querySelector('.bg-scrim')!, 1150)
    await settle()
    expect(router.state.location.search).toMatch(/^\?vakti=/)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

const templateNames = {
  program: { shortcut_to_size: 'Shortcut to Size', full_body_3: 'Full body 3 ditë', upper_lower_4: 'Upper/Lower 4 ditë', home_basics_3: 'Bazat në shtëpi', full_body_glutes_3: 'Full body me theks te këmbët dhe vithet', ppl_6: 'Push/Pull/Legs', upper_lower_glutes_4: 'Upper/Lower me theks poshtë', ppl_periodized_6: 'Push/Pull/Legs me periodizim', powerbuilding_5: 'Powerbuilding', glutes_legs_5: 'Këmbët dhe vithet, 5 ditë' },
  block: { base: 'Bazat', strength: 'Forca' },
  day: { upperA: 'Sipër A', lowerA: 'Poshtë A', upperB: 'Sipër B', lowerB: 'Poshtë B' },
}
