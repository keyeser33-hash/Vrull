import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { LocalStore } from '@/data/store'
import { ProgressHeader } from './progress-tabs'

// V262(c): kreu i Progresit, Trupit dhe Historikut thotë javën e Sot (V214).

const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: 0 }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  data.store = createLocalStore(createDatabase(`progress-header-${crypto.randomUUID()}`), { userId: () => 'u', now: () => new Date((data.clock += 60_000)) })
  return { store: data.store, useLocalQuery: useLocalQueryFor(data.store) }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('pas stërvitjes së fundit të javës kreu mban javën e saj deri të dielën, si te Sot', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T20:30:00') })
  data.clock = Date.parse('2026-12-07T18:00:00')
  await import('@/data/app-data')
  const { completeOnboarding } = await import('@/data/profile')
  const { finishWorkout, saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
  const { todayView } = await import('@/data/today')
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  const first = (await trainingSnapshot(data.store))!.plan
  for (const day of ['07', '08', '10', '11']) {
    data.clock = Date.parse(`2026-12-${day}T18:00:00`)
    const sessionId = await startWorkout(data.store)
    const [slot] = (await trainingSnapshot(data.store))!.plan.slots
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
    await finishWorkout(data.store, sessionId)
  }
  const pointer = (await trainingSnapshot(data.store))!.plan
  expect([pointer.blockId, pointer.week]).not.toEqual([first.blockId, first.week])
  expect((await todayView(data.store)).programWeek).toMatchObject({ blockName: first.blockName, week: first.week })

  render(
    <MemoryRouter>
      <ProgressHeader active="summary" />
    </MemoryRouter>,
  )
  expect(await screen.findByText(`E diel, 13 dhjetor · ${first.blockName}`)).toBeInTheDocument()
})
