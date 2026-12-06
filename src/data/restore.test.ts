import { createDatabase } from './db'
import { buildExport } from './export'
import { naturalId } from './natural-id'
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
  const session = await store.put('workout_sessions', { date: '2026-11-20', program_id: null })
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
    expect(result).toEqual({ added: 7, updated: 0, skipped: 0 })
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
    expect(await restoreExport(db, file, { userId: OLD, now: () => NOW })).toEqual({ added: 0, updated: 0, skipped: 7 })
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
    expect(exercise.id).toBe(await naturalId(['restore', NEW, 'ex-1']))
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
