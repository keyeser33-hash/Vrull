import { act, cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { weightUnit } from '@/lib/weight-unit'

// Mbyllja si festë (V151): numri rendor i stërvitjes, pllaka "Volumi" dhe krahasimi me herën e kaluar. Ora e fiksuar.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 1, 9, 0) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`summary-close-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.clock })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

type Spec = { weight: number | null; reps: number | null; warmup?: boolean; seconds?: number; /** Set shtesë, jashtë planit (V241). */ extra?: boolean }

let base: Record<string, unknown> | null = null
let counter = 0

async function onboarded() {
  await import('@/data/app-data')
  if (base) return
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => data.clock)
  const { startWorkout } = await import('@/data/training')
  data.clock = new Date(2026, 10, 2, 17, 0)
  const open = await startWorkout(data.store)
  const row = await data.store.get('workout_sessions', open)
  base = { program_id: row?.program_id, block_id: row?.block_id, day_id: row?.day_id, week: row?.week, run: row?.run }
  // Seanca e hapur e fillimit shkon te kosha: s'duhet të numërohet.
  await data.store.put('workout_sessions', { id: open, status: 'skipped' })
}

/** Një seancë e mbyllur e së njëjtës ditë programi, në ditën `day` të nëntorit, me setet e dhëna. */
async function closed(day: number, sets: Spec[], extra: Record<string, unknown> = {}) {
  const id = crypto.randomUUID()
  const startedAt = new Date(2026, 10, day, 17, 0).toISOString()
  const endedAt = new Date(2026, 10, day, 18, 0).toISOString()
  await data.store.put('workout_sessions', { id, ...base, date: `2026-11-${String(day).padStart(2, '0')}`, status: 'completed', started_at: startedAt, ended_at: endedAt, ...extra })
  let position = 0
  for (const set of sets) {
    position += 1
    await data.store.put('set_logs', {
      id: crypto.randomUUID(),
      session_id: id,
      slot_id: set.extra ? null : '33333333-3333-4333-8333-333333333333',
      exercise_id: '22222222-2222-4222-8222-222222222222',
      position: 0,
      set_number: position,
      weight_kg: set.weight,
      reps: set.reps,
      seconds: set.seconds ?? null,
      is_warmup: Boolean(set.warmup),
      logged_at: new Date(2026, 10, day, 17, position).toISOString(),
    })
  }
  counter += 1
  return id
}

async function renderSummary(id: string) {
  const { SessionSummaryPage } = await import('./session-summary')
  const router = createMemoryRouter(
    [
      { path: '/seanca/:sessionId/mbyllja', element: <SessionSummaryPage /> },
      { path: '/', element: <h1>Sot</h1> },
    ],
    { initialEntries: [`/seanca/${id}/mbyllja`] },
  )
  render(<RouterProvider router={router} />)
}

describe('mbyllja e stërvitjes · numri dhe volumi', () => {
  beforeEach(async () => {
    await onboarded()
    data.clock = new Date(2026, 11, 20, 12, 0)
    await data.store.put('workout_sessions', { id: crypto.randomUUID(), ...base, date: '2026-10-01', status: 'skipped' })
  })
  afterEach(async () => {
    cleanup()
    weightUnit.set('kg')
    await act(() => language.set('sq'))
  })

  it('numri rendor: e para, e 4-t, e 12-të; volumi dhe krahasimi + / − / hera e parë', async () => {
    const first = await closed(3, [{ weight: 50, reps: 10 }])
    await renderSummary(first)
    expect(await screen.findByText('Stërvitja jote e parë')).toBeInTheDocument()
    expect(screen.getByText('Volumi, kg')).toBeInTheDocument()
    expect(screen.getByText('500')).toBeInTheDocument()
    expect(screen.getByText('Hera e parë me këtë ditë')).toBeInTheDocument()
    cleanup()

    // Ngrohjet, setet me kohë dhe pa peshë nuk hyjnë; 600 kundrejt 500 është +100.
    const second = await closed(4, [{ weight: 60, reps: 10 }, { weight: 30, reps: 10, warmup: true }, { weight: null, reps: 12 }, { weight: 20, reps: null, seconds: 40 }])
    await renderSummary(second)
    expect(await screen.findByText('Stërvitja jote e 2-të')).toBeInTheDocument()
    expect(screen.getByText('+100 kg nga herën e kaluar')).toBeInTheDocument()
    cleanup()

    const third = await closed(5, [{ weight: 40, reps: 10 }])
    await renderSummary(third)
    expect(await screen.findByText('Stërvitja jote e 3-të')).toBeInTheDocument()
    expect(screen.getByText('−200 kg nga herën e kaluar')).toBeInTheDocument()
    cleanup()

    const fourth = await closed(6, [{ weight: 40, reps: 10 }])
    await renderSummary(fourth)
    expect(await screen.findByText('Stërvitja jote e 4-t')).toBeInTheDocument()
    expect(screen.getByText('Njëlloj si herën e kaluar')).toBeInTheDocument()
    cleanup()

    for (const day of [7, 8, 9, 10, 11, 12, 13]) await closed(day, [{ weight: 40, reps: 10 }])
    const twelfth = await closed(14, [{ weight: 45, reps: 10 }])
    await renderSummary(twelfth)
    expect(await screen.findByText('Stërvitja jote e 12-të')).toBeInTheDocument()
  })

  it('pa sete me peshë: as pllaka, as rreshti', async () => {
    const id = await closed(20, [{ weight: null, reps: 15 }, { weight: null, reps: null, seconds: 30 }])
    await renderSummary(id)
    await screen.findByText(/Stërvitja jote e/)
    expect(screen.queryByText('Volumi, kg')).toBeNull()
    expect(screen.queryByText(/nga herën e kaluar|Hera e parë/)).toBeNull()
  })

  it('lb: volumi dhe diferenca në paund', async () => {
    weightUnit.set('lb')
    const before = await closed(21, [{ weight: 50, reps: 10 }])
    const now = await closed(22, [{ weight: 60, reps: 10 }])
    expect(before).not.toBe(now)
    await renderSummary(now)
    expect(await screen.findByText('Volumi, lb')).toBeInTheDocument()
    expect(screen.getByText('1 323')).toBeInTheDocument()
    expect(screen.getByText(/^\+220/)).toBeInTheDocument()
  })

  it('anglisht: "Your 1st/2nd/3rd/4th/12th workout" dhe rreshtat', async () => {
    await act(() => language.set('en'))
    const first = await closed(23, [{ weight: 50, reps: 10 }])
    await renderSummary(first)
    expect(await screen.findByText(/^Your \d+(st|nd|rd|th) workout$/)).toBeInTheDocument()
    expect(screen.getByText('Volume, kg')).toBeInTheDocument()
    // Para saj ka seanca e 22-së (600 kg): 500 kg është −100.
    expect(screen.getByText('−100 kg since last time')).toBeInTheDocument()
    cleanup()
    const next = await closed(24, [{ weight: 70, reps: 10 }])
    await renderSummary(next)
    expect(await screen.findByText('+200 kg since last time')).toBeInTheDocument()
    expect(counter).toBeGreaterThan(0)
  })

  it('puna shtesë hyn te volumi, jo te krahasimi (V241c); në të dyja gjuhët', async () => {
    await closed(24, [{ weight: 50, reps: 10 }, { weight: 40, reps: 30, extra: true }], { started_at: new Date(2026, 10, 24, 19, 0).toISOString(), ended_at: new Date(2026, 10, 24, 20, 0).toISOString() })
    const plain = await closed(25, [{ weight: 50, reps: 10 }])
    await renderSummary(plain)
    expect(await screen.findByText('Njëlloj si herën e kaluar · vetëm setet e planit')).toBeInTheDocument()
    cleanup()
    const more = await closed(26, [{ weight: 55, reps: 10 }, { weight: 10, reps: 20, extra: true }])
    await renderSummary(more)
    expect(await screen.findByText('750')).toBeInTheDocument()
    expect(screen.getByText('+50 kg nga herën e kaluar · vetëm setet e planit')).toBeInTheDocument()
    await act(() => language.set('en'))
    expect(await screen.findByText('+50 kg since last time · plan sets only')).toBeInTheDocument()
  })

  it('volumi krahasohet me të njëjtin plan dhe e quan javën (V169b), në të dyja gjuhët', async () => {
    const blocks = (await data.store.where('program_blocks', 'program_id', String(base!.program_id))).sort((a, b) => Number(a.position) - Number(b.position))
    const at = (phase: number, week: number) => ({ block_id: blocks[phase].id, week })
    await closed(23, [{ weight: 50, reps: 10 }], at(1, 1))

    // Intervali i javës 2 s'është bërë kurrë: pa minus, por dita ka histori.
    await renderSummary(await closed(24, [{ weight: 30, reps: 10 }], at(1, 2)))
    expect(await screen.findByText('Hera e parë me këto përsëritje')).toBeInTheDocument()
    cleanup()

    const third = await closed(25, [{ weight: 60, reps: 10 }], at(2, 1))
    await renderSummary(third)
    expect(await screen.findByText('+100 kg nga Faza 1 · Java 1')).toBeInTheDocument()
    cleanup()

    await act(() => language.set('en'))
    await renderSummary(third)
    expect(await screen.findByText('+100 kg on Phase 1 · Week 1')).toBeInTheDocument()
  })
})
