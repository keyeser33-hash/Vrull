import { act, cleanup, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Mbyllja e seancës, Vala 14: shënimi i trajnerit pas pllakave (V158) dhe medalja e seancave në krye (V159).
// Store i vërtetë me Shortcut to Size nga e hëna 2 nëntor 2026 dhe orë të fiksuar.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase, clock: new Date(2026, 10, 1, 8, 0) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`summary-coach-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  data.db = db
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

/** Stërvitja e radhës në datën e dhënë, me setet e Bench Press (sloti i parë). */
async function train(date: string, sets: [weightKg: number, reps: number][]) {
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  data.clock = at(date, '18:00')
  const sessionId = await startWorkout(data.store)
  const [bench] = (await trainingSnapshot(data.store))!.plan.slots
  for (const [index, [weightKg, reps]] of sets.entries()) await saveSet(data.store, { sessionId, slot: bench, setNumber: index + 1, weightKg, reps })
  data.clock = at(date, '19:00')
  await finishWorkout(data.store, sessionId)
  return sessionId
}

async function onboarded() {
  const { completeOnboarding } = await import('@/data/profile')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  await (await import('@/test/fake-remote')).pullOnce(data.db, '11111111-1111-4111-8111-111111111111')
  data.clock = at('2026-11-01', '08:00')
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.clock)
}

async function renderSummary(sessionId: string) {
  const { SessionSummaryPage } = await import('./session-summary')
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Sot</p> },
      { path: '/seanca/mbyllja/:sessionId', element: <SessionSummaryPage /> },
    ],
    { initialEntries: [`/seanca/mbyllja/${sessionId}`] },
  )
  render(<RouterProvider router={router} />)
}

beforeAll(async () => {
  await import('@/data/app-data')
})

afterEach(async () => {
  cleanup()
  await act(() => language.set('sq'))
})

describe('shënimi i trajnerit', () => {
  /** Faza 1 · Java 1 me Bench Press 60 × 13, pastaj Java 2 me 62,5 × 12 (e1RM-ja rritet). */
  async function weekTwo() {
    const { skipWorkout } = await import('@/data/training')
    await onboarded()
    data.clock = at('2026-11-02', '08:00')
    for (let day = 0; day < 4; day++) await skipWorkout(data.store) // Java 0
    await train('2026-11-09', [[60, 13]])
    for (let day = 0; day < 3; day++) await skipWorkout(data.store)
    return train('2026-11-16', [
      [62.5, 12],
      [62.5, 11],
    ])
  }

  it('pas pllakave: përparimi kundrejt herës së kaluar dhe pesha e herës tjetër', async () => {
    const sessionId = await weekTwo()
    await renderSummary(sessionId)
    const card = (await screen.findByRole('heading', { name: 'Shënimi i trajnerit' })).closest('section')!
    expect(within(card).getByText('Bench Press: e1RM +1,5 kg nga herën e kaluar')).toBeInTheDocument()
    expect(within(card).getByText(/^Herën tjetër: Bench Press \d+(,\d+)? kg × \d+–\d+$/)).toBeInTheDocument()
  })

  it('në lb një shifër pas presjes te të dy rreshtat (V270g)', async () => {
    const { weightUnit } = await import('@/lib/weight-unit')
    const sessionId = await weekTwo()
    weightUnit.set('lb')
    try {
      await renderSummary(sessionId)
      const card = (await screen.findByRole('heading', { name: 'Shënimi i trajnerit' })).closest('section')!
      expect(within(card).getByText(/^Herën tjetër: Bench Press \d+(,\d)? lb ×/)).toBeInTheDocument()
    } finally {
      weightUnit.set('kg')
    }
  })

  it('12–15 → 9–11 pa rritje të e1RM-së: pa rreshtin e parë; Faza 2 krahasohet me Fazën 1 me emër (V169c)', async () => {
    const { skipWorkout } = await import('@/data/training')
    await onboarded()
    data.clock = at('2026-11-02', '08:00')
    for (let day = 0; day < 4; day++) await skipWorkout(data.store) // Java 0
    await train('2026-11-09', [[60, 13]])
    for (let day = 0; day < 3; day++) await skipWorkout(data.store)
    const second = await train('2026-11-16', [[62.5, 9]])
    await renderSummary(second)
    const first = (await screen.findByRole('heading', { name: 'Shënimi i trajnerit' })).closest('section')!
    expect(first).not.toHaveTextContent(/herën e kaluar/)
    cleanup()

    for (let day = 0; day < 11; day++) await skipWorkout(data.store)
    const phaseTwo = await train('2026-12-07', [[62.5, 13]])
    await renderSummary(phaseTwo)
    expect(await screen.findByText('Bench Press: +2,5 kg nga Faza 1 · Java 1')).toBeInTheDocument()
    cleanup()
    await act(() => language.set('en'))
    await renderSummary(phaseTwo)
    expect(await screen.findByText('Bench Press: +2.5 kg on Phase 1 · Week 1')).toBeInTheDocument()
  })

  it('me lb asnjë peshë me dy shifra pas presjes (V267b, KG5)', async () => {
    const { weightUnit } = await import('@/lib/weight-unit')
    const { skipWorkout } = await import('@/data/training')
    await onboarded()
    data.clock = at('2026-11-02', '08:00')
    for (let day = 0; day < 4; day++) await skipWorkout(data.store) // Java 0
    await train('2026-11-09', [[54.43, 13]])
    for (let day = 0; day < 3; day++) await skipWorkout(data.store)
    // 130 lb dhe 130 lb: propozimet e kg me dy shifra dilnin "…,99 lb" ose "…,01 lb".
    const sessionId = await train('2026-11-16', [[58.97, 12], [58.97, 11]])
    weightUnit.set('lb')
    try {
      await renderSummary(sessionId)
      const card = (await screen.findByRole('heading', { name: 'Shënimi i trajnerit' })).closest('section')!
      expect(card).toHaveTextContent(/lb/)
      expect(card).not.toHaveTextContent(/\d,\d\d/)
    } finally {
      weightUnit.set('kg')
    }
  })

  it('anglisht', async () => {
    const sessionId = await weekTwo()
    await act(() => language.set('en'))
    await renderSummary(sessionId)
    const card = (await screen.findByRole('heading', { name: 'Coach note' })).closest('section')!
    expect(within(card).getByText('Bench Press: e1RM +1.5 kg since last time')).toBeInTheDocument()
    expect(within(card).getByText(/^Next time: Bench Press \d+(\.\d+)? kg × \d+–\d+$/)).toBeInTheDocument()
  })
})

describe('medalja e seancave', () => {
  /** 49 seanca të mbyllura në tetor dhe nëntor (pa sete), pastaj e 50-ta me Bench Press më 2 nëntor. */
  async function fiftieth() {
    await onboarded()
    for (let index = 0; index < 49; index++) {
      const day = new Date(2026, 8, 1 + index, 18, 0)
      // Seanca të bëra në telefon: rreshti krijohet atë ditë (një rresht i shtuar pas mbylljes nuk numërohet, V236b).
      data.clock = day
      await data.store.put('workout_sessions', {
        id: crypto.randomUUID(),
        date: `2026-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
        status: 'completed',
        started_at: day.toISOString(),
        ended_at: new Date(day.getTime() + 3_600_000).toISOString(),
      })
    }
    return train('2026-11-02', [[50, 12]])
  }

  it('në krye: "Medalja e 50 seancave" me numrin te shenja; poshtë "Arritje e re"', async () => {
    const sessionId = await fiftieth()
    await renderSummary(sessionId)
    const medal = (await screen.findByRole('heading', { name: 'Medalja e 50 seancave' })).closest('section')!
    expect(medal.querySelector('[aria-hidden]')).toHaveTextContent('50')
    expect(within(screen.getByRole('list', { name: 'Arritje e re' })).getByText('50 seanca')).toBeInTheDocument()
    // Pa rekord, medalja është titulli i faqes.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Medalja e 50 seancave')
  })

  it('anglisht', async () => {
    const sessionId = await fiftieth()
    await act(() => language.set('en'))
    await renderSummary(sessionId)
    expect(await screen.findByRole('heading', { name: '50-session medal' })).toBeInTheDocument()
  })

  it('pa medalje: koka mbetet "Stërvitja N"', async () => {
    await onboarded()
    const sessionId = await train('2026-11-02', [[50, 12]])
    await renderSummary(sessionId)
    expect(await screen.findByRole('heading', { level: 1, name: 'Stërvitja 1' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^Medalja/ })).not.toBeInTheDocument()
  })
})
