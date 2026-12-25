import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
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

const templateNames = {
  program: { shortcut_to_size: 'Shortcut to Size', full_body_3: 'Full body 3 ditë', upper_lower_4: 'Upper/Lower 4 ditë', home_basics_3: 'Bazat në shtëpi', full_body_glutes_3: 'Full body me theks te këmbët dhe vithet', ppl_6: 'Push/Pull/Legs', upper_lower_glutes_4: 'Upper/Lower me theks poshtë', ppl_periodized_6: 'Push/Pull/Legs me periodizim', powerbuilding_5: 'Powerbuilding', glutes_legs_5: 'Këmbët dhe vithet, 5 ditë' },
  block: { base: 'Bazat', strength: 'Forca' },
  day: { upperA: 'Sipër A', lowerA: 'Poshtë A', upperB: 'Sipër B', lowerB: 'Poshtë B' },
}
