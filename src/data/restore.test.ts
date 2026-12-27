import { createDatabase } from './db'
import { buildExport } from './export'
import { lighterSessions, workoutKey } from './lighter-day'
import { naturalId } from './natural-id'
import { naturalRowId } from './natural-keys'
import { rememberDays, savedDays } from './program-days'
import { completeOnboarding } from './profile'
import { parseExport, restoreExport, restorePreview } from './restore'
import { createLocalStore } from './store'
import { PENDING } from './tables'

const OLD = '11111111-1111-4111-8111-111111111111'
const NEW = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2026-12-06T10:00:00.000Z')

const fresh = () => createDatabase(`restore-${crypto.randomUUID()}`)
const storeFor = (db: ReturnType<typeof fresh>, userId: string, at = NOW) => createLocalStore(db, { userId: () => userId, now: () => at })

async function sample() {
  const db = fresh()
  const store = storeFor(db, OLD, new Date('2026-11-20T08:00:00.000Z'))
  const session = await store.put('workout_sessions', { date: '2026-11-20', program_id: null, status: 'completed' })
  // Një e kapërcyer dhe një e hapur nuk janë stërvitje të bëra (V250f).
  await store.put('workout_sessions', { date: '2026-11-21', program_id: null, status: 'skipped' })
  await store.put('workout_sessions', { date: '2026-11-22', program_id: null, status: 'in_progress' })
  await store.put('set_logs', { session_id: session.id, exercise_id: null, reps: 8, weight_kg: 60 })
  await store.put('set_logs', { session_id: session.id, exercise_id: null, reps: 8, weight_kg: 62.5 })
  await store.put('diary_entries', { date: '2026-11-20', name: 'Rice' })
  await store.put('diary_entries', { date: '2026-11-20', name: 'Eggs' })
  await store.put('diary_entries', { date: '2026-11-21', name: 'Oats' })
  await store.put('body_measurements', { date: '2026-11-20', weight_kg: 80 })
  const file = await buildExport(db, { version: '0.1.0', userId: OLD, now: () => new Date('2026-11-30T09:00:00.000Z') })
  return { file, session }
}

describe('parseExport', () => {
  it('skedari i vlefshëm kthehet; problemet kthejnë arsyen', async () => {
    const { file } = await sample()
    expect(parseExport(JSON.stringify(file), '9.9.9')).toMatchObject({ ok: true })
    expect(parseExport('{nuk është json', '9.9.9')).toEqual({ ok: false, problem: 'not_json' })
    expect(parseExport('[1,2]', '9.9.9')).toEqual({ ok: false, problem: 'not_json' })
    expect(parseExport(JSON.stringify({ ...file, app: 'Tjetër' }), '9.9.9')).toEqual({ ok: false, problem: 'other_app' })
    expect(parseExport(JSON.stringify({ ...file, tables: 'x' }), '9.9.9')).toEqual({ ok: false, problem: 'not_json' })
    expect(parseExport(JSON.stringify({ ...file, version: '10.0.0' }), '9.9.9')).toEqual({ ok: false, problem: 'too_new' })
    expect(parseExport(JSON.stringify({ ...file, tables: {} }), '9.9.9')).toEqual({ ok: false, problem: 'empty' })
    // Vetëm tabela që nuk rikthehen: skedari është bosh për rikthimin.
    expect(parseExport(JSON.stringify({ ...file, tables: { ai_usage: [{ id: 'a' }] } }), '9.9.9')).toEqual({ ok: false, problem: 'empty' })
  })

  it('parapamja numëron stërvitjet, setet, ditët unike të ushqimit dhe matjet', async () => {
    const { file } = await sample()
    expect(restorePreview(file)).toEqual({ exportedAt: '2026-11-30T09:00:00.000Z', version: '0.1.0', workouts: 1, sets: 2, foodDays: 2, measurements: 1 })
  })
})

describe('restoreExport', () => {
  it('te e njëjta llogari: rreshti që mungon shtohet me id-të e veta dhe pret dërgimin', async () => {
    const { file, session } = await sample()
    const db = fresh()
    const result = await restoreExport(db, file, { userId: OLD, now: () => NOW })
    expect(result).toEqual({ added: 9, updated: 0, skipped: 0 })
    const restored = await db.workout_sessions.get(session.id)
    expect(restored).toMatchObject({ user_id: OLD, _dirty: PENDING, created_at: '2026-11-20T08:00:00.000Z' })
    expect(await db.set_logs.filter((row) => row.session_id === session.id).count()).toBe(2)
  })

  it('bashkon: rreshti më i ri mbetet, rreshti më i vjetër i skedarit anashkalohet, rreshti më i ri i skedarit fiton', async () => {
    const { file } = await sample()
    const db = fresh()
    await restoreExport(db, file, { userId: OLD, now: () => NOW })
    const [measurement] = await db.body_measurements.toArray()
    // Lokali ndryshon më vonë: skedari nuk e mbishkruan.
    await db.body_measurements.put({ ...measurement, weight_kg: 79, updated_at: '2026-12-01T00:00:00.000Z', server_updated_at: '2026-12-01T00:00:01.000Z' })
    expect(await restoreExport(db, file, { userId: OLD, now: () => NOW })).toEqual({ added: 0, updated: 0, skipped: 9 })
    expect((await db.body_measurements.get(measurement.id))?.weight_kg).toBe(79)
    // Skedari më i ri fiton, me kursorin e serverit të lokalit.
    const newer = { ...file, tables: { ...file.tables, body_measurements: [{ ...file.tables.body_measurements[0], weight_kg: 78, updated_at: '2026-12-05T00:00:00.000Z' }] } }
    expect(await restoreExport(db, newer, { userId: OLD, now: () => NOW })).toMatchObject({ added: 0, updated: 1 })
    expect(await db.body_measurements.get(measurement.id)).toMatchObject({ weight_kg: 78, _dirty: PENDING, server_updated_at: '2026-12-01T00:00:01.000Z' })
  })

  it('rreshti i fshirë lokalisht dhe më i ri se skedari nuk kthehet', async () => {
    const { file } = await sample()
    const db = fresh()
    await restoreExport(db, file, { userId: OLD, now: () => NOW })
    const store = storeFor(db, OLD, new Date('2026-12-02T00:00:00.000Z'))
    const [measurement] = await db.body_measurements.toArray()
    await store.remove('body_measurements', measurement.id)
    await restoreExport(db, file, { userId: OLD, now: () => NOW })
    expect(await store.all('body_measurements')).toEqual([])
  })

  it('llogari tjetër: id të reja nga naturalId, çelësat e huaj rimapohen, user_id bëhet i tanishmi', async () => {
    const { file, session } = await sample()
    const db = fresh()
    await restoreExport(db, file, { userId: NEW, now: () => NOW })
    const newSessionId = await naturalId(['restore', NEW, session.id])
    expect(await db.workout_sessions.get(session.id)).toBeUndefined()
    expect(await db.workout_sessions.get(newSessionId)).toMatchObject({ user_id: NEW, date: '2026-11-20', _dirty: PENDING })
    const sets = await db.set_logs.toArray()
    expect(sets).toHaveLength(2)
    expect(sets.every((row) => row.user_id === NEW && row.session_id === newSessionId)).toBe(true)
    expect(sets.map((row) => row.id)).toContain(await naturalId(['restore', NEW, file.tables.set_logs[0].id]))
    // Rikthimi i dytë nuk dyfishon.
    expect(await restoreExport(db, file, { userId: NEW, now: () => NOW })).toMatchObject({ added: 0 })
  })

  it('kolonat `*_id` që nuk tregojnë një id të skedarit (library_id) mbeten të pandryshuara', async () => {
    const { file } = await sample()
    const withLibrary = { ...file, tables: { ...file.tables, exercises: [{ id: 'ex-1', user_id: OLD, created_at: '2026-11-20T08:00:00.000Z', updated_at: '2026-11-20T08:00:00.000Z', deleted_at: null, library_id: 'bench-press', name: 'Bench' }] } }
    const db = fresh()
    await restoreExport(db, withLibrary as never, { userId: NEW, now: () => NOW })
    const [exercise] = await db.exercises.toArray()
    expect(exercise.library_id).toBe('bench-press')
    // Ushtrimi i bibliotekës është tabelë natyrore: merr id-në natyrore të llogarisë së re (si një telefon tjetër i saj).
    expect(exercise.id).toBe(await naturalRowId('exercises', { user_id: NEW, library_id: 'bench-press' }))
  })

  it('llogari tjetër: id-të brenda një çelësi ose teksti (java e lehtë, ndërrimi i mbajtur, gatimi) rimapohen', async () => {
    const { file, session } = await sample()
    const at = '2026-11-25T08:00:00.000Z'
    const settings = { id: 'settings-old', user_id: OLD, created_at: at, updated_at: at, deleted_at: null, reminders: { [`light_weeks:${session.id}|1|${session.id}|2`]: { on: '2026-11-25' }, swap_keep: { [`${session.id}:${session.id}`]: 'no' } } }
    const food = { id: 'food-old', user_id: OLD, created_at: at, updated_at: at, deleted_at: null, name: 'Pasul', source: 'custom', source_id: `dish:${session.id}#2` }
    const db = fresh()
    await restoreExport(db, { ...file, tables: { ...file.tables, user_settings: [settings], foods: [food] } } as never, { userId: NEW, now: () => NOW })
    const id = await naturalId(['restore', NEW, session.id])
    const [row] = await db.user_settings.toArray()
    expect(row.reminders).toEqual({ [`light_weeks:${id}|1|${id}|2`]: { on: '2026-11-25' }, swap_keep: { [`${id}:${id}`]: 'no' } })
    expect((await db.foods.toArray()).map((entry) => entry.source_id)).toContain(`dish:${id}#2`)
  })

  it('llogari tjetër: rreshti me çelës unik që telefoni e ka bashkohet me të (një rresht cilësimesh), matja merr id-në natyrore', async () => {
    const { file } = await sample()
    const at = '2026-11-25T08:00:00.000Z'
    const settings = { id: 'settings-old', user_id: OLD, created_at: at, updated_at: at, deleted_at: null, weight_unit: 'lb', display_name: 'Andi' }
    const withSettings = { ...file, tables: { ...file.tables, user_settings: [settings] } }
    const db = fresh()
    const mine = await storeFor(db, NEW, new Date('2026-12-06T09:00:00.000Z')).put('user_settings', { weight_unit: 'kg' })

    const result = await restoreExport(db, withSettings as never, { userId: NEW, now: () => NOW })
    const rows = await db.user_settings.toArray()
    expect(rows).toHaveLength(1)
    // Cilësimet e telefonit janë më të reja: mbeten, rreshti i skedarit anashkalohet.
    expect(rows[0]).toMatchObject({ id: mine.id, weight_unit: 'kg' })
    expect(result.skipped).toBe(1)
    const [measurement] = await db.body_measurements.toArray()
    expect(measurement.id).toBe(await naturalRowId('body_measurements', { user_id: NEW, date: '2026-11-20' }))
  })

  it('llogari tjetër: id-të brenda jsonb (food:<id>) rimapohen; fotot dhe videot e formës nuk rikthehen', async () => {
    const { file } = await sample()
    const at = '2026-11-20T08:00:00.000Z'
    const base = { user_id: OLD, created_at: at, updated_at: at, deleted_at: null }
    const extra = {
      ...file,
      tables: {
        ...file.tables,
        foods: [{ ...base, id: 'food-old', name: 'Kos', source: 'own', source_id: null }],
        exercises: [{ ...base, id: 'lift-old', name: 'Squat im', library_id: null }],
        user_settings: [{ ...base, id: 'settings-old', reminders: { 'goal:a': { kind: 'lift', exerciseId: 'lift-old', kg: 100, reps: 5, by: '2027-03-01', createdOn: '2026-11-20' } } }],
        meal_templates: [{ ...base, id: 'meal-old', name: 'Mëngjesi', items: [{ food: 'food:food-old', grams: 200 }, { food: 'jim:oats', grams: 80 }] }],
        progress_photos: [{ ...base, id: 'photo-old', date: '2026-11-20', storage_path: `${OLD}/photo-old.jpg` }],
      },
    }
    const db = fresh()
    const result = await restoreExport(db, extra as never, { userId: NEW, now: () => NOW })
    const foodId = await naturalId(['restore', NEW, 'food-old'])
    const [meal] = await db.meal_templates.toArray()
    expect(meal.items).toEqual([{ food: `food:${foodId}`, grams: 200 }, { food: 'jim:oats', grams: 80 }])
    // Synimi (V186) mban ushtrimin te vlera: çelësi mbetet, ushtrimi është i ri.
    const [settings] = await db.user_settings.toArray()
    expect((settings.reminders as Record<string, { exerciseId: string }>)['goal:a'].exerciseId).toBe(await naturalId(['restore', NEW, 'lift-old']))
    expect(await db.progress_photos.count()).toBe(0)
    expect(result.skipped).toBe(1)

    // Te e njëjta llogari fotoja rikthehet.
    const own = fresh()
    await restoreExport(own, extra as never, { userId: OLD, now: () => NOW })
    expect(await own.progress_photos.count()).toBe(1)
  })

  it('llogari tjetër: seanca më e lehtë dhe ditët e ruajtura të programit mbeten (V249b)', async () => {
    const db = fresh()
    const store = storeFor(db, OLD, new Date('2026-11-20T08:00:00.000Z'))
    const settings = await store.put('user_settings', { wake_time: '07:00', reminders: { meals: true } })
    const program = await store.put('programs', { name: 'Imi' })
    await rememberDays(store, program.id, { days: [1, 4], times: { '4': '07:30' } })
    const block = await store.put('program_blocks', { program_id: program.id, position: 0, name: 'A', weeks: 4 })
    const day = await store.put('program_days', { program_id: program.id, position: 0, name: 'A' })
    const session = await store.put('workout_sessions', { date: '2026-11-20', started_at: '2026-11-20T08:00:00.000Z', program_id: program.id, block_id: block.id, week: 2, day_id: day.id })
    await store.put('daily_choices', { date: '2026-11-20', choice: 'lighter', workout: workoutKey({ blockId: block.id, week: 2, dayId: day.id }) })
    expect([...(await lighterSessions(store))]).toEqual([session.id])
    expect(settings.id).toBeTruthy()
    const file = await buildExport(db, { version: '0.1.0', userId: OLD, now: () => NOW })

    const other = fresh()
    await restoreExport(other, file, { userId: NEW, now: () => NOW })
    const restored = storeFor(other, NEW)
    const [newProgram] = await restored.all('programs')
    const [newSession] = await restored.all('workout_sessions')
    expect(newProgram.id).not.toBe(program.id)
    expect([...(await lighterSessions(restored))]).toEqual([newSession.id])
    expect(await savedDays(restored, newProgram.id)).toEqual({ days: [1, 4], times: { '4': '07:30' } })
    const [row] = await restored.all('user_settings')
    expect(Object.keys(row.reminders as object).sort()).toEqual(['meals', `program_days:${newProgram.id}`])
  })

  it('llogari tjetër pas hapave të parë: cilësimet e reja mbeten, ditët e ruajtura të programit shtohen (V249b)', async () => {
    const db = fresh()
    const store = storeFor(db, OLD, new Date('2026-11-20T08:00:00.000Z'))
    await store.put('user_settings', { wake_time: '05:00', reminders: { meals: true } })
    const program = await store.put('programs', { name: 'Imi' })
    await rememberDays(store, program.id, { days: [1, 4], times: { '4': '07:30' } })
    const file = await buildExport(db, { version: '0.1.0', userId: OLD, now: () => NOW })

    const other = fresh()
    const restored = storeFor(other, NEW)
    await completeOnboarding(restored, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => NOW)
    const [before] = await restored.all('user_settings')
    await restoreExport(other, file, { userId: NEW, now: () => NOW })

    const newProgram = (await other.programs.toArray()).find((row) => row.name === 'Imi')!
    const after = (await other.user_settings.toArray())[0]
    expect(after.wake_time).toBe(before.wake_time)
    expect(after.reminders).not.toHaveProperty('meals')
    expect((after.reminders as Record<string, unknown>)[`program_days:${newProgram.id}`]).toEqual({ days: [1, 4], times: { '4': '07:30' } })
    expect(after._dirty).toBe(PENDING)
    expect(Date.parse(after.updated_at)).toBeGreaterThan(Date.parse(before.updated_at))
  })

  it('llogari tjetër: ushqimi i një suplementi tregon ende suplementin e vet', async () => {
    const db = fresh()
    const store = storeFor(db, OLD)
    const supplement = await store.put('supplements', { name: 'Kreatina' })
    await store.put('diary_entries', { date: '2026-11-20', source_id: `supplement:${supplement.id}` })
    await store.put('diary_entries', { date: '2026-11-20', source_id: 'jim:chicken' })
    const file = await buildExport(db, { version: '0.1.0', userId: OLD, now: () => NOW })

    const other = fresh()
    await restoreExport(other, file, { userId: NEW, now: () => NOW })
    const [restored] = await other.supplements.toArray()
    expect((await other.diary_entries.toArray()).map((row) => row.source_id).sort()).toEqual(['jim:chicken', `supplement:${restored.id}`])
  })

  it('tabelat e përjashtuara nuk rikthehen', async () => {
    const { file } = await sample()
    const row = { id: 'x1', user_id: OLD, created_at: '2026-11-20T08:00:00.000Z', updated_at: '2026-11-20T08:00:00.000Z', deleted_at: null }
    const extra = { ...file, tables: { ...file.tables, ai_usage: [row], ai_limits: [row], mentor_notes: [row], food_products: [row] } }
    const db = fresh()
    await restoreExport(db, extra as never, { userId: OLD, now: () => NOW })
    expect(await db.ai_usage.count()).toBe(0)
    expect(await db.ai_limits.count()).toBe(0)
    expect(await db.mentor_notes.count()).toBe(0)
    expect(await db.food_products.count()).toBe(0)
  })

  it('rreshtat pa id anashkalohen dhe numërohen', async () => {
    const { file } = await sample()
    const broken = { ...file, tables: { ...file.tables, supplements: [null, 5, { name: 'pa id' }] } }
    const db = fresh()
    const result = await restoreExport(db, broken as never, { userId: OLD, now: () => NOW })
    expect(result.skipped).toBe(3)
    expect(await db.supplements.count()).toBe(0)
  })
})
