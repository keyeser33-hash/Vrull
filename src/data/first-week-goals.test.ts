import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { todayView } from './today'
import { weekGoalsView } from './weekly-goals'

// Java e parë (V220c, V220d). 14.12.2026 është e hënë, 24.12 e enjte.
const USER = '11111111-1111-4111-8111-111111111111'

async function joined(on: Date) {
  let now = on
  const store = createLocalStore(createDatabase(`first-week-${crypto.randomUUID()}`), { userId: () => USER, now: () => now })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => on)
  return { store, at: (next: Date) => void (now = next) }
}

describe('java e parë', () => {
  it('nga e enjtja ushqimi dhe uji kërkojnë 3 nga 4; java tjetër 5, dhe java e parë s’ndryshon', async () => {
    const { store, at } = await joined(new Date(2026, 11, 24, 10, 0))
    expect(await weekGoalsView(store)).toMatchObject({ food: { goal: 3, window: 4 }, water: { goal: 3, window: 4 } })
    at(new Date(2026, 11, 29, 10, 0))
    expect((await weekGoalsView(store)).food).toMatchObject({ goal: 5 })
    const { weekSummary } = await import('./weekly-goals')
    expect((await weekSummary(store, '2026-12-21'))?.goals.food).toMatchObject({ goal: 3 })
  })

  it('"Java jote" nuk del të hënën e parë, as për një javë pa asnjë të dhënë', async () => {
    const { store, at } = await joined(new Date(2026, 11, 14, 10, 0))
    expect((await todayView(store)).weekCard).toBeNull()
    // E hëna tjetër: java e nisjes ka matjen e hapave të parë.
    at(new Date(2026, 11, 21, 10, 0))
    expect((await todayView(store)).weekCard).toBe('2026-12-14')
    // Një javë më vonë pa asgjë.
    at(new Date(2026, 11, 28, 10, 0))
    expect((await todayView(store)).weekCard).toBeNull()
  })
})
