import { createFakeRemote, type FakeRemote } from '@/test/fake-remote'
import type { LibraryExercise } from '@/program/library'
import { startCycle } from './cycle'
import { createDatabase, type LocalDatabase } from './db'
import { liftOutlooks, removeExerciseGoal, saveExerciseGoal } from './exercise-goals'
import { naturalId } from './natural-id'
import { saveMeasurement } from './progress'
import { createLocalStore, type LocalStore } from './store'
import { createSync } from './sync'
import { CLEAN, type TableName } from './tables'
import { exerciseFromLibrary } from './training'

// V119: dy telefona të të njëjtit përdorues, pa internet, pastaj sinkronizimi. Serveri i rremë zbaton
// sync_touch (një version më i vjetër injorohet pa gabim), përditësimin vetëm të kolonave të dërguara
// (si upsert-i i PostgREST) dhe indekset unike të tabelave me çelës natyror (23505).

const USER = '11111111-1111-4111-8111-111111111111'

interface Phone {
  db: LocalDatabase
  store: LocalStore
  sync: ReturnType<typeof createSync>
  /** Ora e telefonit, në 1 dhjetor 2026 (UTC). */
  at: (time: string) => void
}

function phone(remote: FakeRemote): Phone {
  const db = createDatabase(`two-phones-${crypto.randomUUID()}`)
  let clock = Date.parse('2026-12-01T08:00:00.000Z')
  const now = () => new Date(clock)
  const userId = () => USER
  return {
    db,
    store: createLocalStore(db, { userId, now }),
    sync: createSync({ db, remote, userId, now }),
    at: (time) => {
      clock = Date.parse(`2026-12-01T${time}.000Z`)
    },
  }
}

/** A sinkronizon, pastaj B, pastaj përsëri A (si dy telefona që sinkronizohen njëri pas tjetrit). */
async function syncInTurn(a: Phone, b: Phone) {
  for (const device of [a, b, a]) expect(await device.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
}

/** Rreshti si te një version i app-it para V119: pret dërgimin pa fushat e ndryshuara. */
async function withoutChanged(device: Phone, table: TableName, id: string) {
  const row = await device.db[table].get(id)
  await device.db[table].put({ ...row!, _changed: undefined, _base: undefined })
}

const library = (id: string, name: string): LibraryExercise => ({ id, name, equipment: 'barbell', primary: ['chest'], secondary: ['triceps'] })

describe('dy telefona pa humbje të dhënash (V119)', () => {
  let remote: FakeRemote
  let a: Phone
  let b: Phone
  beforeEach(() => {
    remote = createFakeRemote()
    a = phone(remote)
    b = phone(remote)
  })

  // A ndryshon në timeA, B në timeB; A sinkronizon i pari. Të dyja radhët: ai që sinkronizon i dyti ka ndryshimin më të ri, ose më të vjetër.
  describe.each([
    { order: 'B ndryshoi më vonë', timeA: '08:10:00', timeB: '08:20:00' },
    { order: 'B ndryshoi më herët', timeA: '08:20:00', timeB: '08:10:00' },
  ])('$order', ({ timeA, timeB }) => {
    it('fusha të ndryshme të user_settings (edhe çelësa të ndryshëm të reminders): pas sinkronizimit të dy kanë gjithçka', async () => {
      const settings = await a.store.put('user_settings', {
        language: 'sq',
        background: 'none',
        measurement_day: 7,
        reminders: { meals: true, supplements: true, old: true },
        meal_plan: { logging: 'plan', skipped: [] },
      })
      await a.sync.run()
      await b.sync.run()

      remote.offline = true
      a.at(timeA)
      // A rishkruan gjithë objektin e reminders: ndryshon meals, shton plan_base dhe heq old.
      await a.store.put('user_settings', { id: settings.id, language: 'en', reminders: { meals: false, supplements: true, plan_base: 'jim' } })
      b.at(timeB)
      await b.store.put('user_settings', {
        id: settings.id,
        background: 'aurora',
        reminders: { meals: true, supplements: false, old: true },
        meal_plan: { logging: 'free', skipped: [] },
      })
      remote.offline = false
      await syncInTurn(a, b)

      const expected = { language: 'en', background: 'aurora', measurement_day: 7 }
      const reminders = { meals: false, supplements: false, plan_base: 'jim' }
      const mealPlan = { logging: 'free', skipped: [] }
      expect(remote.rows('user_settings')).toHaveLength(1)
      expect(remote.rows('user_settings')[0]).toMatchObject(expected)
      expect(remote.rows('user_settings')[0].reminders).toEqual(reminders)
      for (const device of [a, b]) {
        const row = await device.store.get('user_settings', settings.id)
        expect(row).toMatchObject({ ...expected, _dirty: CLEAN })
        expect(row?.reminders).toEqual(reminders)
        expect(row?.meal_plan).toEqual(mealPlan)
      }
    })

    it('nga një synim në çdo telefon (V186e): mbeten të dy, dhe ai i hequr nuk kthehet', async () => {
      const [bench, squat, row] = ['1', '2', '3'].map((digit) => `${digit.repeat(8)}-1111-4111-8111-111111111111`)
      const goal = (exerciseId: string, kg: number) => ({ exerciseId, kg, reps: 5, by: '2027-03-01' })
      await a.store.put('user_settings', { reminders: { meals: true } })
      await saveExerciseGoal(a.store, goal(row, 60))
      await a.sync.run()
      await b.sync.run()

      remote.offline = true
      a.at(timeA)
      await saveExerciseGoal(a.store, goal(bench, 80))
      await removeExerciseGoal(a.store, row)
      b.at(timeB)
      await saveExerciseGoal(b.store, goal(squat, 120))
      remote.offline = false
      await syncInTurn(a, b)

      for (const device of [a, b]) {
        const goals = [...(await liftOutlooks(device.store))].map(([id, outlook]) => [id, outlook.goal?.kg]).sort()
        expect(goals).toEqual([[bench, 80], [squat, 120]])
      }
    })

    it('e njëjta fushë në të dy telefonat: fiton ndryshimi më i ri', async () => {
      const settings = await a.store.put('user_settings', { measurement_day: 7, reminders: { meals: true, plan_base: 'start' } })
      await a.sync.run()
      await b.sync.run()

      remote.offline = true
      a.at(timeA)
      await a.store.put('user_settings', { id: settings.id, measurement_day: 1, reminders: { meals: true, plan_base: 'a' } })
      b.at(timeB)
      await b.store.put('user_settings', { id: settings.id, measurement_day: 3, reminders: { meals: true, plan_base: 'b', water: true } })
      remote.offline = false
      await syncInTurn(a, b)

      const newer = timeA > timeB ? { measurement_day: 1, plan_base: 'a' } : { measurement_day: 3, plan_base: 'b' }
      for (const row of [remote.rows('user_settings')[0], await a.store.get('user_settings', settings.id), await b.store.get('user_settings', settings.id)]) {
        expect(row).toMatchObject({ measurement_day: newer.measurement_day })
        expect(row?.reminders).toEqual({ meals: true, plan_base: newer.plan_base, water: true })
      }
    })

    it('një fshirje në njërin dhe një ndryshim në tjetrin: fiton më i riu', async () => {
      const entry = await a.store.put('diary_entries', { date: '2026-12-01', meal: 'lunch', kcal: 500 })
      await a.sync.run()
      await b.sync.run()

      remote.offline = true
      a.at(timeA)
      await a.store.remove('diary_entries', entry.id)
      b.at(timeB)
      await b.store.put('diary_entries', { id: entry.id, kcal: 650 })
      remote.offline = false
      await syncInTurn(a, b)

      // Ndryshimi më i ri e kthen rreshtin; fshirja më e re i hedh ndryshimet e tjetrit.
      const editNewer = timeB > timeA
      const expected = editNewer ? { kcal: 650, deleted_at: null } : { kcal: 500, deleted_at: `2026-12-01T${timeA}.000Z` }
      expect(remote.rows('diary_entries')[0]).toMatchObject(expected)
      for (const device of [a, b]) {
        if (editNewer) expect(await device.store.get('diary_entries', entry.id)).toMatchObject({ kcal: 650 })
        else expect(await device.store.get('diary_entries', entry.id)).toBeUndefined()
        expect(await device.db.diary_entries.get(entry.id)).toMatchObject({ ...expected, _dirty: CLEAN })
      }
    })
  })

  it('dy telefona shënojnë peshën e së njëjtës datë: mbetet një rresht, me fushat e të dyve', async () => {
    remote.offline = true
    a.at('08:10:00')
    await saveMeasurement(a.store, '2026-12-01', { weight_kg: 80, waist_cm: 84 })
    b.at('08:20:00')
    await saveMeasurement(b.store, '2026-12-01', { weight_kg: 81 })
    remote.offline = false
    await syncInTurn(a, b)

    const id = await naturalId(['body_measurements', USER, '2026-12-01'])
    expect(remote.rows('body_measurements')).toEqual([expect.objectContaining({ id, weight_kg: 81, waist_cm: 84 })])
    for (const device of [a, b]) {
      expect(await device.store.all('body_measurements')).toEqual([expect.objectContaining({ id, weight_kg: 81, waist_cm: 84, _dirty: CLEAN })])
    }
  })

  it('i njëjti ushtrim i bibliotekës, i krijuar në të dy me sete: një ushtrim, dhe setet e të dyve tregojnë atë', async () => {
    remote.offline = true
    const bench = library('Barbell_Bench_Press_-_Medium_Grip', 'Barbell Bench Press')
    const ids: string[] = []
    for (const [device, time, reps] of [
      [a, '08:10:00', 10],
      [b, '08:20:00', 8],
    ] as const) {
      device.at(time)
      const exerciseId = await exerciseFromLibrary(device.store, bench)
      ids.push(exerciseId)
      const session = await device.store.put('workout_sessions', { date: '2026-12-01', status: 'completed' })
      await device.store.put('set_logs', { session_id: session.id, exercise_id: exerciseId, position: 0, set_number: 1, weight_kg: 60, reps })
    }
    remote.offline = false
    await syncInTurn(a, b)

    expect(ids[0]).toBe(ids[1])
    expect(remote.rows('exercises').map((row) => row.id)).toEqual([ids[0]])
    expect(remote.rows('set_logs').map((row) => row.exercise_id)).toEqual([ids[0], ids[0]])
    for (const device of [a, b]) {
      expect((await device.store.all('exercises')).map((row) => row.id)).toEqual([ids[0]])
      expect((await device.store.all('set_logs')).map((row) => row.exercise_id)).toEqual([ids[0], ids[0]])
    }
  })

  // V119 (3): një rresht i krijuar para id-ve natyrore (id i rastit) që serveri e refuzon për çelës unik.
  it('23505: kopja lokale bashkohet me rreshtin e serverit, rreshtat që e tregonin kalojnë te ai, dhe kopja fshihet nga baza lokale', async () => {
    const bench = library('Barbell_Bench_Press_-_Medium_Grip', 'Barbell Bench Press')
    a.at('08:10:00')
    const serverId = await exerciseFromLibrary(a.store, bench)
    await a.sync.run()

    // B, me një version të vjetër: i njëjti ushtrim me id të rastit, një video, një set dhe një slot që e tregojnë.
    remote.offline = true
    b.at('08:20:00')
    const oldId = crypto.randomUUID()
    await b.store.put('exercises', { id: oldId, library_id: bench.id, name: bench.name, equipment: 'barbell', video_url: 'https://youtu.be/bench' })
    const session = await b.store.put('workout_sessions', { date: '2026-12-01', status: 'completed' })
    const set = await b.store.put('set_logs', { session_id: session.id, exercise_id: oldId, position: 0, set_number: 1, weight_kg: 60, reps: 8 })
    const program = await b.store.put('programs', { name: 'Imi' })
    const day = await b.store.put('program_days', { program_id: program.id, position: 0, name: 'A' })
    const slot = await b.store.put('program_slots', { program_id: program.id, day_id: day.id, position: 0, exercise_id: oldId, sets: 3 })
    remote.offline = false

    expect(await b.sync.run()).toMatchObject({ status: 'ok', rejected: 0 })
    await a.sync.run()

    expect(await b.db.exercises.get(oldId)).toBeUndefined()
    expect(remote.rows('exercises')).toEqual([expect.objectContaining({ id: serverId, video_url: 'https://youtu.be/bench' })])
    expect(remote.rows('set_logs')).toEqual([expect.objectContaining({ id: set.id, exercise_id: serverId })])
    expect(remote.rows('program_slots')).toEqual([expect.objectContaining({ id: slot.id, exercise_id: serverId })])
    for (const device of [a, b]) {
      expect(await device.store.all('exercises')).toEqual([expect.objectContaining({ id: serverId, video_url: 'https://youtu.be/bench', _dirty: CLEAN })])
    }
    expect(await b.store.get('set_logs', set.id)).toMatchObject({ exercise_id: serverId, _dirty: CLEAN })
  })

  it('23505 kur telefoni ka ndryshuar edhe rreshtin e serverit: të dyja ndryshimet mbeten', async () => {
    const bench = library('Barbell_Bench_Press_-_Medium_Grip', 'Barbell Bench Press')
    const serverId = await exerciseFromLibrary(a.store, bench)
    await a.sync.run()
    await b.sync.run()

    remote.offline = true
    b.at('08:20:00')
    await b.store.put('exercises', { id: serverId, notes: 'Shpatullat poshtë' })
    // Renditet para rreshtit të serverit: kopja dërgohet e para, kur rreshti i serverit pret ende dërgimin në këtë telefon.
    const oldId = '00000000-0000-4000-8000-000000000001'
    await b.store.put('exercises', { id: oldId, library_id: bench.id, name: bench.name, equipment: 'barbell', video_url: 'https://youtu.be/bench' })
    remote.offline = false
    await syncInTurn(a, b)

    for (const row of [...remote.rows('exercises'), ...(await a.store.all('exercises')), ...(await b.store.all('exercises'))]) {
      expect(row).toMatchObject({ id: serverId, notes: 'Shpatullat poshtë', video_url: 'https://youtu.be/bench' })
    }
    expect(await b.db.exercises.count()).toBe(1)
  })

  it('23505 te matjet: pesha e telefonit tjetër me id të vjetër bashkohet në një rresht', async () => {
    a.at('08:10:00')
    await saveMeasurement(a.store, '2026-12-01', { weight_kg: 80 })
    await a.sync.run()
    remote.offline = true
    b.at('08:20:00')
    const oldId = crypto.randomUUID()
    await b.store.put('body_measurements', { id: oldId, date: '2026-12-01', waist_cm: 83 })
    await withoutChanged(b, 'body_measurements', oldId)
    remote.offline = false
    await syncInTurn(a, b)

    expect(remote.rows('body_measurements')).toEqual([expect.objectContaining({ weight_kg: 80, waist_cm: 83 })])
    expect(await b.db.body_measurements.get(oldId)).toBeUndefined()
    for (const device of [a, b]) expect(await device.store.all('body_measurements')).toEqual([expect.objectContaining({ weight_kg: 80, waist_cm: 83 })])
  })

  it('rreshtat pa _changed (shkruar para V119) sillen si më parë: fiton i gjithë rreshti më i ri', async () => {
    const row = await a.store.put('body_measurements', { date: '2026-12-01', weight_kg: 80, waist_cm: 84 })
    await a.sync.run()
    await b.sync.run()

    remote.offline = true
    a.at('08:10:00')
    await a.store.put('body_measurements', { id: row.id, weight_kg: 79 })
    b.at('08:20:00')
    await b.store.put('body_measurements', { id: row.id, waist_cm: 83 })
    await withoutChanged(a, 'body_measurements', row.id)
    await withoutChanged(b, 'body_measurements', row.id)
    remote.offline = false
    await syncInTurn(a, b)

    for (const found of [remote.rows('body_measurements')[0], await a.store.get('body_measurements', row.id), await b.store.get('body_measurements', row.id)]) {
      expect(found).toMatchObject({ weight_kg: 80, waist_cm: 83 })
    }
  })

  it('rreshta me fusha të ndryshme në të njëjtin dërgim nuk fshijnë fushat e njëri-tjetrit te serveri', async () => {
    const first = await a.store.put('body_measurements', { date: '2026-11-30', weight_kg: 80, waist_cm: 84 })
    const second = await a.store.put('body_measurements', { date: '2026-12-01', weight_kg: 81, waist_cm: 85 })
    await a.sync.run()
    a.at('08:10:00')
    await a.store.put('body_measurements', { id: first.id, weight_kg: 79 })
    await a.store.put('body_measurements', { id: second.id, waist_cm: 86 })
    await a.sync.run()

    const byId = new Map(remote.rows('body_measurements').map((row) => [row.id, row]))
    expect(byId.get(first.id)).toMatchObject({ weight_kg: 79, waist_cm: 84 })
    expect(byId.get(second.id)).toMatchObject({ weight_kg: 81, waist_cm: 86 })
  })

  it('tabelat e tjera me indeks unik: e njëjta arritje dhe gjendja e mëngjesit në dy telefona bashkohen, pa rreshta të refuzuar', async () => {
    remote.offline = true
    a.at('08:10:00')
    const state = { date: '2026-12-01', energy: 3, sleep_minutes: 420, sleep_quality: 3, soreness: 1 }
    await a.store.put('achievements', { key: 'first_session', earned_on: '2026-12-01' })
    await a.store.put('daily_states', { ...state, mood: 4 })
    b.at('08:20:00')
    await b.store.put('achievements', { key: 'first_session', earned_on: '2026-12-01' })
    await b.store.put('daily_states', { ...state, mood: 2 })
    remote.offline = false
    await syncInTurn(a, b)

    expect(remote.rows('achievements').filter((row) => row.deleted_at === null)).toHaveLength(1)
    const states = remote.rows('daily_states').filter((row) => row.deleted_at === null)
    expect(states).toHaveLength(1)
    // E njëjta fushë në të dy: fiton më e reja (B).
    expect(states[0]).toMatchObject({ mood: 2, energy: 3 })
    for (const device of [a, b]) {
      expect(await device.db.daily_states.toArray()).toHaveLength(1)
      expect(await device.db.achievements.toArray()).toHaveLength(1)
    }
  })

  it('cikli (V124): "Filloi sot" në dy telefona pa internet bëhet një rresht, me id të rastit (jo nga user_id dhe data)', async () => {
    remote.offline = true
    a.at('08:10:00')
    await startCycle(a.store, '2026-12-01')
    b.at('08:20:00')
    await startCycle(b.store, '2026-12-01')
    remote.offline = false
    await syncInTurn(a, b)

    const live = remote.rows('cycle_logs').filter((row) => row.deleted_at === null)
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({ start_date: '2026-12-01', end_date: null })
    // Një mik i njeh user_id-të (friend_cards): id-ja nuk duhet të dalë prej tyre dhe datës.
    expect(live[0].id).not.toBe(await naturalId(['cycle_logs', USER, '2026-12-01']))
    for (const device of [a, b]) expect((await device.db.cycle_logs.toArray()).map((row) => row.id)).toEqual([live[0].id])
  })
})
