import { render, screen, within } from '@testing-library/react'
import { createDatabase, type HealthDay } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { registerHealthDays } from '@/health/store'
import { language } from '@/i18n/language'

// Progresi › Gjumi dhe hapat (V126): rreshtat me vlerë; pa asnjë seksioni mungon. Ora: 10 dhjetor 2026, zgjimi 07:00.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const store = createLocalStore(createDatabase(`health-progress-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-10T10:00:00') })
  await completeOnboarding(store, { weightKg: 60, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-10T10:00:00'))
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const db = createDatabase(`health-days-${crypto.randomUUID()}`)
const row = (date: string, rest: Partial<HealthDay>): HealthDay => ({ date, readAt: `${date}T12:00:00.000Z`, ...rest })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T10:00:00') })
  await db._health_days.clear()
  registerHealthDays(db._health_days)
})
afterEach(() => {
  vi.useRealTimers()
  language.set('sq')
})

async function renderSection() {
  const { HealthSection } = await import('./progress-health')
  return render(<HealthSection />)
}

const week = (field: Partial<HealthDay>) => ['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06'].map((date) => row(date, field))

describe('HealthSection', () => {
  it('hapat, gjumi dhe zemra me vlerë', async () => {
    await db._health_days.bulkPut([...week({ steps: 7000, sleepMinutes: 420 }), row('2026-12-10', { sleepMinutes: 480, restingHeartRate: 57 })])
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Gjumi dhe hapat' })
    expect(within(section).getByText('Hapat në ditë')).toBeInTheDocument()
    expect(within(section).getByText(/^7\s000$/)).toBeInTheDocument()
    // (4 × 420 + 480) / 5 = 432 min = 7 orë 12 min
    expect(within(section).getByText('7 orë 12 min')).toBeInTheDocument()
    expect(within(section).getByText('57 bpm')).toBeInTheDocument()
  })

  it('vetëm rreshtat me vlerë (pa gjumë dhe zemër)', async () => {
    await db._health_days.bulkPut(week({ steps: 5000 }))
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Gjumi dhe hapat' })
    expect(within(section).getByText('Hapat në ditë')).toBeInTheDocument()
    expect(within(section).queryByText('Gjumi')).toBeNull()
    expect(within(section).queryByText('Zemra në qetësi')).toBeNull()
  })

  it('pa asnjë vlerë seksioni mungon', async () => {
    await db._health_days.bulkPut(week({ steps: 5000 }).slice(0, 2))
    const { container } = await renderSection()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(container).toBeEmptyDOMElement()
  })

  it('në anglisht', async () => {
    language.set('en')
    await db._health_days.bulkPut([...week({ steps: 7000, sleepMinutes: 420 }), row('2026-12-10', { restingHeartRate: 57 })])
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Sleep and steps' })
    expect(within(section).getByText('Steps a day')).toBeInTheDocument()
    expect(within(section).getByText('7,000')).toBeInTheDocument()
    expect(within(section).getByText('7 h')).toBeInTheDocument()
    expect(within(section).getByText('Resting heart rate')).toBeInTheDocument()
  })
})
