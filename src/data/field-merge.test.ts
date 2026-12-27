import { mergeServerRow, sameValue } from './field-merge'
import { CLEAN, type LocalRow, PENDING, type Row } from './tables'

// Bashkimi në nivel fushe (V119 (1)): versioni i serverit + fushat e ndryshuara të telefonit.

const server = (values: Record<string, unknown>): Row => ({
  id: 'r1',
  user_id: 'u1',
  created_at: '2026-12-01T07:00:00.000Z',
  updated_at: '2026-12-01T08:10:00.000Z',
  deleted_at: null,
  server_updated_at: '2026-12-01T08:10:00.123+00:00',
  ...values,
})

const local = (values: Record<string, unknown>, changed: string[], base: Record<string, unknown>, updatedAt = '2026-12-01T08:20:00.000Z'): LocalRow => ({
  id: 'r1',
  user_id: 'u1',
  created_at: '2026-12-01T07:00:00.000Z',
  updated_at: updatedAt,
  deleted_at: null,
  _dirty: PENDING,
  _changed: changed,
  _base: base,
  ...values,
})

describe('bashkimi në nivel fushe', () => {
  it('fusha të ndryshme: versioni i serverit + fushat e telefonit, me updated_at pas të dyve, dhe pret dërgimin', () => {
    const merged = mergeServerRow(local({ language: 'sq', background: 'aurora' }, ['background'], { background: 'none' }), server({ language: 'en', background: 'none' }))
    expect(merged).toMatchObject({ language: 'en', background: 'aurora', _dirty: PENDING, _changed: ['background'], _base: { background: 'none' } })
    expect(merged.server_updated_at).toBe('2026-12-01T08:10:00.123+00:00')
    // 1 ms pas më të riut nga të dy, jo ora e sinkronizimit (V249a).
    expect(merged.updated_at).toBe('2026-12-01T08:20:00.001Z')
  })

  it('updated_at pas të dyve edhe kur ora e telefonit është mbrapa', () => {
    const merged = mergeServerRow(local({ waist_cm: 83 }, ['waist_cm'], { waist_cm: 84 }, '2026-12-01T10:00:00.000Z'), server({ waist_cm: 84 }))
    expect(merged.updated_at).toBe('2026-12-01T10:00:00.001Z')
  })

  it('e njëjta fushë e ndryshuar në të dy: fiton më e reja', () => {
    const newerHere = mergeServerRow(local({ weight_kg: 81 }, ['weight_kg'], { weight_kg: 80 }), server({ weight_kg: 82 }))
    expect(newerHere).toMatchObject({ weight_kg: 81, _dirty: PENDING })
    const olderHere = mergeServerRow(local({ weight_kg: 81 }, ['weight_kg'], { weight_kg: 80 }, '2026-12-01T08:05:00.000Z'), server({ weight_kg: 82 }))
    expect(olderHere).toMatchObject({ weight_kg: 82 })
  })

  it('kur asnjë fushë e telefonit nuk mbetet, rreshti është ai i serverit, i sinkronizuar', () => {
    const merged = mergeServerRow(local({ weight_kg: 82, waist_cm: 84 }, ['weight_kg', 'waist_cm'], { weight_kg: 80, waist_cm: 84 }, '2026-12-01T08:00:00.000Z'), server({ weight_kg: 82, waist_cm: 85 }))
    expect(merged).toEqual({ ...server({ weight_kg: 82, waist_cm: 85 }), _dirty: CLEAN })
  })

  it('kthimi te vlera e mëparshme, i bërë pas rreshtit të serverit, mbetet (V249a)', () => {
    const merged = mergeServerRow(local({ waist_cm: 84 }, ['waist_cm'], { waist_cm: 84 }), server({ waist_cm: 85 }))
    expect(merged).toMatchObject({ waist_cm: 84, _dirty: PENDING, _changed: ['waist_cm'] })
  })

  it('jsonb: çelësat e ndryshuar kalojnë mbi objektin e serverit; një çelës i hequr hiqet', () => {
    const phone = local({ reminders: { meals: false, supplements: true } }, ['reminders.meals', 'reminders.old'], { 'reminders.meals': true, 'reminders.old': 1 })
    const merged = mergeServerRow(phone, server({ reminders: { meals: true, supplements: false, old: 1, plan_base: 'jim' } }))
    expect(merged.reminders).toEqual({ meals: false, supplements: false, plan_base: 'jim' })
    expect(merged._changed).toEqual(['reminders.meals', 'reminders.old'])
  })

  it('një rresht i ri që bie mbi rreshtin e serverit (id natyrore): null-i i telefonit nuk fshin vlerën e serverit', () => {
    const merged = mergeServerRow(local({ date: '2026-12-01', weight_kg: 81, waist_cm: null }, ['date', 'weight_kg', 'waist_cm', 'deleted_at'], {}), server({ date: '2026-12-01', weight_kg: 80, waist_cm: 84 }))
    expect(merged).toMatchObject({ weight_kg: 81, waist_cm: 84, _changed: ['weight_kg'] })
  })

  it('fshirja në server dhe ndryshimi në telefon: fiton më i riu (një ndryshim më i ri e kthen rreshtin)', () => {
    const deleted = server({ weight_kg: 80, deleted_at: '2026-12-01T08:10:00.000Z' })
    const edit = local({ weight_kg: 81 }, ['weight_kg'], { weight_kg: 80 })
    expect(mergeServerRow(edit, deleted)).toMatchObject({ weight_kg: 81, deleted_at: null, _dirty: PENDING, _changed: ['weight_kg', 'deleted_at'] })
    const olderEdit = local({ weight_kg: 81 }, ['weight_kg'], { weight_kg: 80 }, '2026-12-01T08:05:00.000Z')
    expect(mergeServerRow(olderEdit, deleted)).toEqual({ ...deleted, _dirty: CLEAN })
  })

  it('një ndryshim më i ri e kthen rreshtin e fshirë të plotë: fushat e pastruara te serveri marrin vlerat e telefonit (V147)', () => {
    // Cikli i fshirë në një telefon: data e pastruar (1970-01-01) dhe mbarimi null. Telefoni tjetër, pa internet, ndryshoi vetëm mbarimin.
    const scrubbed = server({ start_date: '1970-01-01', end_date: null, deleted_at: '2026-12-01T08:10:00.000Z' })
    const edit = local({ start_date: '2026-11-20', end_date: '2026-11-25' }, ['end_date'], { end_date: '2026-11-24' })
    const merged = mergeServerRow(edit, scrubbed, 'cycle_logs')
    expect(merged).toMatchObject({ start_date: '2026-11-20', end_date: '2026-11-25', deleted_at: null, _dirty: PENDING })
    expect(merged._changed).toEqual(['end_date', 'start_date', 'deleted_at'])
    // Fshirja më e re fiton njësoj si më parë.
    const olderEdit = local({ start_date: '2026-11-20', end_date: '2026-11-25' }, ['end_date'], { end_date: '2026-11-24' }, '2026-12-01T08:05:00.000Z')
    expect(mergeServerRow(olderEdit, scrubbed, 'cycle_logs')).toEqual({ ...scrubbed, _dirty: CLEAN })
  })

  it('rreshti i kthyer nuk e mbishkruan fushën që ndryshoi vetëm telefoni tjetër para fshirjes', () => {
    // Telefoni A: pesha 80 → 81, pastaj fshirja. Telefoni B, pa internet me bazën 80, ndryshon belin më vonë.
    const deleted = server({ weight_kg: 81, waist_cm: 84, deleted_at: '2026-12-01T08:10:00.000Z' })
    const edit = local({ weight_kg: 80, waist_cm: 83 }, ['waist_cm'], { waist_cm: 84 })
    const merged = mergeServerRow(edit, deleted, 'body_measurements')
    expect(merged).toMatchObject({ weight_kg: 81, waist_cm: 83, deleted_at: null })
    expect(merged._changed).toEqual(['waist_cm', 'deleted_at'])
  })

  it('seanca e mbyllur në telefonin tjetër mban ditën dhe orën e saj: rinisja e orës këtu nuk e zhvendos (V97a, V193)', () => {
    const base = { date: '2026-11-30', started_at: '2026-11-30T17:00:00.000Z' }
    const restarted = { date: '2026-12-01', started_at: '2026-12-01T08:20:00.000Z' }
    const phone = local({ ...restarted, status: 'in_progress', notes: 'supi' }, ['date', 'started_at', 'notes'], { ...base, notes: null })
    const finished = server({ ...base, status: 'completed', ended_at: '2026-11-30T18:00:00.000Z', notes: null })
    // Një fushë tjetër e telefonit mbetet.
    const merged = mergeServerRow(phone, finished, 'workout_sessions')
    expect(merged).toMatchObject({ ...base, status: 'completed', notes: 'supi', _changed: ['notes'] })
    expect(mergeServerRow({ ...phone, notes: null, _changed: ['date', 'started_at'] }, finished, 'workout_sessions')).toEqual({ ...finished, _dirty: CLEAN })
    // Ende e hapur te serveri: vlen ora e re.
    expect(mergeServerRow(phone, { ...finished, status: 'in_progress' }, 'workout_sessions')).toMatchObject(restarted)
  })

  it('seanca e mbyllur këtu pa rrjet, ndërsa telefoni tjetër ia rinisi orën: data dhe ora mbeten të stërvitjes që u bë', () => {
    const base = { date: '2026-11-30', started_at: '2026-11-30T17:00:00.000Z' }
    const closing = { status: 'completed', ended_at: '2026-11-30T18:00:00.000Z' }
    const phone = local({ ...base, ...closing }, ['status', 'ended_at'], { status: 'in_progress', ended_at: null }, '2026-11-30T18:00:00.000Z')
    const restarted = server({ date: '2026-12-01', started_at: '2026-12-01T08:10:00.000Z', status: 'in_progress', ended_at: null })
    // Me orën e re `ended_at` do të binte para `started_at` dhe serveri do ta refuzonte rreshtin.
    expect(mergeServerRow(phone, restarted, 'workout_sessions')).toMatchObject({ ...base, ...closing, _dirty: PENDING })
    // Pa mbyllje këtu, ora e telefonit tjetër vlen.
    const noted = local({ ...base, status: 'in_progress', notes: 'supi' }, ['notes'], { notes: null })
    expect(mergeServerRow(noted, restarted, 'workout_sessions')).toMatchObject({ date: '2026-12-01', status: 'in_progress', notes: 'supi' })
  })

  it('vlerat e njëjta në formate të ndryshme nuk janë ndryshim', () => {
    expect(sameValue('2026-12-01T08:00:00+00:00', '2026-12-01T08:00:00.000Z')).toBe(true)
    expect(sameValue('07:00:00', '07:00')).toBe(true)
    expect(sameValue(null, undefined)).toBe(true)
    expect(sameValue({ a: [1, { b: null }] }, { a: [1, {}] })).toBe(true)
    expect(sameValue({ a: 1 }, { a: 2 })).toBe(false)
    expect(sameValue([1, 2], [2, 1])).toBe(false)
    expect(sameValue('07:30', '07:00')).toBe(false)
  })

  it('`meal_plan.times` dhe `meal_plan.byDay` bashkohen si një njësi: asnjë orë vakti nuk humbet (V208)', () => {
    // Telefoni tjetër (i pari): dreka e stërvitjes 14:00, ajo e pushimit mbetet 13:00.
    const theirs = { removed: [], times: {}, byDay: { training: { lunch: '14:00' }, rest: { lunch: '13:00' } } }
    // Ky telefon (më i ri): vetëm darka e stërvitjes; `times` nuk u prek.
    const mine = { removed: [], times: { lunch: '13:00' }, byDay: { training: { dinner: '20:30' } } }
    const merged = mergeServerRow(local({ meal_plan: mine }, ['meal_plan.byDay'], { 'meal_plan.byDay': undefined }), server({ meal_plan: theirs }), 'user_settings')
    expect(merged.meal_plan).toEqual(mine)
    expect([...merged._changed!].sort()).toEqual(['meal_plan.byDay', 'meal_plan.times'])
    // Kur telefoni është më i vjetër, të dyja janë të serverit.
    const older = mergeServerRow(local({ meal_plan: mine }, ['meal_plan.byDay'], { 'meal_plan.byDay': undefined }, '2026-12-01T08:00:00.000Z'), server({ meal_plan: theirs }), 'user_settings')
    expect(older.meal_plan).toEqual(theirs)
    // Serveri s'i preku orët: mbeten të telefonit, edhe kur `byDay` hiqet.
    const flat = { removed: [], times: { lunch: '12:00' } }
    const kept = mergeServerRow(local({ meal_plan: flat }, ['meal_plan.times', 'meal_plan.byDay'], { 'meal_plan.times': {}, 'meal_plan.byDay': theirs.byDay }, '2026-12-01T08:00:00.000Z'), server({ meal_plan: theirs }), 'user_settings')
    expect(kept.meal_plan).toEqual(flat)
  })
})

describe('treguesi i programit dhe seanca e rihapur (rishikimi i Valës 24)', () => {
  it('treguesi vjen i tëri nga njëra anë, jo blloku nga njëra dhe dita nga tjetra (V210)', () => {
    const base = { run: 1, block_id: 'faza1', week: 1, day_id: 'd1', completed_at: null }
    // Ky telefon ktheu Java 0 · 4 (08:00); tjetri mbylli Faza 1 · 1 më vonë.
    const phone = local({ ...base, block_id: 'java0', day_id: 'd4' }, ['block_id', 'day_id'], { block_id: 'faza1', day_id: 'd1' }, '2026-12-01T08:00:00.000Z')
    expect(mergeServerRow(phone, server({ ...base, day_id: 'd2' }), 'program_state')).toMatchObject({ block_id: 'faza1', day_id: 'd2', _dirty: CLEAN })
    const newer = local({ ...base, block_id: 'java0', day_id: 'd4' }, ['block_id', 'day_id'], { block_id: 'faza1', day_id: 'd1' })
    expect(mergeServerRow(newer, server({ ...base, day_id: 'd2' }), 'program_state')).toMatchObject({ block_id: 'java0', day_id: 'd4', _dirty: PENDING })
  })

  it('"Ktheje" i një seance me sete mban datën dhe orën e re kur serveri ka ende të kapërcyerën', () => {
    const before = { status: 'skipped', date: '2026-11-28', started_at: '2026-11-28T17:00:00.000Z', ended_at: '2026-11-28T18:00:00.000Z' }
    const after = { status: 'in_progress', date: '2026-12-01', started_at: '2026-12-01T08:20:00.000Z', ended_at: null }
    const phone = local(after, ['status', 'date', 'started_at', 'ended_at'], before)
    expect(mergeServerRow(phone, server(before), 'workout_sessions')).toMatchObject({ ...after, _dirty: PENDING })
    // E mbyllur gjetkë (një telefon tjetër e bëri): vlejnë dita dhe ora e tij.
    const closed = { ...before, status: 'completed' }
    expect(mergeServerRow(phone, server(closed), 'workout_sessions')).toMatchObject({ date: '2026-11-28', started_at: before.started_at })
  })
})
