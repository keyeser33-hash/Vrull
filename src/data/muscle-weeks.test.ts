import { pauseKey } from '@/program/pause'
import { lightSessionKey } from '@/program/light-week'
import { createDatabase } from './db'
import { calendarMarks } from './muscle-weeks'
import { createLocalStore } from './store'

// Shënimet e javëve te "Setet për muskul" (V244): pauza (V233) dhe java e lehtë (V234), nga tabelat e vërteta.
async function setup(reminders: Record<string, unknown>) {
  const store = createLocalStore(createDatabase(`muscle-marks-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-20T18:00:00') })
  await store.put('user_settings', { reminders } as never)
  return store
}

const pause = (to: string | null) => ({ to, reason: 'travel', at: '2026-12-01T08:00:00.000Z' })

describe('calendarMarks', () => {
  it('java me tri ditë pauzë shënohet, ajo me dy jo', async () => {
    // Nga e shtuna 5 dhjetor te e mërkura 9 dhjetor: dy ditë te java e parë, tri te e dyta.
    const store = await setup({ [pauseKey('2026-12-05')]: pause('2026-12-09') })
    expect([...(await calendarMarks(store, '2026-12-20'))]).toEqual([['2026-12-07', 'pause']])
  })

  it('pauza pa datë shënon deri te java e tanishme', async () => {
    const store = await setup({ [pauseKey('2026-12-07')]: pause(null) })
    expect([...(await calendarMarks(store, '2026-12-20')).keys()]).toEqual(['2026-12-07', '2026-12-14'])
  })

  it('java me një stërvitje të lehtë; kur bie bashkë me pauzën, shkruhet pauza', async () => {
    const [light, both] = [crypto.randomUUID(), crypto.randomUUID()]
    const store = await setup({ [lightSessionKey(light)]: light, [lightSessionKey(both)]: both, [pauseKey('2026-12-09')]: pause('2026-12-13') })
    await store.put('workout_sessions', { id: light, date: '2026-12-02', status: 'completed' } as never)
    await store.put('workout_sessions', { id: both, date: '2026-12-08', status: 'completed' } as never)
    expect(Object.fromEntries(await calendarMarks(store, '2026-12-20'))).toEqual({ '2026-11-30': 'light', '2026-12-07': 'pause' })
  })

  it('pa pauzë dhe pa javë të lehtë, asnjë shenjë', async () => {
    expect((await calendarMarks(await setup({}), '2026-12-20')).size).toBe(0)
  })
})
