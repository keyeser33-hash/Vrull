import Dexie from 'dexie'
import { createDatabase } from './db'
import { createLocalStore } from './store'
import { CLEAN, type LocalRow } from './tables'

const USER = '11111111-1111-4111-8111-111111111111'

const row = (id: string, values: Record<string, unknown> = {}): LocalRow => ({
  id,
  user_id: USER,
  created_at: '2026-12-01T08:00:00.000Z',
  updated_at: '2026-12-01T08:00:00.000Z',
  deleted_at: null,
  _dirty: CLEAN,
  ...values,
})

/** Sa lexime i shkojnë IndexedDB-së, sipas emrit të tabelës. */
function setup() {
  const db = createDatabase(`cache-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => USER })
  const reads: string[] = []
  const spies = (['getAll', 'openCursor', 'get'] as const).map((method) => {
    const original = IDBObjectStore.prototype[method] as (...args: unknown[]) => IDBRequest
    return vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      reads.push(this.name)
      return original.apply(this, args) as never
    })
  })
  onTestFinished(() => {
    spies.forEach((spy) => spy.mockRestore())
    db.close()
  })
  return { db, store, count: (table: string) => reads.filter((name) => name === table).length }
}

describe('tabelat në kujtesë (V195)', () => {
  it('një tabelë lexohet një herë, sado ekrane ta kërkojnë, edhe me vlera të ndryshme të një indeksi', async () => {
    const { db, store, count } = setup()
    await db.set_logs.bulkAdd([row('a', { session_id: 's1' }), row('b', { session_id: 's2' }), row('c', { session_id: 's1' })])
    const [all, first, second] = await Promise.all([store.all('set_logs'), store.where('set_logs', 'session_id', 's1'), store.where('set_logs', 'session_id', 's2')])
    expect(all.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
    expect(first.map((entry) => entry.id)).toEqual(['a', 'c'])
    expect(second.map((entry) => entry.id)).toEqual(['b'])
    expect(await store.where('set_logs', 'session_id', 's3')).toEqual([])
    await store.all('set_logs')
    expect(count('set_logs')).toBe(1)
  })

  it('çdo rrugë shkrimi e heq kopjen: store-i, sinkronizimi (bulkPut), ndryshimi dhe pastrimi i tabelës', async () => {
    const { db, store } = setup()
    const saved = await store.put('body_measurements', { date: '2026-12-01', weight_kg: 80 })
    expect((await store.all('body_measurements')).map((entry) => entry.weight_kg)).toEqual([80])
    await store.put('body_measurements', { id: saved.id, weight_kg: 79 })
    expect((await store.all('body_measurements')).map((entry) => entry.weight_kg)).toEqual([79])
    await db.body_measurements.bulkPut([row('nga-serveri', { date: '2026-12-02', weight_kg: 78 })])
    expect(await store.all('body_measurements')).toHaveLength(2)
    await db.body_measurements.update('nga-serveri', { weight_kg: 77 })
    expect((await store.where('body_measurements', 'date', '2026-12-02')).map((entry) => entry.weight_kg)).toEqual([77])
    await store.remove('body_measurements', saved.id)
    expect((await store.all('body_measurements')).map((entry) => entry.id)).toEqual(['nga-serveri'])
    await db.body_measurements.clear()
    expect(await store.all('body_measurements')).toEqual([])
  })

  it('shkrimi në një tabelë nuk e heq kopjen e një tabele tjetër', async () => {
    const { db, store, count } = setup()
    // Baza e re ndërtohet dy herë (versioni, pastaj hapja); këtu numërohen leximet e një baze të hapur.
    await db.open()
    await store.all('set_logs')
    await store.put('body_measurements', { date: '2026-12-01', weight_kg: 80 })
    await store.all('set_logs')
    expect(count('set_logs')).toBe(1)
  })

  it('pas një shkrimi kopja merr vetëm rreshtin e ri, pa e lexuar tabelën përsëri', async () => {
    const { db, store, count } = setup()
    await db.set_logs.bulkAdd([row('b', { session_id: 's1' }), row('d', { session_id: 's1' })])
    await store.all('set_logs')
    const before = count('set_logs')
    await store.put('set_logs', { id: 'c', session_id: 's1', reps: 8 })
    await store.put('set_logs', { id: 'b', reps: 10 })
    await store.remove('set_logs', 'd')
    expect((await store.where('set_logs', 'session_id', 's1')).map((entry) => [entry.id, entry.reps])).toEqual([
      ['b', 10],
      ['c', 8],
    ])
    // Dy `get` brenda shkrimeve për çdo rresht që ekziston; asnjë lexim i tabelës.
    expect(count('set_logs') - before).toBe(3)
    expect(await store.all('set_logs')).toEqual((await db.set_logs.toArray()).filter((entry) => entry.deleted_at === null))
  })

  it('kopja është gjithnjë e njëjtë me bazën, me shkrime dhe lexime të përziera, edhe kur një transaksion dështon', async () => {
    const { db, store } = setup()
    // Numra të rremë por të njëjtë në çdo nisje, që një dështim të përsëritet.
    let seed = 7
    const random = (max: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed % max
    }
    const id = () => `r${String(random(12)).padStart(2, '0')}`
    const actions = [
      () => store.put('set_logs', { id: id(), session_id: `s${random(3)}`, reps: random(20) }, { revive: random(2) === 0 }),
      () => store.remove('set_logs', id()),
      () => store.insertMany('set_logs', [{ session_id: `s${random(3)}`, reps: 1 }]),
      () => db.set_logs.bulkPut([row(id(), { session_id: 's1', reps: random(20) }), row(id(), { session_id: 's2', deleted_at: '2026-12-02T08:00:00.000Z' })]),
      () => db.set_logs.update(id(), { reps: random(20) }),
      () => db.set_logs.delete(id()),
      () => db.set_logs.where('session_id').equals('s2').modify({ reps: 99 }),
      () =>
        db
          .transaction('rw', db.set_logs, async () => {
            await db.set_logs.put(row(id(), { session_id: 's0', reps: 500 }))
            await db.set_logs.delete(id())
            if (random(2)) throw new Error('ndal')
          })
          .catch(() => {}),
      () => store.all('set_logs'),
      () => store.where('set_logs', 'session_id', `s${random(3)}`),
    ]
    for (let step = 0; step < 150; step++) {
      await Promise.all(Array.from({ length: 1 + random(4) }, () => actions[random(actions.length)]!()))
      const stored = (await db.set_logs.toArray()).filter((entry) => entry.deleted_at === null)
      expect(await store.all('set_logs'), `hapi ${step}`).toEqual(stored)
      expect(await store.where('set_logs', 'session_id', 's1'), `hapi ${step}`).toEqual(stored.filter((entry) => entry.session_id === 's1'))
    }
  })

  it('rreshti i kopjes është i vetë: një thirrës që e ndryshon të vetin pas shkrimit nuk e prek', async () => {
    const { db, store } = setup()
    await store.all('user_settings')
    const settings = row('u', { reminders: { meals: true } })
    await db.user_settings.put(settings)
    ;(settings.reminders as Record<string, unknown>).meals = false
    expect((await store.all('user_settings'))[0]!.reminders).toEqual({ meals: true })
  })

  it('leximet e nisjes, para se baza të hapet, janë një', async () => {
    const { db, count } = setup()
    await db.set_logs.add(row('a'))
    db.close()
    const again = createDatabase(db.name)
    onTestFinished(() => again.close())
    const store = createLocalStore(again, { userId: () => USER })
    const before = count('set_logs')
    const lists = await Promise.all([store.all('set_logs'), store.all('set_logs'), store.where('set_logs', 'session_id', 's1')])
    expect(lists.map((list) => list.length)).toEqual([1, 1, 0])
    await store.all('set_logs')
    expect(count('set_logs') - before).toBe(1)
  })

  it('një lexim që nis bashkë me një shkrim sheh gjendjen e fundit herën tjetër', async () => {
    const { store } = setup()
    for (let i = 0; i < 20; i++) {
      await Promise.all([store.all('water_logs'), store.put('water_logs', { date: '2026-12-01', amount_ml: 250 }), store.all('water_logs')])
      expect(await store.all('water_logs')).toHaveLength(i + 1)
    }
  })

  it('një lexim i parë që nis pak pas një shkrimi të ri nuk e fsheh rreshtin e ri', async () => {
    // Dexie e nis shkrimin që pret brenda `toArray` të leximit: vlen vetëm një radhë e caktuar, ndaj provohen të gjitha afër.
    for (let ticks = 0; ticks < 12; ticks++) {
      const db = createDatabase(`cache-${crypto.randomUUID()}`)
      const store = createLocalStore(db, { userId: () => USER })
      await db.open()
      const writing = store.put('water_logs', { date: '2026-12-01', amount_ml: 250 })
      for (let index = 0; index < ticks; index++) await null
      await Promise.all([store.where('water_logs', 'date', '2026-12-01'), writing])
      expect(await store.where('water_logs', 'date', '2026-12-01'), `${ticks} hapa`).toHaveLength(1)
      db.close()
    }
  })

  it('një transaksion që kthehet mbrapsht nuk lë rreshta që nuk ekzistojnë', async () => {
    const { db, store } = setup()
    await store.all('set_logs')
    await expect(
      db.transaction('rw', db.set_logs, async () => {
        await db.set_logs.add(row('përkohshëm', { session_id: 's1' }))
        // Brenda transaksionit leximi e sheh rreshtin; kopja nuk e mban.
        expect(await store.all('set_logs')).toHaveLength(1)
        expect(await store.where('set_logs', 'session_id', 's1')).toHaveLength(1)
        throw new Error('ndal')
      }),
    ).rejects.toThrow('ndal')
    expect(Dexie.currentTransaction).toBeFalsy()
    expect(await store.all('set_logs')).toEqual([])
    expect(await store.where('set_logs', 'session_id', 's1')).toEqual([])
  })

  it('lista është e re në çdo lexim: një ekran që e rendit ose i shton nuk prek të tjerët', async () => {
    const { db, store } = setup()
    await db.set_logs.bulkAdd([row('a', { session_id: 's1' }), row('b', { session_id: 's1' })])
    const list = await store.all('set_logs')
    list.reverse()
    list.push(row('c'))
    expect((await store.all('set_logs')).map((entry) => entry.id)).toEqual(['a', 'b'])
    const group = await store.where('set_logs', 'session_id', 's1')
    group.length = 0
    expect(await store.where('set_logs', 'session_id', 's1')).toHaveLength(2)
  })

  it('indeksi i përbërë kërkon me të gjitha kolonat dhe pa vlerë nuk gjen gjë, si te IndexedDB', async () => {
    const { db, store } = setup()
    await db.foods.bulkAdd([row('a', { source: 'off', source_id: '1' }), row('b', { source: 'usda', source_id: '1' }), row('c', { source: 'own', source_id: null })])
    expect((await store.where('foods', '[source+source_id]', ['off', '1'])).map((entry) => entry.id)).toEqual(['a'])
    expect(await store.where('foods', '[source+source_id]', ['off', '2'])).toEqual([])
  })

  it('një lexim i dështuar nuk mbahet', async () => {
    const { db, store } = setup()
    await db.set_logs.add(row('a'))
    const spy = vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementationOnce(() => {
      throw new DOMException('prish', 'UnknownError')
    })
    await expect(store.all('set_logs')).rejects.toBeTruthy()
    spy.mockRestore()
    expect(await store.all('set_logs')).toHaveLength(1)
  })

  it('pas fshirjes së bazës (dalja) kopja nis nga e para', async () => {
    const { db, store } = setup()
    await db.set_logs.add(row('a'))
    expect(await store.all('set_logs')).toHaveLength(1)
    await db.delete()
    await db.open()
    expect(await store.all('set_logs')).toEqual([])
  })

  it('temperaturat lexohen një herë dhe rifreskohen pas një shkrimi', async () => {
    const { store, count } = setup()
    const day = (date: string, maxC: number) => ({ date, maxC, lat: 41, lon: 20, readAt: '2026-12-01T08:00:00.000Z' })
    await store.saveWeatherDay(day('2026-12-01', 10))
    const before = count('_weather_days')
    await Promise.all(['2026-12-01', '2026-12-02', '2026-12-03'].map((date) => store.weatherDay(date)))
    expect(count('_weather_days') - before).toBe(1)
    expect(await store.weatherDay('2026-12-02')).toBeUndefined()
    await store.saveWeatherDay(day('2026-12-02', 12))
    expect(await store.weatherDay('2026-12-02')).toMatchObject({ maxC: 12 })
  })
})
