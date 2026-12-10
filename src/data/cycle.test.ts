import { createFakeRemote } from '@/test/fake-remote'
import { clearCycleHistory, cycles, cycleTracking, endCycle, removeCycle, saveCycle, SCRUBBED as SCRUBBED_IN_CODE, setCycleTracking, startCycle } from './cycle'
import { SCRUBBED_ON_DELETE } from './field-merge'
import { createDatabase } from './db'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { createSync } from './sync'

// Cikli në bazë (V124): çelësi, ciklet, ndryshimi i datës (në vend, me id të rastit), "Mbaroi sot" dhe fshirja e
// historisë (fshirje e butë me datat e pastruara, që serveri të mos mbajë asnjë datë të ciklit të fshirë).
const USER = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-09T10:00:00')
const PROFILE = { weightKg: 80, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:10', sleepTime: '01:10' }

async function setupWithDb() {
  const db = createDatabase(`cycle-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER, now: () => NOW })
  await completeOnboarding(store, PROFILE, () => NOW)
  return { db, store }
}

async function setup() {
  return (await setupWithDb()).store
}

/** Data që mban një rresht i fshirë: asnjë datë e vërtetë. */
const SCRUBBED = { start_date: '1970-01-01', end_date: null }

describe('fshirja dhe kthimi (V147)', () => {
  it('kolonat që fshirja pastron janë ato që bashkimi kthen kur një ndryshim më i ri e ringjall ciklin', () => {
    expect(Object.keys(SCRUBBED_IN_CODE).sort()).toEqual([...(SCRUBBED_ON_DELETE.cycle_logs ?? [])].sort())
  })
})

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
    expect(await startCycle(store, '2026-11-24')).toBe('saved')
    await startCycle(store, '2026-10-27')
    expect(await startCycle(store, '2026-11-24')).toBe('duplicate')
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

  it('saveCycle ndryshon datën në vend, përmes id-së: i njëjti rresht, asnjë rresht i fshirë me datën e vjetër', async () => {
    const { db, store } = await setupWithDb()
    await startCycle(store, '2026-12-01')
    const [entry] = await cycles(store)
    expect(await saveCycle(store, { start: '2026-12-02', end: '2026-12-06' }, entry.id)).toBe('saved')
    expect(await cycles(store)).toEqual([{ id: entry.id, start: '2026-12-02', end: '2026-12-06' }])
    expect((await db.cycle_logs.toArray()).map((row) => row.id)).toEqual([entry.id])
    // Vetëm mbarimi: i njëjti fillim i vetë ciklit nuk është dyfishim.
    expect(await saveCycle(store, { start: '2026-12-02', end: '2026-12-05' }, entry.id)).toBe('saved')
    expect((await cycles(store))[0].end).toBe('2026-12-05')
  })

  it('saveCycle: një cikël tjetër i gjallë me të njëjtin fillim kthen "duplicate" dhe nuk shkruan asgjë', async () => {
    const { db, store } = await setupWithDb()
    await startCycle(store, '2026-11-01')
    await startCycle(store, '2026-12-01')
    const before = await db.cycle_logs.toArray()
    const december = (await cycles(store))[1]
    expect(await saveCycle(store, { start: '2026-11-01', end: '2026-11-04' }, december.id)).toBe('duplicate')
    expect(await saveCycle(store, { start: '2026-12-01', end: null })).toBe('duplicate')
    expect(await db.cycle_logs.toArray()).toEqual(before)
  })

  it('saveCycle refuzon vlerat e pavlefshme', async () => {
    const store = await setup()
    expect(await saveCycle(store, { start: '2026-12-02', end: '2026-12-01' })).toBe('invalid')
    expect(await cycles(store)).toEqual([])
  })

  it('removeCycle fshin një cikël dhe i pastron datat në të njëjtin shkrim; i njëjti fillim mund të shtohet sërish', async () => {
    const { db, store } = await setupWithDb()
    await startCycle(store, '2026-12-01')
    const [entry] = await cycles(store)
    await removeCycle(store, entry.id)
    expect(await cycles(store)).toEqual([])
    expect(await db.cycle_logs.get(entry.id)).toMatchObject({ ...SCRUBBED, deleted_at: NOW.toISOString() })
    expect(await startCycle(store, '2026-12-01')).toBe('saved')
    expect(await cycles(store)).toHaveLength(1)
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

  it('serveri nuk mban asnjë datë të vërtetë të cikleve të fshira (as pas sinkronizimit të tyre të mëparshëm)', async () => {
    const { db, store } = await setupWithDb()
    const remote = createFakeRemote()
    const sync = createSync({ db, remote, userId: () => USER, now: () => NOW })
    await setCycleTracking(store, true)
    await startCycle(store, '2026-11-01')
    await startCycle(store, '2026-12-01')
    await endCycle(store, '2026-12-04')
    await sync.run()
    expect(remote.rows('cycle_logs').map((row) => row.start_date).sort()).toEqual(['2026-11-01', '2026-12-01'])

    await clearCycleHistory(store)
    expect(await sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
    const rows = remote.rows('cycle_logs')
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row).toMatchObject({ ...SCRUBBED, deleted_at: expect.any(String) })
    // Asnjë kolonë përveç kohëve të shkrimit nuk mban datat e cikleve.
    const values = rows.map(({ created_at: _c, updated_at: _u, server_updated_at: _s, deleted_at: _d, ...rest }) => rest)
    expect(JSON.stringify(values)).not.toMatch(/2026-1[12]-0[14]/)
  })

  it('fikja e çelësit vetëm nuk fshin historinë', async () => {
    const store = await setup()
    await startCycle(store, '2026-12-01')
    await setCycleTracking(store, false)
    expect(await cycles(store)).toHaveLength(1)
  })
})
