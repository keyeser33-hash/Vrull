import { parseLightSessions, parseLightWeeks } from '@/program/light-week'
import { parsePauses } from '@/program/pause'
import { createFakeRemote } from '@/test/fake-remote'
import { createDatabase } from './db'
import { buildExport } from './export'
import type { ExportFile } from './export'
import { completeOnboarding } from './profile'
import { restoreExport } from './restore'
import { createLocalStore } from './store'
import { createSync } from './sync'
import { readTargetsProfile, targetsFor } from './targets-profile'

// V262(f): kopja e rikthyer te një llogari me të dhëna e bashkon atë që jeton te `user_settings.reminders`.

const OLD = '11111111-1111-4111-8111-111111111111'
const NEW = '22222222-2222-4222-8222-222222222222'
const EXPORTED = new Date('2026-12-05T10:00:00.000Z')
const NOW = new Date('2026-12-10T10:00:00.000Z')

const fresh = () => createDatabase(`restore-settings-${crypto.randomUUID()}`)
const storeFor = (db: ReturnType<typeof fresh>, userId: string, at: Date) => createLocalStore(db, { userId: () => userId, now: () => at })
const pause = (to: string | null) => ({ to, reason: 'travel', at: null })

async function oldAccount() {
  const db = fresh()
  const at = new Date('2026-11-20T08:00:00.000Z')
  const store = storeFor(db, OLD, at)
  const session = await store.put('workout_sessions', { date: '2026-11-20', status: 'completed' })
  const program = await store.put('programs', { name: 'Imi' })
  const block = await store.put('program_blocks', { program_id: program.id, position: 0, name: 'A', weeks: 4 })
  const day = await store.put('program_days', { program_id: program.id, position: 0, name: 'A' })
  const slot = await store.put('program_slots', { day_id: day.id, position: 0 })
  const exercise = await store.put('exercises', { name: 'Shtytje e imja' })
  const food = await store.put('foods', { name: 'Gjella', source: 'custom' })
  await store.put('user_settings', {
    wake_time: '05:00',
    sex: 'male',
    height_cm: 180,
    activity: 'light',
    goal: 'gain',
    targets_from: '2026-10-01',
    training_days: [1, 3, 5],
    reminders: {
      meals: true,
      [`light_sessions:${session.id}`]: session.id,
      [`light_weeks:${program.id}|1|${block.id}|2`]: { programId: program.id, run: 1, blockId: block.id, week: 2, on: '2026-11-18', days: [day.id] },
      'pauses:2026-11-01': pause('2026-11-05'),
      'pauses:2026-12-01': pause(null),
      [`dish:${food.id}`]: { since: '2026-11-20T08:00:00.000Z', weighed: true, pot: null, totals: [] },
      'targets_before:2026-10-15': { sex: 'male', heightCm: 180, activity: 'sedentary', goal: 'lose', from: '2026-10-01', choice: null, sessions: 4 },
      hidden_exercises: { Barbell_Squat: '2026-11-02', Deadlift: '2026-11-02' },
      removed_exercises: { [exercise.id]: '2026-11-03' },
      swap_log: { [slot.id]: [[session.id, exercise.id]] },
      swap_keep: { [`${slot.id}:${exercise.id}`]: 'no' },
    },
  })
  const file = await buildExport(db, { version: '0.1.0', userId: OLD, now: () => EXPORTED })
  return { db, file }
}

async function newAccount(reminders: Record<string, unknown> = {}) {
  const db = fresh()
  const store = storeFor(db, NEW, NOW)
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => NOW)
  const [row] = await store.all('user_settings')
  await store.put('user_settings', { id: row.id, sex: 'male', height_cm: 180, activity: 'physical', goal: 'maintain', targets_from: '2026-12-08' })
  await store.patchKeys('user_settings', row.id, 'reminders', reminders)
  return { db, store }
}

const settings = async (db: ReturnType<typeof fresh>) => (await db.user_settings.toArray())[0]
const remindersOf = async (db: ReturnType<typeof fresh>) => (await settings(db)).reminders as Record<string, unknown>

async function restoredIds(db: ReturnType<typeof fresh>) {
  const only = async (table: 'workout_sessions' | 'exercises' | 'foods' | 'programs', name?: string) => (await db[table].toArray()).find((row) => !name || row.name === name)!.id
  const program = await only('programs', 'Imi')
  const day = (await db.program_days.toArray()).find((row) => row.program_id === program)!.id
  return {
    program,
    slot: (await db.program_slots.toArray()).find((row) => row.day_id === day)!.id,
    session: await only('workout_sessions'),
    exercise: await only('exercises', 'Shtytje e imja'),
    food: await only('foods', 'Gjella'),
  }
}

describe('rikthimi te një llogari me të dhëna (V262f)', () => {
  it('seancat dhe javët e lehta, pauzat, objektivat e kaluar dhe gatimet e kopjes vijnë me id-të e reja', async () => {
    const { file } = await oldAccount()
    const { db, store } = await newAccount()
    await restoreExport(db, file, { userId: NEW, now: () => NOW })

    const ids = await restoredIds(db)
    const reminders = await remindersOf(db)
    expect([...parseLightSessions(reminders).keys()]).toEqual([ids.session])
    expect(parseLightWeeks(reminders)).toMatchObject([{ programId: ids.program, week: 2 }])
    expect(reminders[`dish:${ids.food}`]).toMatchObject({ weighed: true })
    // Pauza e hapur e kopjes mbyllet në ditën e kopjes, që llogaria të mos mbetet në pauzë.
    expect(parsePauses(reminders).map((entry) => [entry.from, entry.to])).toEqual([
      ['2026-11-01', '2026-11-05'],
      ['2026-12-01', '2026-12-05'],
    ])
    expect(reminders).not.toHaveProperty('meals')
    expect((await settings(db)).wake_time).toBe('08:20')

    // Objektivat: ditët para 8 dhjetorit janë të kopjes (para 15 tetorit profili i vjetër, pastaj i fundit), pastaj të telefonit.
    const profile = await readTargetsProfile(store)
    expect(profile.past!.map((entry) => [entry.until, entry.profile.goal])).toEqual([
      ['2026-10-15', 'lose'],
      ['2026-12-08', 'gain'],
    ])
    expect(profile.goal).toBe('maintain')
    const day = { weightKg: 85, dayType: 'training' as const, sessionsPerWeek: 4 }
    expect(targetsFor(profile, { ...day, date: '2026-11-20' }).source).toBe('personal')
    expect(targetsFor(profile, { ...day, date: '2026-11-20' }).macros).not.toEqual(targetsFor(profile, { ...day, date: '2026-12-09' }).macros)
  })

  it('të fshehurat, të hequrat dhe ndërrimet bashkohen një nga një; për të njëjtin zë mbetet ai i telefonit', async () => {
    const { file } = await oldAccount()
    const { db } = await newAccount({
      hidden_exercises: { Deadlift: '2026-12-09', Pullups: '2026-12-09' },
      swap_keep: { 'a:b': 'yes' },
      swap_log: { a: [['n', 'b']] },
      'pauses:2026-11-01': pause('2026-11-02'),
    })
    await restoreExport(db, file, { userId: NEW, now: () => NOW })

    const ids = await restoredIds(db)
    const reminders = await remindersOf(db)
    expect(reminders.hidden_exercises).toEqual({ Barbell_Squat: '2026-11-02', Deadlift: '2026-12-09', Pullups: '2026-12-09' })
    expect(reminders.removed_exercises).toEqual({ [ids.exercise]: '2026-11-03' })
    expect(reminders.swap_log).toEqual({ a: [['n', 'b']], [ids.slot]: [[ids.session, ids.exercise]] })
    expect(reminders.swap_keep).toEqual({ 'a:b': 'yes', [`${ids.slot}:${ids.exercise}`]: 'no' })
    expect(reminders['pauses:2026-11-01']).toMatchObject({ to: '2026-11-02' })
  })

  it('e njëjta kopje dy herë nuk ndryshon asgjë herën e dytë', async () => {
    const { file } = await oldAccount()
    const { db } = await newAccount()
    await restoreExport(db, file, { userId: NEW, now: () => NOW })
    const first = await settings(db)
    const result = await restoreExport(db, file, { userId: NEW, now: () => new Date('2026-12-20T10:00:00.000Z') })
    expect(result).toMatchObject({ added: 0, updated: 0 })
    expect(await settings(db)).toEqual(first)
  })

  it('kopja më e re se cilësimet e telefonit: rreshti i saj fiton, zërat e telefonit mbeten', async () => {
    const { file } = await oldAccount()
    const { db } = await newAccount({ hidden_exercises: { Pullups: '2026-12-09' }, 'pauses:2026-12-08': pause('2026-12-09') })
    const rows = file.tables.user_settings as Record<string, unknown>[]
    const newer = { ...file, tables: { ...file.tables, user_settings: [{ ...rows[0], updated_at: '2026-12-11T00:00:00.000Z' }] } } as ExportFile
    await restoreExport(db, newer, { userId: NEW, now: () => NOW })

    const reminders = await remindersOf(db)
    expect((await settings(db)).wake_time).toBe('05:00')
    expect(Object.keys(reminders.hidden_exercises as object).sort()).toEqual(['Barbell_Squat', 'Deadlift', 'Pullups'])
    expect(reminders).toHaveProperty(['pauses:2026-12-08'])
  })

  it('e njëjta llogari me një kopje më të vjetër: të fshehurat e sotme mbeten, pa fotografi të re objektivash', async () => {
    const { db, file } = await oldAccount()
    const [row] = await db.user_settings.toArray()
    const store = storeFor(db, OLD, NOW)
    await store.patchKeys('user_settings', row.id, 'reminders', { hidden_exercises: { Pullups: '2026-12-09' } })
    await restoreExport(db, file, { userId: OLD, now: () => NOW })

    const reminders = await remindersOf(db)
    expect(Object.keys(reminders.hidden_exercises as object)).toEqual(['Pullups'])
    expect(Object.keys(reminders).filter((key) => key.startsWith('targets_before:'))).toEqual(['targets_before:2026-10-15'])
  })
})

describe('rikthimi: ndreqjet e rishikimit (V262f)', () => {
  it('zërat e telefonit mbeten edhe pas sinkronizimit, kur rreshti i kopjes fiton', async () => {
    const remote = createFakeRemote()
    const phone = (start: string) => {
      const db = fresh()
      let clock = Date.parse(start)
      const now = () => new Date((clock += 1000))
      return { db, store: createLocalStore(db, { userId: () => OLD, now }), sync: createSync({ db, remote, userId: () => OLD, now }), now }
    }
    const a = phone('2026-12-01T08:00:00.000Z')
    await a.store.put('user_settings', { wake_time: '07:00', reminders: {} })
    await a.sync.run()
    const b = phone('2026-12-02T08:00:00.000Z')
    await b.sync.run()
    const [row] = await a.store.all('user_settings')
    await a.store.patchKeys('user_settings', row.id, 'reminders', { hidden_exercises: { Deadlift: '2026-12-01' }, 'pauses:2026-12-01': pause('2026-12-02') })
    await b.store.patchKeys('user_settings', row.id, 'reminders', { hidden_exercises: { Squat: '2026-12-02' } })
    await b.store.put('user_settings', { id: row.id, wake_time: '06:00' })
    await b.sync.run()
    const file = await buildExport(b.db, { version: '0.1.0', userId: OLD, now: b.now })
    await restoreExport(a.db, file, { userId: OLD, now: () => new Date('2026-12-03T08:00:00.000Z') })
    for (const device of [a, b, a, b]) await device.sync.run()

    for (const device of [a, b]) {
      const reminders = await remindersOf(device.db)
      expect(Object.keys(reminders.hidden_exercises as object).sort()).toEqual(['Deadlift', 'Squat'])
      expect(reminders).toHaveProperty(['pauses:2026-12-01'])
      expect((await settings(device.db)).wake_time).toMatch(/^06:00/)
    }
  })

  /** Llogaria e re zgjodhi "Plani i Jimit" te hapat e parë: një fotografi bosh në ditën e saj të parë. */
  const blank = { sex: null, heightCm: null, activity: null, goal: null, from: null, choice: null, sessions: 4 }
  const day = { weightKg: 85, dayType: 'training' as const, sessionsPerWeek: 4 }

  it('objektivat e fundit të kopjes zëvendësojnë fotografinë bosh të ditës së parë', async () => {
    const { file } = await oldAccount()
    const { db, store } = await newAccount({ 'targets_before:2026-12-08': blank })
    await restoreExport(db, file, { userId: NEW, now: () => NOW })
    const profile = await readTargetsProfile(store)
    expect(profile.past!.map((entry) => [entry.until, entry.profile.goal])).toEqual([
      ['2026-10-15', 'lose'],
      ['2026-12-08', 'gain'],
    ])
    expect(targetsFor(profile, { ...day, date: '2026-11-20' }).source).toBe('personal')
  })

  it('kufiri është dita e parë e llogarisë: ditët e telefonit para objektivave mbeten të tijat', async () => {
    const { file } = await oldAccount()
    const { db, store } = await newAccount({ 'targets_before:2026-12-03': blank })
    await restoreExport(db, file, { userId: NEW, now: () => NOW })
    const profile = await readTargetsProfile(store)
    expect(targetsFor(profile, { ...day, date: '2026-12-05' }).source).toBe('jim')
    expect(targetsFor(profile, { ...day, date: '2026-11-20' }).source).toBe('personal')
  })

  it('te një llogari tjetër një pauzë pas ditës së kopjes pritet në atë ditë', async () => {
    const { db: old } = await oldAccount()
    const [row] = await old.user_settings.toArray()
    await storeFor(old, OLD, EXPORTED).patchKeys('user_settings', row.id, 'reminders', { 'pauses:2026-12-03': pause('2027-01-05'), 'pauses:2026-12-20': pause('2026-12-25') })
    const file = await buildExport(old, { version: '0.1.0', userId: OLD, now: () => EXPORTED })
    const { db } = await newAccount()
    await restoreExport(db, file, { userId: NEW, now: () => NOW })
    const pauses = parsePauses(await remindersOf(db)).map((entry) => [entry.from, entry.to])
    expect(pauses).toContainEqual(['2026-12-03', '2026-12-05'])
    expect(pauses.map(([from]) => from)).not.toContain('2026-12-20')
  })

  it('te e njëjta llogari nuk kthehen të fshehurat, të hequrat dhe javët e lehta që u hoqën pas kopjes', async () => {
    const { db, file } = await oldAccount()
    const [row] = await db.user_settings.toArray()
    const store = storeFor(db, OLD, NOW)
    const week = Object.keys(row.reminders as object).find((key) => key.startsWith('light_weeks:'))!
    await store.patchKeys('user_settings', row.id, 'reminders', { hidden_exercises: {}, removed_exercises: {}, [week]: undefined })
    await restoreExport(db, file, { userId: OLD, now: () => NOW })
    const reminders = await remindersOf(db)
    expect(reminders.hidden_exercises).toEqual({})
    expect(reminders.removed_exercises).toEqual({})
    expect(reminders).not.toHaveProperty([week])
  })
})
