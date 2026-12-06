import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'

// Seanca në Vrull (V2-E1-07). Pranimi: një seancë e plotë e Stërvitjes 1 regjistrohet pa internet
// dhe sinkronizohet; rekordi del në moment. Store i vërtetë mbi IndexedDB në memorie, Supabase i
// rremë (src/test/fake-remote), asnjë kërkesë rrjeti.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`session-${crypto.randomUUID()}`)
  // Ora e store-it ecën një sekondë me çdo lexim, që setet e ruajtura shpejt të kenë radhë të qartë.
  let clock = Date.UTC(2026, 10, 9, 12)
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

/**
 * Faza 1 · Java 2 · Stërvitja 1, si te bordet: Java 0 e kapërcyer, Java 1 me Bench Press
 * 60 × 13, 12, 11, 10 + 4 (e1RM 86,0) dhe Standing Calf Raise 70 × 30 (pa e1RM).
 */
async function atPhaseOneWeekTwo() {
  const { finishWorkout, saveSet, skipWorkout, startWorkout, trainingSnapshot } = await import('@/data/training')
  const { store } = data
  for (let day = 0; day < 4; day++) await skipWorkout(store)
  const java1 = await startWorkout(store)
  const snapshot = (await trainingSnapshot(store))!
  const slotOf = (name: string) => snapshot.plan.slots.find((slot) => snapshot.exercises[slot.exerciseId].name === name)!
  const bench = slotOf('Bench Press')
  for (const [setNumber, reps] of [[1, 13], [2, 12], [3, 11]]) await saveSet(store, { sessionId: java1, slot: bench, setNumber, weightKg: 60, reps })
  await saveSet(store, { sessionId: java1, slot: bench, setNumber: 4, weightKg: 60, reps: 10, technique: 'rest_pause', segments: [{ weightKg: 60, reps: 4 }] })
  await saveSet(store, { sessionId: java1, slot: slotOf('Standing Calf Raise'), setNumber: 1, weightKg: 70, reps: 30 })
  await finishWorkout(store, java1)
  for (let day = 0; day < 3; day++) await skipWorkout(store)
  return { bench, calf: slotOf('Standing Calf Raise'), sessionId: await startWorkout(store) }
}

async function renderApp(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}


const setGroup = (name: string | RegExp) => screen.findByRole('group', { name })
const table = (name = 'Setet e ushtrimit') => within(screen.getByRole('region', { name })).getAllByRole('listitem')

// Njësia e peshës lb (V115): pesha e sugjeruar bie te hapi në lb, shufra ecën me 5 lb dhe baza ruan kg.
describe('seanca me lb (V115)', () => {
  beforeEach(async () => {
    await reset()
    weightUnit.set('lb')
  })
  afterEach(() => {
    weightUnit.set('kg')
    language.set('sq')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('pesha e sugjeruar është shumëfish i 5 lb, +5 lb për shufrën dhe ruajtja si kg', async () => {
    await atPhaseOneWeekTwo()
    const user = userEvent.setup({ delay: null })
    await renderApp()

    const group = await setGroup(/^Seti 1: [\d,]+ lb, 9 përsëritje$/)
    const start = Number(/Seti 1: ([\d,]+) lb/.exec(group.getAttribute('aria-label')!)![1].replace(',', '.'))
    // 62,5 kg = 137,8 lb: poshtë te hapi 5 lb është 135 lb (në kg 61,23).
    expect(start % 5).toBeCloseTo(0, 1)
    expect(start).toBe(135)
    expect(screen.getByRole('button', { name: 'Rrit peshën me 5 lb' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 5 lb' }))
    expect(await setGroup('Seti 1: 140 lb, 9 përsëritje')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await waitFor(async () => {
      const saved = (await data.db.set_logs.toArray()).filter((set) => set.weight_kg === 63.5)
      expect(saved.length).toBeGreaterThan(0)
    })
    // 140 lb × 0,45359237 = 63,50 kg: ruhet si kg, rrumbullakuar në 2 shifra.
    expect(await screen.findByText(`Seti 1 u ruajt · 140 × 9`)).toBeInTheDocument()
  })

  it('tastiera shkruan lb dhe ruan kg; pesha e javës dhe "Herën e kaluar" shfaqen në lb', async () => {
    await atPhaseOneWeekTwo()
    const user = userEvent.setup({ delay: null })
    await renderApp()
    await setGroup(/^Seti 1: 135 lb/)
    // "Herën e kaluar" 60 kg = 132,3 lb
    expect(within(table()[0]).getByText(/^Herën e kaluar · /)).toHaveTextContent('Herën e kaluar · 132,3 × 13')
    await user.click(screen.getByRole('button', { name: 'Shkruaj peshën, 135 lb' }))
    const sheet = screen.getByRole('dialog', { name: 'Pesha' })
    // Shufra dhe disqet janë në kg: me lb nuk shfaqen.
    expect(sheet).not.toHaveTextContent('Shufra')
    expect(sheet).toHaveTextContent('135lb')
    await user.keyboard('{Backspace}{Backspace}{Backspace}225{Enter}')
    expect(await setGroup('Seti 1: 225 lb, 9 përsëritje')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj setin' }))
    await waitFor(async () => expect((await data.db.set_logs.toArray()).some((set) => set.weight_kg === 102.06)).toBe(true))
  })

  it('anglisht: lb te seti dhe te hapi', async () => {
    language.set('en')
    await atPhaseOneWeekTwo()
    await renderApp()
    expect(await setGroup('Set 1: 135 lb, 9 reps')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Increase weight by 5 lb' })).toBeInTheDocument()
    expect(within(table('Sets for this exercise')[0]).getByText(/^Last time · /)).toHaveTextContent('Last time · 132.3 × 13')
  })
})
