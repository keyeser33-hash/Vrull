import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { weightUnit } from '@/lib/weight-unit'

// Progresi › Muaji (V120, SPEC §0.3m): nëntori 2026 me dy stërvitje, peshën, ushqimin dhe kardion; ora e enjtja 3
// dhjetor 10:00 (dita e ushqimit 3 dhjetor). Canvas-i dhe menyja e ndarjes janë të telefonit: këtu zëvendësohen, dhe
// PDF-ja e shkruar nga app-i kontrollohet nga bajtët.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 11, 3, 10, 0) }))
const shared = vi.hoisted(() => ({ files: [] as { name: string; head: string; title: string }[] }))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
vi.mock('@/report/render', () => ({
  renderReportPages: async () => [
    { jpeg: Uint8Array.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]), width: 1190, height: 1684 },
    { jpeg: Uint8Array.from([0xff, 0xd8, 3, 4, 0xff, 0xd9]), width: 1190, height: 1684 },
  ],
}))
vi.mock('@/report/share', async (original) => ({
  ...(await original<typeof import('@/report/share')>()),
  sharePdf: async (bytes: Uint8Array, name: string, title: string) => {
    shared.files.push({ name, title, head: String.fromCharCode(...bytes.slice(0, 8)) })
    return 'downloaded'
  },
}))

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '10:00') => new Date(`${date}T${time}:00`)

async function freshStore() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const { saveMeasurement } = await import('@/data/progress')
  const { addCardio } = await import('@/data/cardio')
  data.clock = at('2026-10-26', '08:00')
  const store = createLocalStore(createDatabase(`progress-month-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  data.store = store
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => data.clock)
  const bench = (await store.all('exercises')).find((row) => row.name === 'Bench Press')!.id
  // Tri stërvitje në nëntor (Bench Press 60 × 12, 60 × 12 dhe 65 × 10) dhe një më 1 dhjetor.
  const { rangeProgram } = await import('@/test/range-program')
  const plan = await rangeProgram(store, [bench])
  for (const [date, kg, reps] of [['2026-11-02', 60, 12], ['2026-11-16', 60, 12], ['2026-11-30', 65, 10], ['2026-12-01', 70, 10]] as const) {
    const session = await store.put('workout_sessions', { ...plan, date, status: 'completed', run: 1, week: 1, started_at: at(date, '21:00').toISOString(), ended_at: at(date, '22:06').toISOString() })
    await store.put('set_logs', { session_id: session.id, exercise_id: bench, set_number: 1, weight_kg: kg, reps, rir: 0, is_warmup: false, logged_at: at(date, '21:10').toISOString() })
  }
  await saveMeasurement(store, '2026-11-02', { weight_kg: 88.4 })
  await saveMeasurement(store, '2026-11-23', { weight_kg: 87.6 })
  await addCardio(store, '2026-11-07', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' })
  data.clock = at('2026-12-03')
  return store
}

async function renderAt(path: string) {
  const { MonthPage, MonthReportRow } = await import('./progress-month')
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <MonthReportRow /> },
      { path: '/progresi/muaji/:month', element: <MonthPage /> },
    ],
    { initialEntries: ['/progresi', path], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Progresi › Muaji', () => {
  afterEach(() =>
    act(() => {
      language.set('sq')
      weightUnit.set('kg')
    }),
  )

  it('nëntori: pjesët me të dhëna, muaji tjetër deri sot, pa muaj të ardhshëm', async () => {
    await freshStore()
    const user = userEvent.setup()
    const router = await renderAt('/progresi/muaji/2026-11')
    expect(await screen.findByRole('heading', { level: 2, name: 'Nëntor 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Muaji' })).toBeInTheDocument()
    expect(screen.getByText('1–30 nëntor 2026')).toBeInTheDocument()
    // Pa ushqim, zakone dhe gatishmëri: ato pjesë nuk dalin.
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Nëntor 2026', 'Stërvitja', 'Sete në javë për muskul', 'Trupi', 'Kardio'])
    const training = screen.getByRole('region', { name: 'Stërvitja' })
    expect(within(training).getByRole('group', { name: '3 stërvitje' })).toBeInTheDocument()
    // V225b: me shkronja të mëdha pllaka kalon poshtë, numri nuk del jashtë saj.
    expect(within(training).getByRole('group', { name: '3 stërvitje' })).toHaveClass('min-w-min', 'basis-[calc(50%-5px)]')
    expect(within(training).getByRole('group', { name: '3 stërvitje' }).parentElement).toHaveClass('flex-wrap')
    expect(within(training).getByRole('group', { name: '1 rekord' })).toBeInTheDocument()
    expect(within(training).getByText('Bench Press')).toBeInTheDocument()
    expect(within(training).getByText('84 → 86,7 kg')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Trupi' })).getByRole('group', { name: '−0,8\u00A0kg ndryshimi' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Kardio' })).getByRole('group', { name: '30 minuta' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ndaj si PDF' })).toHaveLength(1)

    await user.click(screen.getByRole('link', { name: 'Muaji tjetër' }))
    expect(await screen.findByText('1–3 dhjetor 2026, deri sot')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi/muaji/2026-12')
    expect(screen.getByRole('button', { name: 'Muaji tjetër' })).toBeDisabled()
    expect(screen.getByRole('group', { name: '1 stërvitje' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Muaji i kaluar' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Nëntor 2026' })).toBeInTheDocument()
  })

  it('"Ndaj si PDF": PDF-ja me emrin e muajit; në shfletues shkarkohet', async () => {
    await freshStore()
    shared.files.length = 0
    const user = userEvent.setup()
    await renderAt('/progresi/muaji/2026-11')
    await user.click(await screen.findByRole('button', { name: 'Ndaj si PDF' }))
    expect(await screen.findByRole('status')).toHaveTextContent('PDF-ja u shkarkua.')
    expect(shared.files).toEqual([{ name: 'vrull-raporti-2026-11.pdf', title: 'Ndaj si PDF', head: '%PDF-1.4' }])
  })

  it('muaji pa të dhëna dhe muaji që s\'ka ardhur', async () => {
    await freshStore()
    await renderAt('/progresi/muaji/2026-09')
    expect(await screen.findByText('Asnjë e dhënë për këtë muaj.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ndaj si PDF' })).toBeNull()
  })

  it('muaji i ardhshëm ose i pavlefshëm nuk ka raport', async () => {
    await freshStore()
    await renderAt('/progresi/muaji/2027-01')
    expect(await screen.findByText('Ky muaj nuk ka raport.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ndaj si PDF' })).toBeNull()
  })

  it('në anglisht', async () => {
    await freshStore()
    act(() => language.set('en'))
    await renderAt('/progresi/muaji/2026-11')
    expect(await screen.findByRole('heading', { level: 2, name: 'November 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Month' })).toBeInTheDocument()
    expect(screen.getByText('1–30 November 2026')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['November 2026', 'Training', 'Sets per muscle a week', 'Body', 'Cardio'])
    expect(screen.getByRole('group', { name: '3 workouts' })).toBeInTheDocument()
    expect(screen.getByText('e1RM and the change over 28 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share as PDF' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Next month' })).toBeInTheDocument()
  })

  it('me lb (V115): e1RM, vëllimi dhe pesha kalojnë në lb pa rihapur faqen', async () => {
    await freshStore()
    await renderAt('/progresi/muaji/2026-11')
    const training = await screen.findByRole('region', { name: 'Stërvitja' })
    expect(within(training).getByText('84 → 86,7 kg')).toBeInTheDocument()
    act(() => weightUnit.set('lb'))
    expect(await within(training).findByText('185,2 → 191,1 lb')).toBeInTheDocument()
    expect(within(training).getByRole('group', { name: /vëllimi, lb$/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Trupi' })).getByRole('group', { name: '−1,8\u00A0lb ndryshimi' })).toBeInTheDocument()
  })

  it('rreshti te Progresi: muaji i kaluar deri më 7, pastaj i tanishmi', async () => {
    await freshStore()
    const { MonthReportRow } = await import('./progress-month')
    const routes = [{ path: '/progresi', element: <MonthReportRow /> }]
    const { unmount } = render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/progresi'] })} />)
    const row = await screen.findByRole('link', { name: /^Muaji/ })
    expect(row).toHaveAttribute('href', '/progresi/muaji/2026-11')
    expect(row).toHaveTextContent('Nëntori: 3 stërvitje')
    unmount()

    data.clock = at('2026-12-08')
    act(() => language.set('en'))
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/progresi'] })} />)
    const english = await screen.findByRole('link', { name: /^Month/ })
    expect(english).toHaveAttribute('href', '/progresi/muaji/2026-12')
    expect(english).toHaveTextContent('December: 1 workout')
  })
})
