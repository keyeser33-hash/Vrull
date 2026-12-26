import { cleanup, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'
import type { GoalWeight } from '@/nutrition/goal-weight'

// Progresi › Pesha e synuar (V189d): rreshti me sa mbeten dhe datën, dhe vija te grafiku i peshës.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`progress-goal-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, photos: { timeline: async () => [] }, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const TARGET: GoalWeight = { kg: 84, startKg: 88, setOn: '2026-12-01' }

describe('Progresi › Pesha e synuar', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T10:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => {
    language.set('sq')
    weightUnit.set('kg')
  })

  async function open(path: string, goalWeight: GoalWeight | null, goal: 'lose' | 'gain' = 'lose') {
    const { saveMeasurement } = await import('@/data/progress')
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    for (const [date, kg] of [['2026-12-10', 87.2], ['2026-12-17', 86.3], ['2026-12-19', 86.5], ['2026-12-21', 86.1]] as const) await saveMeasurement(data.store, date, { weight_kg: kg, waist_cm: 90 })
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal, goalWeight }, '2026-12-01')
    const { MetricPage, ProgressPage } = await import('./progress')
    const router = createMemoryRouter(
      [
        { path: '/progresi', element: <ProgressPage /> },
        { path: '/progresi/:metric', element: <MetricPage /> },
      ],
      { initialEntries: [path] },
    )
    render(<RouterProvider router={router} />)
  }

  it('rreshti thotë sa mbeten dhe rreth kur, dhe çon te Objektivat; vija është te etiketa e grafikut', async () => {
    await open('/progresi', TARGET)
    const section = await screen.findByRole('region', { name: 'Pesha' })
    const row = await within(section).findByRole('link', { name: /^Pesha e synuar/ })
    expect(row).toHaveTextContent('Pesha e synuaredhe 2,3 kg, rreth 29 janar84 kg')
    expect(row).toHaveAttribute('href', '/ushqimi/objektivat')
    expect(await within(section).findByRole('img', { name: /^Pesha në 8 javët e fundit, mesatarja e fundit 86,3\skg\. Pesha e synuar 84\skg$/ })).toBeInTheDocument()
  })

  it('historia e peshës ka të njëjtin rresht; matjet e tjera jo', async () => {
    await open('/progresi/weight_kg', TARGET)
    expect(await screen.findByRole('link', { name: /^Pesha e synuar/ })).toHaveTextContent('edhe 2,3 kg, rreth 29 janar')
    expect(screen.getByRole('img', { name: /^Pesha në kohë, 5 matje\. Pesha e synuar 84\skg$/ })).toBeInTheDocument()
    cleanup()
    await open('/progresi/waist_cm', TARGET)
    expect(await screen.findByRole('img', { name: /^Beli në kohë/ })).toBeInTheDocument()
    expect(screen.queryByText(/Pesha e synuar/)).not.toBeInTheDocument()
  })

  it('një peshë e largët nuk e rrafshon grafikun: vetëm rreshti', async () => {
    await open('/progresi', { ...TARGET, kg: 72 })
    const section = await screen.findByRole('region', { name: 'Pesha' })
    expect(await within(section).findByRole('link', { name: /^Pesha e synuar/ })).toHaveTextContent('edhe 14,3 kg, rreth')
    expect(within(section).getByRole('img', { name: /mesatarja e fundit 86,3\skg$/ })).toBeInTheDocument()
  })

  it('pa peshë të synuar, ose kur bie ndesh me qëllimin: asnjë rresht dhe asnjë vijë', async () => {
    for (const [goalWeight, goal] of [[null, 'lose'], [TARGET, 'gain']] as const) {
      await open('/progresi', goalWeight, goal)
      const section = await screen.findByRole('region', { name: 'Pesha' })
      expect(await within(section).findByRole('img', { name: /mesatarja e fundit 86,3\skg$/ })).toBeInTheDocument()
      expect(within(section).queryByText(/Pesha e synuar/)).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('në anglisht dhe në lb', async () => {
    language.set('en')
    weightUnit.set('lb')
    await open('/progresi', TARGET)
    const section = await screen.findByRole('region', { name: 'Weight' })
    // 84 kg = 185,2 lb; 2,3 kg = 5,1 lb.
    expect(await within(section).findByRole('link', { name: /^Goal weight/ })).toHaveTextContent('Goal weight5.1 lb to go, around 29 January185.2 lb')
    expect(await within(section).findByRole('img', { name: /latest average 190\.3\slb\. Goal weight 185\.2\slb$/ })).toBeInTheDocument()
  })
})
