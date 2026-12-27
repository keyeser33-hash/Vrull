import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { deleteSession } from './history'
import { createLocalStore } from './store'
import { createSync } from './sync'
import { CLEAN } from './tables'
import { closeForgottenSessions } from './training'

// V249 (a): kur dy telefona ndryshojnë të njëjtin rresht, fiton ndryshimi i fundit sipas orës kur u bë, jo sipas orës
// kur u sinkronizua. Ora lëviz mes ndryshimit dhe sinkronizimit, të dyja radhët, edhe me orë të gabuar.

const USER = '11111111-1111-4111-8111-111111111111'

/** `skew`: sa minuta gabon ora e telefonit (+ përpara). */
function phone(remote: FakeRemote, skew = 0) {
  const db = createDatabase(`last-edit-${crypto.randomUUID()}`)
  let real = Date.parse('2026-12-01T08:00:00.000Z')
  const now = () => new Date(real + skew * 60_000)
  const userId = () => USER
  return {
    db,
    store: createLocalStore(db, { userId, now }),
    sync: createSync({ db, remote, userId, now }),
    /** Ora e vërtetë: "02 10:00" është 2 dhjetor, 10:00 UTC. */
    at(when: string) {
      const [day, time] = when.split(' ')
      real = Date.parse(`2026-12-${day}T${time}:00.000Z`)
    },
  }
}
type Phone = ReturnType<typeof phone>

async function run(device: Phone, when: string) {
  device.at(when)
  expect(await device.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
}

/** Telefonat sinkronizohen me radhë njëri pas tjetrit në ditën e katërt, pastaj edhe një herë të gjithë. */
async function syncAll(order: Phone[], all: Phone[] = order) {
  for (const [index, device] of order.entries()) await run(device, `04 09:${String(index).padStart(2, '0')}`)
  for (const [index, device] of all.entries()) await run(device, `04 10:${String(index).padStart(2, '0')}`)
  for (const [index, device] of all.entries()) await run(device, `04 11:${String(index).padStart(2, '0')}`)
}

async function seeded(remote: FakeRemote, phones: Phone[], values: Record<string, unknown>) {
  const row = await phones[0].store.put('user_settings', values)
  for (const device of phones) await run(device, '01 09:00')
  expect(remote.rows('user_settings')).toHaveLength(1)
  return row.id
}

/** Serveri dhe çdo telefon kanë të njëjtin rresht, pa asgjë që pret dërgimin. */
async function everywhere(remote: FakeRemote, phones: Phone[], id: string, expected: Record<string, unknown>) {
  expect(remote.rows('user_settings')[0]).toMatchObject(expected)
  for (const device of phones) expect(await device.db.user_settings.get(id)).toMatchObject({ ...expected, _dirty: CLEAN })
}

const orders = <T,>(items: T[]): T[][] => (items.length < 2 ? [items] : items.flatMap((item, at) => orders(items.filter((_, index) => index !== at)).map((rest) => [item, ...rest])))

describe('fiton ndryshimi i fundit, jo sinkronizimi i fundit (V249a)', () => {
  let remote: FakeRemote
  beforeEach(() => {
    remote = createFakeRemote()
  })

  it.each(orders(['a', 'b']).flatMap((sync) => [
    { sync, older: 'a' },
    { sync, older: 'b' },
  ]))('e njëjta fushë: sinkronizimi $sync, më i vjetri $older', async ({ sync, older }) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const id = await seeded(remote, [phones.a, phones.b], { training_days: [1, 2, 4, 5] })
    phones.a.at(older === 'a' ? '02 10:00' : '03 10:00')
    await phones.a.store.put('user_settings', { id, training_days: [1, 3, 5] })
    phones.b.at(older === 'b' ? '02 10:00' : '03 10:00')
    await phones.b.store.put('user_settings', { id, training_days: [2, 4, 6] })

    await syncAll(sync.map((name) => phones[name as 'a']), [phones.a, phones.b])

    const expected = { training_days: older === 'a' ? [2, 4, 6] : [1, 3, 5] }
    await everywhere(remote, [phones.a, phones.b], id, expected)
    // Data e rreshtit mbetet ajo e ndryshimit, jo e sinkronizimit.
    expect(String(remote.rows('user_settings')[0].updated_at).slice(0, 10)).toBe('2026-12-03')
  })

  it.each([['a', 'b'], ['b', 'a']])('një fushë tjetër e ndryshuar më vonë nuk e ngre vlerën e vjetër mbi të renë (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const id = await seeded(remote, [phones.a, phones.b], { measurement_day: 7, language: 'sq', background: 'none' })
    phones.a.at('02 08:00')
    await phones.a.store.put('user_settings', { id, measurement_day: 1 })
    phones.b.at('02 12:00')
    await phones.b.store.put('user_settings', { id, measurement_day: 3 })
    phones.a.at('03 08:00')
    await phones.a.store.put('user_settings', { id, language: 'en' })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    // Kur sinkronizohet i pari telefoni me gjuhën, data e rreshtit në server është 3 dhjetor dhe serveri nuk e di kur
    // u ndryshua secila fushë: aty mbetet vlera e tij
    // (kufiri pa kohë për fushë te serveri, si edhe para V249a).
    await everywhere(remote, [phones.a, phones.b], id, { language: 'en', measurement_day: first === 'b' ? 3 : 1 })
  })

  it.each(orders([0, 1, 2]))('tre telefona, tri ndryshime (%i, %i, %i): fushat e ndryshme mbeten, dhe asnjë vlerë nuk kthehet te e vjetra', async (...order) => {
    const phones = [phone(remote), phone(remote), phone(remote)]
    const id = await seeded(remote, phones, { measurement_day: 7, language: 'sq', background: 'none' })
    phones[0].at('02 10:00')
    await phones[0].store.put('user_settings', { id, measurement_day: 1 })
    phones[1].at('02 12:00')
    await phones[1].store.put('user_settings', { id, language: 'en' })
    phones[2].at('02 11:00')
    await phones[2].store.put('user_settings', { id, background: 'aurora' })

    await syncAll(order.map((index) => phones[index]), phones)

    await everywhere(remote, phones, id, { measurement_day: 1, language: 'en', background: 'aurora' })
  })

  it.each(orders([0, 1, 2]).filter((order) => order.indexOf(1) > order.indexOf(2)))('tre telefona: e njëjta fushë te dy, një tjetër te i treti (%i, %i, %i)', async (...order) => {
    const phones = [phone(remote), phone(remote), phone(remote)]
    const id = await seeded(remote, phones, { measurement_day: 7, language: 'sq' })
    phones[0].at('02 10:00')
    await phones[0].store.put('user_settings', { id, measurement_day: 1 })
    phones[1].at('02 12:00')
    await phones[1].store.put('user_settings', { id, language: 'en' })
    phones[2].at('02 11:00')
    await phones[2].store.put('user_settings', { id, measurement_day: 3 })

    await syncAll(order.map((index) => phones[index]), phones)

    await everywhere(remote, phones, id, { measurement_day: 3, language: 'en' })
  })

  it.each([['a', 'b'], ['b', 'a']])('çelësat e jsonb (%s, %s): secili me orën e vet', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const id = await seeded(remote, [phones.a, phones.b], { reminders: { meals: true, water: false }, meal_plan: { logging: 'plan', skipped: [] } })
    phones.a.at('02 08:00')
    await phones.a.store.patchKeys('user_settings', id, 'reminders', { meals: false, 'program_days:x': { days: [1] } })
    phones.b.at('02 12:00')
    await phones.b.store.patchKeys('user_settings', id, 'reminders', { meals: 'b', 'program_days:y': { days: [2] } })
    await phones.b.store.patchKeys('user_settings', id, 'meal_plan', { logging: 'free' })
    phones.a.at('03 08:00')
    await phones.a.store.patchKeys('user_settings', id, 'reminders', { water: true })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    const reminders = { water: true, 'program_days:x': { days: [1] }, 'program_days:y': { days: [2] }, meals: first === 'b' ? 'b' : false }
    await everywhere(remote, [phones.a, phones.b], id, {})
    expect(remote.rows('user_settings')[0].reminders).toMatchObject(reminders)
    expect(remote.rows('user_settings')[0].meal_plan).toMatchObject({ logging: 'free' })
  })

  it('një ndryshim që pret dërgimin ruan datën e vet edhe kur marrja e sjell përsëri të njëjtin version të serverit', async () => {
    const a = phone(remote)
    const id = await seeded(remote, [a], { measurement_day: 7 })
    a.at('02 10:00')
    await a.store.put('user_settings', { id, measurement_day: 1 })
    await run(a, '04 09:00')

    await everywhere(remote, [a], id, { measurement_day: 1, updated_at: '2026-12-02T10:00:00.000Z' })
  })

  it.each([['a', 'b'], ['b', 'a']])('kthimi te vlera e mëparshme si ndryshimi i fundit (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const id = await seeded(remote, [phones.a, phones.b], { wake_time: '07:00' })
    phones.a.at('02 08:00')
    await phones.a.store.put('user_settings', { id, wake_time: '05:00' })
    phones.b.at('02 10:00')
    await phones.b.store.put('user_settings', { id, wake_time: '09:00' })
    phones.a.at('02 12:00')
    await phones.a.store.put('user_settings', { id, wake_time: '07:00' })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    // Kur a sinkronizon i pari, serveri ka përsëri vlerën që b njihte dhe s'mban kohë për fushë: ndryshimi i b-së duket i
    // vetmi (kufiri te SPEC V249a).
    await everywhere(remote, [phones.a, phones.b], id, { wake_time: first === 'b' ? '07:00' : '09:00' })
  })

  it.each([['a', 'b'], ['b', 'a']])('seti merret i tëri nga njëri telefon, jo pjesë nga të dy (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const set = await phones.a.store.put('set_logs', { session_id: null, weight_kg: 50, reps: 10, rir: 2 })
    await run(phones.a, '01 09:00')
    await run(phones.b, '01 09:00')
    phones.b.at('02 10:00')
    await phones.b.store.put('set_logs', { id: set.id, weight_kg: 65 })
    phones.a.at('02 11:00')
    await phones.a.store.put('set_logs', { id: set.id, weight_kg: 60, reps: 8 })
    phones.b.at('02 12:00')
    await phones.b.store.put('set_logs', { id: set.id, reps: 6 })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    expect(remote.rows('set_logs')[0]).toMatchObject({ weight_kg: 65, reps: 6, rir: 2 })
    for (const device of [phones.a, phones.b]) expect(await device.db.set_logs.get(set.id)).toMatchObject({ weight_kg: 65, reps: 6, _dirty: CLEAN })
  })

  it.each([['a', 'b'], ['b', 'a']])('stërvitja e fshirë nuk kthehet bosh kur telefoni tjetër e mbyll vetë më vonë (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    phones.a.at('01 18:00')
    const session = await phones.a.store.put('workout_sessions', { date: '2026-12-01', status: 'in_progress', started_at: '2026-12-01T18:00:00.000Z', program_id: null })
    await phones.a.store.put('set_logs', { session_id: session.id, weight_kg: 60, reps: 8, logged_at: '2026-12-01T18:10:00.000Z' })
    await run(phones.a, '01 18:20')
    await run(phones.b, '01 18:21')
    phones.a.at('01 19:00')
    await phones.a.store.put('workout_sessions', { id: session.id, status: 'completed', ended_at: '2026-12-01T19:00:00.000Z' })
    phones.a.at('01 19:05')
    await deleteSession(phones.a.store, session.id)
    phones.b.at('02 12:00')
    await closeForgottenSessions(phones.b.store)
    expect(await phones.b.store.get('workout_sessions', session.id)).toMatchObject({ status: 'completed' })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    expect(remote.rows('workout_sessions')[0].deleted_at).not.toBeNull()
    for (const device of [phones.a, phones.b]) {
      expect(await device.store.get('workout_sessions', session.id)).toBeUndefined()
      expect(await device.db.workout_sessions.get(session.id)).toMatchObject({ _dirty: CLEAN })
    }
  })

  it.each([['a', 'b'], ['b', 'a']])('programi i fshirë nuk kthehet bosh kur telefoni tjetër e riemërton më vonë (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const program = await phones.a.store.put('programs', { name: 'Imi' })
    const block = await phones.a.store.put('program_blocks', { program_id: program.id, position: 0, name: 'A', weeks: 4 })
    const day = await phones.a.store.put('program_days', { program_id: program.id, position: 0, name: 'A' })
    await run(phones.a, '01 09:00')
    await run(phones.b, '01 09:00')
    phones.a.at('02 10:00')
    // Një fshirje me shumë rreshta (drafti bosh, `removeDay`…): "Hiqe programin" vetëm e shënon (V264a).
    await phones.a.store.setDeleted([{ table: 'program_blocks', id: block.id }, { table: 'program_days', id: day.id }, { table: 'programs', id: program.id }], true)
    phones.b.at('03 10:00')
    await phones.b.store.put('programs', { id: program.id, name: 'Imi 2' })
    await phones.b.store.put('program_blocks', { id: block.id, name: 'B' })
    await phones.b.store.put('program_days', { id: day.id, name: 'B' })

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    for (const table of ['programs', 'program_blocks', 'program_days'] as const) {
      expect(remote.rows(table)[0].deleted_at).not.toBeNull()
      for (const device of [phones.a, phones.b]) expect(await device.store.all(table)).toEqual([])
    }
  })

  it.each([['a', 'b'], ['b', 'a']])('"Zhbëj" i fshirjes së sinkronizuar e kthen stërvitjen (%s, %s)', async (first, second) => {
    const phones = { a: phone(remote), b: phone(remote) }
    const session = await phones.a.store.put('workout_sessions', { date: '2026-12-01', status: 'completed', program_id: null })
    await run(phones.a, '01 09:00')
    await run(phones.b, '01 09:00')
    phones.a.at('02 10:00')
    const rows = [{ table: 'workout_sessions' as const, id: session.id }]
    await phones.a.store.setDeleted(rows, true)
    await run(phones.a, '02 10:01')
    phones.a.at('02 10:02')
    await phones.a.store.setDeleted(rows, false)

    await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

    expect(remote.rows('workout_sessions')[0].deleted_at).toBeNull()
    for (const device of [phones.a, phones.b]) expect(await device.store.get('workout_sessions', session.id)).toBeDefined()
  })

  describe.each([
    { sync: ['a', 'b'] },
    { sync: ['b', 'a'] },
  ])('fshirja te a, ndryshimi te b; sinkronizimi $sync', ({ sync }) => {
    it.each([
      { deleted: '02 10:00', edited: '03 10:00', alive: true },
      { deleted: '03 10:00', edited: '02 10:00', alive: false },
    ])('fshirja $deleted, ndryshimi $edited: fiton i fundit', async ({ deleted, edited, alive }) => {
      const phones = { a: phone(remote), b: phone(remote) }
      const entry = await phones.a.store.put('diary_entries', { date: '2026-12-01', meal: 'lunch', kcal: 500 })
      await run(phones.a, '01 09:00')
      await run(phones.b, '01 09:00')
      phones.a.at(deleted)
      await phones.a.store.remove('diary_entries', entry.id)
      phones.b.at(edited)
      await phones.b.store.put('diary_entries', { id: entry.id, kcal: 650 })

      await syncAll(sync.map((name) => phones[name as 'a']), [phones.a, phones.b])

      const row = remote.rows('diary_entries')[0]
      expect(row.deleted_at === null).toBe(alive)
      if (alive) expect(row.kcal).toBe(650)
      for (const device of [phones.a, phones.b]) {
        expect((await device.store.get('diary_entries', entry.id)) !== undefined).toBe(alive)
        expect(await device.db.diary_entries.get(entry.id)).toMatchObject({ _dirty: CLEAN })
      }
    })

    it('një fshirje më e vjetër që pastroi datat e ciklit nuk e zbraz rreshtin e ndryshuar më vonë', async () => {
      const phones = { a: phone(remote), b: phone(remote) }
      const entry = await phones.a.store.put('cycle_logs', { start_date: '2026-11-20', end_date: null })
      await run(phones.a, '01 09:00')
      await run(phones.b, '01 09:00')
      phones.a.at('02 10:00')
      await phones.a.store.remove('cycle_logs', entry.id, { scrub: { start_date: '1970-01-01', end_date: null } })
      phones.b.at('03 10:00')
      await phones.b.store.put('cycle_logs', { id: entry.id, end_date: '2026-11-25' })

      await syncAll(sync.map((name) => phones[name as 'a']), [phones.a, phones.b])

      expect(remote.rows('cycle_logs')[0]).toMatchObject({ deleted_at: null, start_date: '2026-11-20', end_date: '2026-11-25' })
      for (const device of [phones.a, phones.b]) expect(await device.store.get('cycle_logs', entry.id)).toMatchObject({ start_date: '2026-11-20', end_date: '2026-11-25' })
    })
  })

  describe.each([{ skew: -7 }, { skew: 7 }])('ora e telefonit b gabon $skew minuta', ({ skew }) => {
    it.each([['a', 'b'], ['b', 'a']])('b e pa ndryshimin e a-së dhe e ndërroi pas tij: fiton b (%s, %s)', async (first, second) => {
      const phones = { a: phone(remote), b: phone(remote, skew) }
      const id = await seeded(remote, [phones.a, phones.b], { measurement_day: 7 })
      phones.a.at('02 10:00')
      await phones.a.store.put('user_settings', { id, measurement_day: 1 })
      await run(phones.a, '02 10:00')
      await run(phones.b, '02 10:01')
      phones.b.at('02 10:02')
      await phones.b.store.put('user_settings', { id, measurement_day: 3 })

      await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

      await everywhere(remote, [phones.a, phones.b], id, { measurement_day: 3 })
    })

    it.each([['a', 'b'], ['b', 'a']])('pa internet, me një orë mes tyre: fiton ai që u bë më vonë (%s, %s)', async (first, second) => {
      const phones = { a: phone(remote), b: phone(remote, skew) }
      const id = await seeded(remote, [phones.a, phones.b], { measurement_day: 7, language: 'sq' })
      phones.b.at('02 09:00')
      await phones.b.store.put('user_settings', { id, measurement_day: 3, language: 'en' })
      phones.a.at('02 10:00')
      await phones.a.store.put('user_settings', { id, measurement_day: 1 })

      await syncAll([first, second].map((name) => phones[name as 'a']), [phones.a, phones.b])

      await everywhere(remote, [phones.a, phones.b], id, { measurement_day: 1, language: 'en' })
    })
  })
})
