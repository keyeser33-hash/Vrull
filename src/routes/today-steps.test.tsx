import { render, screen } from '@testing-library/react'
import type { TodayView } from '@/data/today'
import { createDatabase } from '@/data/db'
import { registerHealthDays } from '@/health/store'
import { language } from '@/i18n/language'
import { TodaySteps } from './today-steps'

// Hapat te Sot (V126): një rresht i vogël vetëm kur ka vlerë për sot.
const view = { date: '2026-12-10' } as TodayView
const db = createDatabase(`steps-${crypto.randomUUID()}`)

beforeEach(async () => {
  await db._health_days.clear()
  registerHealthDays(db._health_days)
})
afterEach(() => language.set('sq'))

describe('TodaySteps', () => {
  it('tregon "6 240 hapa" për sot', async () => {
    await db._health_days.put({ date: '2026-12-10', steps: 6240, readAt: '2026-12-10T08:00:00.000Z' })
    render(<TodaySteps view={view} />)
    expect(await screen.findByText(/^6\s240 hapa$/)).toBeInTheDocument()
  })

  it('në anglisht: "steps", dhe njëjës', async () => {
    language.set('en')
    await db._health_days.put({ date: '2026-12-10', steps: 6240, readAt: '2026-12-10T08:00:00.000Z' })
    const { unmount } = render(<TodaySteps view={view} />)
    expect(await screen.findByText(/^6,240 steps$/)).toBeInTheDocument()
    unmount()
    await db._health_days.put({ date: '2026-12-10', steps: 1, readAt: '2026-12-10T08:00:00.000Z' })
    render(<TodaySteps view={view} />)
    expect(await screen.findByText('1 step')).toBeInTheDocument()
  })

  it('nuk del pa vlerë për sot (vetëm dje)', async () => {
    await db._health_days.put({ date: '2026-12-09', steps: 9000, readAt: '2026-12-10T08:00:00.000Z' })
    await db._health_days.put({ date: '2026-12-10', sleepMinutes: 400, readAt: '2026-12-10T08:00:00.000Z' })
    const { container } = render(<TodaySteps view={view} />)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(container).toBeEmptyDOMElement()
  })
})
