import { clearCycleHistory, cycles, cycleTracking, endCycle, removeCycle, saveCycle, setCycleTracking, startCycle } from './cycle'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'

// Cikli në bazë (V124): çelësi, ciklet, ndryshimi i datës (fshin të vjetrin), "Mbaroi sot" dhe fshirja e historisë.
const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-09T10:00:00')
const PROFILE = { weightKg: 80, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:10', sleepTime: '01:10' }

async function setup() {
  const store = createLocalStore(createDatabase(`cycle-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOW })
  await completeOnboarding(store, PROFILE, () => NOW)
  return store
}

describe('çelësi', () => {
  it('i fikur si parazgjedhje; ndizet dhe fiket', async () => {
    const store = await setup()
    expect(await cycleTracking(store)).toBe(false)
    await setCycleTracking(store, true)
    expect(await cycleTracking(store)).toBe(true)
    await setCycleTracking(store, false)
    expect(await cycleTracking(store)).toBe(false)
  })
})

describe('ciklet', () => {
  it('startCycle shton; renditur nga fillimi; i njëjti fillim nuk dyfishohet', async () => {
    const store = await setup()
    await startCycle(store, '2026-11-24')
    await startCycle(store, '2026-10-27')
    await startCycle(store, '2026-11-24')
    expect(await cycles(store)).toEqual([
      expect.objectContaining({ start: '2026-10-27', end: null }),
      expect.objectContaining({ start: '2026-11-24', end: null }),
    ])
  })

  it('endCycle mbyll ciklin e fundit pa mbarim; jashtë kufijve kthen false', async () => {
    const store = await setup()
    await startCycle(store, '2026-12-01')
    expect(await endCycle(store, '2026-12-20')).toBe(false)
    expect(await endCycle(store, '2026-12-05')).toBe(true)
    expect((await cycles(store))[0].end).toBe('2026-12-05')
    expect(await endCycle(store, '2026-12-06')).toBe(false)
  })

  it('saveCycle ndryshon datën: rreshti i vjetër fshihet, një i ri shtohet', async () => {
    const store = await setup()
    await startCycle(store, '2026-12-01')
    expect(await saveCycle(store, { start: '2026-12-02', end: '2026-12-06' }, '2026-12-01')).toBe(true)
    const list = await cycles(store)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ start: '2026-12-02', end: '2026-12-06' })
    expect(await store.all('cycle_logs')).toHaveLength(1)
  })

  it('saveCycle refuzon vlerat e pavlefshme', async () => {
    const store = await setup()
    expect(await saveCycle(store, { start: '2026-12-02', end: '2026-12-01' })).toBe(false)
    expect(await cycles(store)).toEqual([])
  })

  it('removeCycle fshin një cikël', async () => {
    const store = await setup()
    await startCycle(store, '2026-12-01')
    await removeCycle(store, (await cycles(store))[0].id)
    expect(await cycles(store)).toEqual([])
  })
})

describe('clearCycleHistory', () => {
  it('fshin gjithë ciklet dhe e fik çelësin', async () => {
    const store = await setup()
    await setCycleTracking(store, true)
    await startCycle(store, '2026-11-01')
    await startCycle(store, '2026-12-01')
    await clearCycleHistory(store)
    expect(await cycles(store)).toEqual([])
    expect(await cycleTracking(store)).toBe(false)
  })

  it('fikja e çelësit vetëm nuk fshin historinë', async () => {
    const store = await setup()
    await startCycle(store, '2026-12-01')
    await setCycleTracking(store, false)
    expect(await cycles(store)).toHaveLength(1)
  })
})
