import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Seanca në Vrull (V2-E1-07). Pranimi: një seancë e plotë e Stërvitjes 1 regjistrohet pa internet
// dhe sinkronizohet; rekordi del në moment. Store i vërtetë mbi IndexedDB në memorie, Supabase i
// rremë (src/test/fake-remote), asnjë kërkesë rrjeti.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-${crypto.randomUUID()}`)
  // Ora e store-it ecën një sekondë me çdo lexim, që setet e ruajtura shpejt të kenë radhë të qartë.
  // Orë e fiksuar në mes të ditës (roja e orës, docs/MESIMET.md › Provat): dita e ushqimit nuk ndërrohet gjatë provës.
  let clock = Date.parse('2026-12-07T12:00:00')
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

// Pamja e ditës (V50) vjen nga gatishmëria; këtu e zgjedh prova, që seanca të provohet edhe në ditë të lodhur.
const dayMode = vi.hoisted(() => ({ value: 'normal' as 'normal' | 'tired' | 'energetic' }))
vi.mock('@/data/day-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/data/day-mode')>()),
  dayModeNow: async () => dayMode.value,
}))

// Dridhjet (SPEC §0.3c): e lehtë te çdo ruajtje, e rëndë në vend të saj kur seti jep rekord.
const pulses = vi.hoisted(() => ({ save: vi.fn(() => Promise.resolve()), record: vi.fn(() => Promise.resolve()) }))
vi.mock('./session-motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./session-motion')>()),
  savePulse: pulses.save,
  recordPulse: pulses.record,
}))

const fetchSpy = vi.spyOn(globalThis, 'fetch')

async function reset() {
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  // Tabelat zbrazen vërtet: fshirja e butë rresht për rresht linte programet e provave të mëparshme
  // në bazë, dhe çdo lexim i ekranit i kalonte të gjitha (provat ngadalësoheshin një nga një).
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  pulses.save.mockClear()
  pulses.record.mockClear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
}

/** Java 2 · Stërvitja 1, ku Bench Press dhe Incline Bench Press (të dy me histori) janë superset A. */
async function supersetSession() {
  const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  const { store } = data
  for (let day = 0; day < 4; day++) await skipWorkout(store)
  const java1 = await startWorkout(store)
  const [bench, incline] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId: java1, slot: bench, setNumber: 1, weightKg: 60, reps: 13 })
  await saveSet(store, { sessionId: java1, slot: incline, setNumber: 1, weightKg: 40, reps: 12 })
  await finishWorkout(store, java1)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  for (const slot of [bench, incline]) await store.put('program_slots', { id: slot.slotId, superset_group: 1 })
  await startWorkout(store)
  return { bench, incline }
}

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

describe('seanca me superset (V110)', () => {
  beforeEach(reset)
  afterEach(() => {
    language.set('sq')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('A1 pa pushim, A2 me pushimin pas raundit, kthimi te A1 pa kartën "ushtrim i ri"', async () => {
    await supersetSession()
    const user = userEvent.setup()
    await renderApp()

    expect(await heading('Bench Press')).toBeInTheDocument()
    expect(screen.getByText('Superset A · 1 nga 2')).toBeInTheDocument()
    expect(screen.getByText('Pastaj: Incline Bench Press, pa pushim')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))

    // Pa pushim: seti 1 i A2 del direkt.
    expect(await heading('Incline Bench Press')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.getByText('Superset A · 2 nga 2')).toBeInTheDocument()
    expect(screen.getByText(/^Pas raundit: pushim \d+:\d\d$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))

    // Pas A2 nis pushimi i slotit; seti që vjen është A1, pa kartën e ushtrimit të ri.
    expect(await screen.findByRole('timer')).toBeInTheDocument()
    expect(screen.getByText('Pastaj · seti 2 nga 4')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.queryByText('Ushtrim i ri')).not.toBeInTheDocument()
  })

  it('anglisht: çipi dhe rreshti i raundit', async () => {
    language.set('en')
    await supersetSession()
    await renderApp()
    expect(await heading('Bench Press')).toBeInTheDocument()
    expect(screen.getByText('Superset A · 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('Next: Incline Bench Press, no rest')).toBeInTheDocument()
  })
})
