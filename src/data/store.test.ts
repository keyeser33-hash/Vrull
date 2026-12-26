import { createDatabase } from './db'
import { naturalId } from './natural-id'
import { createLocalStore, DEVICE_TABLE } from './store'
import { CLEAN, PENDING } from './tables'

const USER = '11111111-1111-4111-8111-111111111111'

function setup(options: { userId?: string | null } = {}) {
  const db = createDatabase(`store-${crypto.randomUUID()}`)
  let clock = Date.parse('2026-11-30T08:00:00.000Z')
  const tick = (ms = 1000) => {
    clock += ms
  }
  const store = createLocalStore(db, {
    userId: () => (options.userId === undefined ? USER : options.userId),
    now: () => new Date(clock),
  })
  return { db, store, tick }
}

describe('shkrimet lokale', () => {
  it('një rresht i ri merr id, pronarin, kohët dhe pret dërgimin', async () => {
    const { store } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80 })

    expect(row.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(row).toMatchObject({
      user_id: USER,
      date: '2026-11-30',
      weight_kg: 80,
      created_at: '2026-11-30T08:00:00.000Z',
      updated_at: '2026-11-30T08:00:00.000Z',
      deleted_at: null,
      _dirty: PENDING,
    })
    expect(await store.get('body_measurements', row.id)).toEqual(row)
  })

  it('ndryshimi i pjesshëm ruan fushat e tjera, rrit updated_at dhe mban created_at', async () => {
    const { store, tick } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80, waist_cm: 84 })
    tick()
    const updated = await store.put('body_measurements', { id: row.id, weight_kg: 79.5 })

    expect(updated).toMatchObject({ weight_kg: 79.5, waist_cm: 84, date: '2026-11-30' })
    expect(updated.created_at).toBe('2026-11-30T08:00:00.000Z')
    expect(updated.updated_at).toBe('2026-11-30T08:00:01.000Z')
  })

  it('çdo ndryshim e rrit updated_at, edhe në të njëjtën milisekondë ose kur ora kthehet mbrapa', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80 })
    const same = await store.put('body_measurements', { id: row.id, weight_kg: 79.5 })
    expect(same.updated_at).toBe('2026-11-30T08:00:00.001Z')
    tick(-60_000)
    const back = await store.put('body_measurements', { id: row.id, weight_kg: 79 })
    expect(back.updated_at).toBe('2026-11-30T08:00:00.002Z')
    await store.remove('body_measurements', row.id)
    expect((await db.body_measurements.get(row.id))?.updated_at).toBe('2026-11-30T08:00:00.003Z')
  })

  it('një rresht i sinkronizuar që ndryshohet pret përsëri dërgimin', async () => {
    const { db, store } = setup()
    const row = await store.put('foods', { source: 'custom', name: 'Vezë', kcal: 143, protein_g: 12.6, carbs_g: 0.7, fat_g: 9.5 })
    await db.foods.update(row.id, { _dirty: CLEAN })
    const updated = await store.put('foods', { id: row.id, name: 'Vezë e zier' })
    expect(updated._dirty).toBe(PENDING)
  })

  it('fshirja është e butë: rreshti mbetet për sinkronizim, por nuk shfaqet', async () => {
    const { db, store, tick } = setup()
    const keep = await store.put('diary_entries', { date: '2026-11-30', meal: 'lunch', kcal: 500 })
    const gone = await store.put('diary_entries', { date: '2026-11-30', meal: 'dinner', kcal: 700 })
    tick()
    await store.remove('diary_entries', gone.id)

    expect(await store.get('diary_entries', gone.id)).toBeUndefined()
    expect((await store.all('diary_entries')).map((row) => row.id)).toEqual([keep.id])
    expect((await store.where('diary_entries', 'date', '2026-11-30')).map((row) => row.id)).toEqual([keep.id])

    const stored = await db.diary_entries.get(gone.id)
    expect(stored).toMatchObject({ deleted_at: '2026-11-30T08:00:01.000Z', updated_at: '2026-11-30T08:00:01.000Z', _dirty: PENDING })
  })

  it('revive: një rresht me id nga çelësi natyror kthehet pas fshirjes; pa revive mbetet i fshirë', async () => {
    const { store, tick } = setup()
    const id = '22222222-2222-4222-8222-222222222222'
    await store.put('week_weights', { id, status: 'accepted' })
    tick()
    await store.remove('week_weights', id)
    tick()
    await store.put('week_weights', { id, status: 'changed' })
    expect(await store.get('week_weights', id)).toBeUndefined()
    tick()
    await store.put('week_weights', { id, status: 'postponed' }, { revive: true })
    expect(await store.get('week_weights', id)).toMatchObject({ status: 'postponed', deleted_at: null, _dirty: PENDING })
  })

  it('kërkon përdoruesin: pa hyrje nuk shkruan asgjë', async () => {
    const { store } = setup({ userId: null })
    await expect(store.put('foods', { name: 'Vezë' })).rejects.toThrow('Pa përdorues')
  })

  it('nuk lejon të ndryshohen id, pronari, created_at ose kursori i serverit', async () => {
    const { store } = setup()
    const row = await store.put('programs', { name: 'Shortcut to Size' })
    const updated = await store.put('programs', {
      id: row.id,
      user_id: 'someone-else',
      created_at: '2000-01-01T00:00:00.000Z',
      server_updated_at: '2000-01-01T00:00:00.000Z',
      name: 'STS',
    })
    expect(updated).toMatchObject({ user_id: USER, created_at: row.created_at, name: 'STS' })
    expect(updated.server_updated_at).toBeUndefined()
  })

  it('njofton dëgjuesit pas çdo shkrimi', async () => {
    const { store } = setup()
    const changes: string[] = []
    const stop = store.subscribe((table) => changes.push(table))
    const row = await store.put('supplements', { name: 'Creatine' })
    await store.remove('supplements', row.id)
    stop()
    await store.put('supplements', { name: 'ZMA' })
    expect(changes).toEqual(['supplements', 'supplements'])
  })
})

describe('shumë rreshta njëherësh', () => {
  it('të gjithë ruhen si të rinj, presin dërgimin, dhe njoftohet një herë', async () => {
    const { store, db } = setup()
    const notified: string[] = []
    store.subscribe((table) => notified.push(table))
    const rows = await store.insertMany('program_days', [
      { id: '00000000-0000-4000-8000-000000000001', program_id: 'p', position: 0, name: 'A' },
      { program_id: 'p', position: 1, name: 'B' },
    ])
    expect(rows.map((row) => row.name)).toEqual(['A', 'B'])
    expect(rows[0].id).toBe('00000000-0000-4000-8000-000000000001')
    expect(rows[1].id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await db.program_days.where('_dirty').equals(PENDING).count()).toBe(2)
    expect(rows[1]).toMatchObject({ user_id: USER, deleted_at: null, created_at: '2026-11-30T08:00:00.000Z' })
    expect(notified).toEqual(['program_days'])
  })

  it('updateMany: ndryshon vetëm fushat e dhëna të rreshtave që ekzistojnë, me një njoftim; i fshiri dhe ai që mungon kapërcehen', async () => {
    const { store, db } = setup()
    const [a, b, gone] = await store.insertMany('program_days', [
      { program_id: 'p', position: 0, name: 'A' },
      { program_id: 'p', position: 1, name: 'B' },
      { program_id: 'p', position: 2, name: 'C' },
    ])
    await store.remove('program_days', gone.id)
    const notified: string[] = []
    store.subscribe((table) => notified.push(table))
    await store.updateMany('program_days', [
      { id: a.id, position: 1 },
      { id: b.id, position: 0 },
      { id: gone.id, position: 5 },
      { id: '00000000-0000-4000-8000-0000000000ff', position: 6 },
    ])
    expect(await store.get('program_days', a.id)).toMatchObject({ position: 1, name: 'A', _dirty: PENDING })
    expect(await store.get('program_days', b.id)).toMatchObject({ position: 0, name: 'B' })
    expect(await db.program_days.get(gone.id)).toMatchObject({ position: 2 })
    expect(await db.program_days.count()).toBe(3)
    expect(notified).toEqual(['program_days'])
    await store.updateMany('program_days', [])
    expect(notified).toHaveLength(1)
  })
})

describe('vlerat vetëm të telefonit', () => {
  it('ruhen te _meta pa sinkronizim dhe pa përdorues, dhe njoftojnë dëgjuesit', async () => {
    const { store, db } = setup({ userId: null })
    const notified: string[] = []
    store.subscribe((table) => notified.push(table))
    expect(await store.readDevice('lighter-first-session')).toBeUndefined()
    await store.writeDevice('lighter-first-session', { date: '2026-12-07', on: false })
    expect(await store.readDevice('lighter-first-session')).toEqual({ date: '2026-12-07', on: false })
    expect(notified).toEqual([DEVICE_TABLE])
    // Larg kursorëve të sinkronizimit, që jetojnë te e njëjta tabelë.
    expect((await db._meta.toArray()).map((entry) => entry.key)).toEqual(['device:lighter-first-session'])
  })
})

// V119 (1): çdo shkrim lokal shënon te `_changed` fushat që ndryshoi, dhe te `_base` vlerën që kishin para ndryshimit të parë
// (vlera e fundit e njohur e serverit), që sinkronizimi të bashkojë fushë për fushë me versionin e një telefoni tjetër.
describe('fushat e ndryshuara (_changed)', () => {
  it('një rresht i ri shënon të gjitha fushat e veta, pa kolonat që vendos store-i', async () => {
    const { store } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80 })
    expect([...(row._changed ?? [])].sort()).toEqual(['date', 'deleted_at', 'weight_kg'])
    expect(row._base).toEqual({})
  })

  it('një rresht i sinkronizuar shënon vetëm fushat që ndryshuan, me vlerën e mëparshme; një vlerë e njëjtë nuk shënohet', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80, waist_cm: 84 })
    await db.body_measurements.put({ ...row, _dirty: CLEAN, _changed: undefined, _base: undefined })
    tick()
    const first = await store.put('body_measurements', { id: row.id, weight_kg: 79.5, waist_cm: 84 })
    expect(first._changed).toEqual(['weight_kg'])
    expect(first._base).toEqual({ weight_kg: 80 })
    tick()
    const second = await store.put('body_measurements', { id: row.id, weight_kg: 79, neck_cm: 40 })
    // Grumbullohen sa kohë rreshti pret dërgimin; vlera bazë mbetet ajo para ndryshimit të parë.
    expect([...(second._changed ?? [])].sort()).toEqual(['neck_cm', 'weight_kg'])
    expect(second._base).toEqual({ weight_kg: 80, neck_cm: undefined })
  })

  it('reminders dhe meal_plan te user_settings: shënohen çelësat e nivelit të parë që ndryshuan ose u hoqën', async () => {
    const { db, store } = setup()
    const row = await store.put('user_settings', {
      reminders: { meals: true, plan_base: 'jim', old: 1 },
      meal_plan: { logging: 'plan', skipped: [] },
      training_times: { '1': '18:00' },
    })
    await db.user_settings.put({ ...row, _dirty: CLEAN, _changed: undefined, _base: undefined })
    const next = await store.put('user_settings', {
      id: row.id,
      reminders: { meals: true, plan_base: 'mine' },
      meal_plan: { logging: 'plan', skipped: ['lunch'] },
      training_times: { '1': '19:00' },
    })
    expect([...(next._changed ?? [])].sort()).toEqual(['meal_plan.skipped', 'reminders.old', 'reminders.plan_base', 'training_times'])
    expect(next._base).toEqual({ 'reminders.plan_base': 'jim', 'reminders.old': 1, 'meal_plan.skipped': [], training_times: { '1': '18:00' } })
  })

  it('patchKeys: ndryshon vetëm çelësat e dhënë, heq ata `undefined` dhe shënon vetëm ata për dërgim', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('user_settings', { reminders: { meals: true, plan_base: 'jim', 'goal:a': { kg: 100 } } })
    await db.user_settings.put({ ...row, _dirty: CLEAN, _changed: undefined, _base: undefined })
    tick()
    await store.patchKeys('user_settings', row.id, 'reminders', { 'goal:a': undefined, 'goal:b': { kg: 60 } })
    const next = await db.user_settings.get(row.id)
    expect(next?.reminders).toEqual({ meals: true, plan_base: 'jim', 'goal:b': { kg: 60 } })
    expect([...(next?._changed ?? [])].sort()).toEqual(['reminders.goal:a', 'reminders.goal:b'])
    expect(next?._base).toEqual({ 'reminders.goal:a': { kg: 100 } })
    expect(Date.parse(String(next?.updated_at))).toBeGreaterThan(Date.parse(String(row.updated_at)))
  })

  it('patchKeys: dy shkrime njëkohësisht mbeten të dyja, edhe kur vlera del nga ajo e çastit', async () => {
    const { store } = setup()
    const row = await store.put('user_settings', { reminders: { meals: true } })
    await Promise.all([
      store.patchKeys('user_settings', row.id, 'reminders', { plan_base: 'vrull' }),
      store.patchKeys('user_settings', row.id, 'reminders', { 'goal:a': { kg: 100 } }),
      store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ muted: { ...(current.muted as object), meal: '2026-12-01' } })),
      store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ muted: { ...(current.muted as object), water: '2026-12-02' } })),
    ])
    expect((await store.get('user_settings', row.id))?.reminders).toEqual({ meals: true, plan_base: 'vrull', 'goal:a': { kg: 100 }, muted: { meal: '2026-12-01', water: '2026-12-02' } })
  })

  it('patchKeys: pa ndryshim, ose pa rreshtin, nuk shkruan dhe nuk njofton', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('user_settings', { reminders: { meals: true } })
    const heard: string[] = []
    store.subscribe((table) => heard.push(table))
    tick()
    await store.patchKeys('user_settings', row.id, 'reminders', { meals: true, gone: undefined })
    await store.patchKeys('user_settings', '99999999-9999-4999-8999-999999999999', 'reminders', { meals: false })
    expect(heard).toEqual([])
    expect((await db.user_settings.get(row.id))?.updated_at).toBe(row.updated_at)
    expect(await db.user_settings.count()).toBe(1)
  })

  it('fshirja shënon deleted_at', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('diary_entries', { date: '2026-11-30', meal: 'lunch', kcal: 500 })
    await db.diary_entries.put({ ...row, _dirty: CLEAN, _changed: undefined, _base: undefined })
    tick()
    await store.remove('diary_entries', row.id)
    expect(await db.diary_entries.get(row.id)).toMatchObject({ _changed: ['deleted_at'], _base: { deleted_at: null } })
  })

  it('fshirja me `scrub`: vlerat e pastruara hyjnë në të njëjtin shkrim me deleted_at (serveri s\'mban vlerën e vërtetë); kolonat e store-it nuk preken', async () => {
    const { db, store, tick } = setup()
    const row = await store.put('cycle_logs', { start_date: '2026-11-24', end_date: '2026-11-28' })
    await db.cycle_logs.put({ ...row, _dirty: CLEAN, _changed: undefined, _base: undefined })
    tick()
    await store.remove('cycle_logs', row.id, { scrub: { start_date: '1970-01-01', end_date: null, user_id: 'tjetër', deleted_at: null } })
    const stored = await db.cycle_logs.get(row.id)
    expect(stored).toMatchObject({ start_date: '1970-01-01', end_date: null, user_id: USER, deleted_at: '2026-11-30T08:00:01.000Z', _dirty: PENDING })
    expect([...(stored?._changed ?? [])].sort()).toEqual(['deleted_at', 'end_date', 'start_date'])
    expect(await store.get('cycle_logs', row.id)).toBeUndefined()
  })

  it('një rresht i vjetër që pret dërgimin pa _changed mbetet pa të (dërgohet i tëri, si më parë)', async () => {
    const { db, store } = setup()
    const row = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80 })
    await db.body_measurements.put({ ...row, _changed: undefined, _base: undefined })
    const next = await store.put('body_measurements', { id: row.id, weight_kg: 79 })
    expect(next._changed).toBeUndefined()
    expect(next._dirty).toBe(PENDING)
  })

  it('thirrësi nuk i vendos dot _changed dhe _base', async () => {
    const { store } = setup()
    const row = await store.put('programs', { name: 'STS', _changed: ['x'], _base: { x: 1 } })
    expect([...(row._changed ?? [])].sort()).toEqual(['deleted_at', 'name'])
    expect(row._base).toEqual({})
  })

  it('shumë rreshta njëherësh shënojnë fushat e secilit', async () => {
    const { store } = setup()
    const [row] = await store.insertMany('program_days', [{ program_id: 'p', position: 0, name: 'A' }])
    expect([...(row._changed ?? [])].sort()).toEqual(['deleted_at', 'name', 'position', 'program_id'])
  })
})

// V119 (2): rreshtat e rinj me çelës unik te serveri marrin id nga çelësi, që dy telefona të shkruajnë të njëjtin rresht.
describe('id natyrore', () => {
  const SLOT = '33333333-3333-4333-8333-333333333333'
  const BLOCK = '44444444-4444-4444-8444-444444444444'
  const PROGRAM = '55555555-5555-4555-8555-555555555555'
  const SUPPLEMENT = '66666666-6666-4666-8666-666666666666'

  it('matjet, suplementet e ditës, ushtrimet e bibliotekës, gjendja e programit dhe recetat e slotit', async () => {
    const { store } = setup()
    expect((await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80 })).id).toBe(await naturalId(['body_measurements', USER, '2026-11-30']))
    expect((await store.put('supplement_logs', { supplement_id: SUPPLEMENT, date: '2026-11-30', timing: 'breakfast', taken_at: '2026-11-30T08:00:00.000Z' })).id).toBe(
      await naturalId(['supplement_logs', SUPPLEMENT, '2026-11-30', 'breakfast']),
    )
    expect((await store.put('exercises', { library_id: 'Barbell_Bench_Press', name: 'Bench Press', equipment: 'barbell' })).id).toBe(await naturalId(['exercises', USER, 'Barbell_Bench_Press']))
    expect((await store.put('program_state', { program_id: PROGRAM, run: 1, week: 1 })).id).toBe(await naturalId(['program_state', PROGRAM]))
    expect((await store.put('slot_prescriptions', { program_id: PROGRAM, slot_id: SLOT, block_id: BLOCK, week: 2, sets: 3 })).id).toBe(await naturalId(['slot_prescriptions', SLOT, BLOCK, 2]))
    expect((await store.put('slot_prescriptions', { program_id: PROGRAM, slot_id: SLOT, block_id: null, week: null, sets: 4 })).id).toBe(await naturalId(['slot_prescriptions', SLOT, '', '']))
  })

  it('dy telefona marrin të njëjtën id; një ushtrim pa library_id merr id të rastit', async () => {
    const phone = setup()
    const other = setup()
    const values = { date: '2026-11-30', weight_kg: 80 }
    expect((await phone.store.put('body_measurements', values)).id).toBe((await other.store.put('body_measurements', { ...values, weight_kg: 81 })).id)
    const own = await phone.store.put('exercises', { library_id: null, name: 'My curl', equipment: 'dumbbell' })
    expect(own.id).not.toBe(await naturalId(['exercises', USER, '']))
  })

  it('i njëjti çelës pa id ndryshon rreshtin që ekziston, nuk krijon një të dytë', async () => {
    const { db, store, tick } = setup()
    const first = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 80, waist_cm: 84 })
    tick()
    const second = await store.put('body_measurements', { date: '2026-11-30', weight_kg: 79 })
    expect(second.id).toBe(first.id)
    expect(second).toMatchObject({ weight_kg: 79, waist_cm: 84 })
    expect(await db.body_measurements.count()).toBe(1)
  })

  it('një rresht i fshirë me të njëjtin çelës ringjallet si rresht i ri: fushat e vjetra nuk kthehen', async () => {
    const { db, store, tick } = setup()
    const values = { supplement_id: SUPPLEMENT, date: '2026-11-30', timing: 'breakfast', taken_at: '2026-11-30T08:00:00.000Z' }
    const taken = await store.put('supplement_logs', { ...values, amount: 2 })
    await db.supplement_logs.put({ ...taken, _dirty: CLEAN, _changed: undefined, _base: undefined })
    tick()
    await store.remove('supplement_logs', taken.id)
    tick()
    const again = await store.put('supplement_logs', { ...values, taken_at: '2026-11-30T08:00:02.000Z' })
    expect(again.id).toBe(taken.id)
    expect(again).toMatchObject({ deleted_at: null, amount: null, taken_at: '2026-11-30T08:00:02.000Z', _dirty: PENDING })
    expect(await store.where('supplement_logs', 'date', '2026-11-30')).toHaveLength(1)
    expect(again._changed).toEqual(expect.arrayContaining(['amount', 'deleted_at', 'taken_at']))
  })

  it('shumë rreshta njëherësh: një çelës që ekziston (edhe i fshirë) nuk e prish shtimin', async () => {
    const { store, tick } = setup()
    const rule = { program_id: PROGRAM, slot_id: SLOT, block_id: BLOCK, week: 1 }
    const old = await store.put('slot_prescriptions', { ...rule, sets: 3, rest_seconds: 60 })
    tick()
    await store.remove('slot_prescriptions', old.id)
    tick()
    const rows = await store.insertMany('slot_prescriptions', [
      { ...rule, sets: 5 },
      { ...rule, week: 2, sets: 2 },
    ])
    expect(rows.map((row) => row.id)).toEqual([old.id, await naturalId(['slot_prescriptions', SLOT, BLOCK, 2])])
    expect(await store.get('slot_prescriptions', old.id)).toMatchObject({ sets: 5, rest_seconds: null, deleted_at: null })
    expect(await store.where('slot_prescriptions', 'slot_id', SLOT)).toHaveLength(2)
  })

  it('shumë rreshta njëherësh me të njëjtin çelës bëhen një: vlera e parë jo-null e çdo fushe (si motori)', async () => {
    const { store } = setup()
    // Shortcut to Size e ndan rregullin e një jave në dy: teknika në njërin, ushtrimi në tjetrin.
    const rule = { program_id: PROGRAM, slot_id: SLOT, block_id: null, week: 2 }
    const rows = await store.insertMany('slot_prescriptions', [
      { ...rule, exercise_id: null, sets: 3, technique: { type: 'rest_pause' } },
      { ...rule, exercise_id: 'e1', sets: 4, technique: null },
    ])
    expect(rows[0].id).toBe(rows[1].id)
    expect(await store.where('slot_prescriptions', 'slot_id', SLOT)).toEqual([
      expect.objectContaining({ exercise_id: 'e1', sets: 3, technique: { type: 'rest_pause' } }),
    ])
  })

  it('id-ja e dhënë nga thirrësi mbetet (rreshtat ekzistues mbajnë id-në e tyre)', async () => {
    const { store } = setup()
    const id = '77777777-7777-4777-8777-777777777777'
    expect((await store.put('body_measurements', { id, date: '2026-11-30', weight_kg: 80 })).id).toBe(id)
  })
})
