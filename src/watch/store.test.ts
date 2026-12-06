import { wipeLocalData } from '@/data/account'
import { createDatabase } from '@/data/db'
import { createFakeWatch } from './fake-plugin'
import { readSessionHr, saveSessionHeart } from './store'

const run = (bpms: number[]) => bpms.map((bpm, index) => [1_800_000_000_000 + index * 10_000, bpm] as [number, number])

describe('zemra e seancës te telefoni', () => {
  it('mbyllja ruan përmbledhjen dhe pastron mostrat e plugin-it', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    const watch = createFakeWatch({ samples: { s1: run([120, 130, 140, 150, 160, 170]) } })
    expect(await saveSessionHeart(watch, db._session_hr, 's1')).toBe(true)
    expect(await db._session_hr.get('s1')).toEqual({ sessionId: 's1', avg: 145, max: 170, count: 6, from: 1_800_000_000_000, to: 1_800_000_050_000 })
    expect(watch.state.cleared).toEqual(['s1'])
    expect(await readSessionHr(db._session_hr, 's1')).toMatchObject({ avg: 145 })
  })

  it('pak mostra: asnjë përmbledhje, por mostrat pastrohen', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    const watch = createFakeWatch({ samples: { s1: run([120, 130]) } })
    expect(await saveSessionHeart(watch, db._session_hr, 's1')).toBe(false)
    expect(await db._session_hr.count()).toBe(0)
    expect(watch.state.cleared).toEqual(['s1'])
  })

  it('pa mostra ose pa plugin: asgjë nuk preket', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    const watch = createFakeWatch()
    expect(await saveSessionHeart(watch, db._session_hr, 's1')).toBe(false)
    expect(watch.state.cleared).toEqual([])
    expect(await saveSessionHeart(null, db._session_hr, 's1')).toBe(false)
  })

  it('një gabim i plugin-it nuk hidhet dhe nuk ruan gjë', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    const watch = createFakeWatch({ failing: true })
    await expect(saveSessionHeart(watch, db._session_hr, 's1')).resolves.toBe(false)
    expect(await db._session_hr.count()).toBe(0)
  })

  it('mostrat nuk pastrohen kur përmbledhja nuk u ruajt dot', async () => {
    const watch = createFakeWatch({ samples: { s1: run([120, 130, 140, 150, 160, 170]) } })
    const broken = { put: async () => Promise.reject(new Error('baza')) } as never
    expect(await saveSessionHeart(watch, broken, 's1')).toBe(false)
    expect(watch.state.cleared).toEqual([])
  })

  it('fshirja e të dhënave të telefonit e pastron edhe zemrën', async () => {
    const db = createDatabase(`hr-${crypto.randomUUID()}`)
    await db._session_hr.put({ sessionId: 's1', avg: 120, max: 150, count: 9, from: 1, to: 2 })
    await wipeLocalData(db, async () => {})
    expect(await db._session_hr.count()).toBe(0)
  })
})
