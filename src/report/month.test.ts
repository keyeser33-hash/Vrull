import { addCardio } from '@/data/cardio'
import { createDatabase } from '@/data/db'
import { dayTargets } from '@/data/nutrition'
import { completeOnboarding } from '@/data/profile'
import { saveMeasurement } from '@/data/progress'
import { createLocalStore, type LocalStore } from '@/data/store'
import { waterDay } from '@/data/water'
import { rangeProgram } from '@/test/range-program'
import { defaultReportMonth, isReportMonth, monthReport, monthWorkouts, shiftMonth } from './month'

// Raporti mujor (V120, SPEC §0.3m): nëntori 2026, ora e enjtja 3 dhjetor 10:00 (dita e ushqimit 3 dhjetor; zgjimi
// 08:20, dita e ushqimit ndërrohet 05:20, V46). Seancat dhe setet shkruhen drejt, që numrat të jenë të dukshëm:
// 2, 5, 9 dhe 30 nëntor të mbyllura; 12 nëntor e hapur; 29 tetor dhe 1 dhjetor jashtë muajit.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '10:00') => new Date(`${date}T${time}:00`)
const NOW = at('2026-12-03')
const PROFILE = { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }

async function setup() {
  let clock = at('2026-10-26', '08:00')
  const store = createLocalStore(createDatabase(`month-report-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, PROFILE, () => clock)
  return { store, setClock: (date: Date) => (clock = date) }
}

type Context = Awaited<ReturnType<typeof setup>>

async function exerciseId(store: LocalStore, name: string) {
  const row = (await store.all('exercises')).find((candidate) => candidate.name === name)
  if (!row) throw new Error(`Ushtrimi mungon: ${name}`)
  return row.id
}

const programs = new WeakMap<LocalStore, ReturnType<typeof rangeProgram>>()
/** Ushtrimet e matura te një program, që herët e tyre të kenë interval. */
function planned(store: LocalStore) {
  let found = programs.get(store)
  if (!found) {
    found = Promise.all(['Bench Press', 'Squat', 'Romanian Deadlift'].map((name) => exerciseId(store, name))).then((ids) => rangeProgram(store, ids))
    programs.set(store, found)
  }
  return found
}

/** Seanca 21:00–22:06 me setet [ushtrimi, kg, përsëritjet] (RIR 0); `warmup` shton një ngrohje para tyre. */
async function session(store: LocalStore, date: string, sets: [string, number, number][], options: { status?: string; warmup?: [string, number, number] } = {}) {
  const status = options.status ?? 'completed'
  const row = await store.put('workout_sessions', {
    ...(await planned(store)),
    date,
    status,
    run: 1,
    week: 1,
    started_at: at(date, '21:00').toISOString(),
    ended_at: status === 'completed' ? at(date, '22:06').toISOString() : null,
  })
  const all = options.warmup ? [{ set: options.warmup, warmup: true }, ...sets.map((set) => ({ set, warmup: false }))] : sets.map((set) => ({ set, warmup: false }))
  for (const [index, { set, warmup }] of all.entries()) {
    const [name, kg, reps] = set
    await store.put('set_logs', {
      session_id: row.id,
      exercise_id: await exerciseId(store, name),
      set_number: index + 1,
      weight_kg: kg,
      reps,
      rir: 0,
      is_warmup: warmup,
      logged_at: new Date(at(date, '21:05').getTime() + index * 60_000).toISOString(),
    })
  }
}

const eat = (store: LocalStore, date: string, kcal: number, proteinG: number) =>
  store.put('diary_entries', { date, meal: 'lunch', food_id: null, grams: 100, kcal, protein_g: proteinG, carbs_g: 0, fat_g: 0, logged_at: at(date, '13:00').toISOString() })
const drink = (store: LocalStore, date: string, ml: number) => store.put('water_logs', { date, ml, logged_at: at(date, '12:00').toISOString() })

async function habit(context: Context, created: string, values: { name: string; days: number[]; archived_at?: string }) {
  context.setClock(at(created, '07:00'))
  return (await context.store.put('habits', { position: 0, ...values })).id
}

const BENCH = 'Bench Press'
const SQUAT = 'Squat'
const RDL = 'Romanian Deadlift'

/** Nëntori i plotë: stërvitja, trupi, ushqimi, uji, kardio, zakonet dhe gatishmëria. */
async function november() {
  const context = await setup()
  const { store } = context
  // Tetori: Bench Press 60 × 10 (e1RM 80), që rekordi i parë i nëntorit të ketë me çfarë të krahasohet.
  await session(store, '2026-10-29', [[BENCH, 60, 10]])
  await session(store, '2026-11-02', [[BENCH, 60, 12], [BENCH, 60, 11], [BENCH, 60, 10], [SQUAT, 80, 10], [SQUAT, 80, 10]], { warmup: [BENCH, 40, 10] })
  await session(store, '2026-11-05', [[BENCH, 62.5, 10], [BENCH, 62.5, 8], [RDL, 70, 12]])
  await session(store, '2026-11-09', [[SQUAT, 85, 10], [SQUAT, 85, 9]])
  await session(store, '2026-11-12', [[BENCH, 50, 10]], { status: 'in_progress' })
  await session(store, '2026-11-30', [[BENCH, 65, 10], [BENCH, 65, 10], [SQUAT, 90, 8], [RDL, 75, 12], ['Leg Press', 120, 15]])
  await session(store, '2026-12-01', [[BENCH, 70, 10]])

  // Pesha: java e 2 nëntorit 88,4 dhe 88,0; java e 23 nëntorit 87,6 dhe 87,2; e hëna 30 nëntor 87,0; 1 dhjetor jashtë.
  for (const [date, kg] of [['2026-11-02', 88.4], ['2026-11-04', 88], ['2026-11-23', 87.6], ['2026-11-27', 87.2], ['2026-11-30', 87], ['2026-12-01', 86.8]] as const) {
    await saveMeasurement(store, date, { weight_kg: kg })
  }
  // Perimetrat: beli dhe yndyra kundrejt matjes së tetorit; krahu brenda muajit; gjoksi pa ndryshim; vithet një herë.
  await saveMeasurement(store, '2026-10-20', { waist_cm: 86, body_fat_pct: 18 })
  await saveMeasurement(store, '2026-11-02', { chest_cm: 104, arm_left_cm: 38 })
  await saveMeasurement(store, '2026-11-27', { waist_cm: 84.5, body_fat_pct: 17.5, chest_cm: 104, arm_left_cm: 38.5, hips_cm: 100 })

  // Ushqimi: tri ditë të shënuara (≥ 50% e objektivit) dhe një ditë me 300 kcal që nuk numërohet.
  await eat(store, '2026-11-03', 2400, 160)
  await eat(store, '2026-11-04', 2600, 170)
  await eat(store, '2026-11-10', 2500, 150)
  await eat(store, '2026-11-11', 300, 20)
  await drink(store, '2026-11-03', (await waterDay(store, '2026-11-03')).targetMl!)
  await drink(store, '2026-11-04', (await waterDay(store, '2026-11-04')).targetMl!)
  await drink(store, '2026-11-10', 1000)

  // Kardio: 30 min vrapim dhe 45 min ecje në nëntor; tetori dhe dhjetori jashtë.
  await addCardio(store, '2026-10-31', { kind: 'walk', minutes: 60, distanceKm: null, intensity: 'moderate' })
  await addCardio(store, '2026-11-07', { kind: 'run', minutes: 30, distanceKm: 5, intensity: 'vigorous' })
  await addCardio(store, '2026-11-14', { kind: 'walk', minutes: 45, distanceKm: null, intensity: 'moderate' })
  await addCardio(store, '2026-12-02', { kind: 'walk', minutes: 20, distanceKm: null, intensity: 'moderate' })

  // Zakonet: çdo ditë që nga 1 nëntori (30 të planifikuara), e hënë-e mërkurë-e premte që nga 16 nëntori (7),
  // dhe një zakon i arkivuar më 11 nëntor (10). U kryen 20 + 2 + 3; një shenjë e hequr dhe një ditë jashtë planit nuk numërohen.
  const steps = await habit(context, '2026-11-01', { name: '10 000 hapa', days: [1, 2, 3, 4, 5, 6, 7] })
  const stretch = await habit(context, '2026-11-16', { name: 'Shtrirje 10 min', days: [1, 3, 5] })
  const sugar = await habit(context, '2026-11-01', { name: 'Pa sheqer', days: [1, 2, 3, 4, 5, 6, 7], archived_at: at('2026-11-11', '12:00').toISOString() })
  for (let day = 1; day <= 20; day++) await store.put('habit_logs', { habit_id: steps, date: `2026-11-${String(day).padStart(2, '0')}`, done: true })
  await store.put('habit_logs', { habit_id: steps, date: '2026-11-21', done: false })
  await store.put('habit_logs', { habit_id: steps, date: '2026-12-01', done: true })
  for (const date of ['2026-11-16', '2026-11-18', '2026-11-17']) await store.put('habit_logs', { habit_id: stretch, date, done: true })
  for (const date of ['2026-11-02', '2026-11-03', '2026-11-04']) await store.put('habit_logs', { habit_id: sugar, date, done: true })

  // Gatishmëria: 70 dhe 81 në nëntor; një ditë pa vlerë dhe tetori nuk hyjnë.
  for (const [date, readiness] of [['2026-11-05', 70], ['2026-11-06', 81], ['2026-11-20', null], ['2026-10-30', 50]] as const) {
    await store.put('daily_states', { date, mood: 3, energy: 3, sleep_minutes: 420, sleep_quality: 3, soreness: 0, sore_groups: [], readiness })
  }
  context.setClock(NOW)
  return context
}

describe('muaji i raportit', () => {
  it('parazgjedhja: muaji i kaluar nga data 1 deri 7, pastaj i tanishmi', () => {
    expect(defaultReportMonth('2026-12-01')).toBe('2026-11')
    expect(defaultReportMonth('2026-12-07')).toBe('2026-11')
    expect(defaultReportMonth('2026-12-08')).toBe('2026-12')
    expect(defaultReportMonth('2026-12-31')).toBe('2026-12')
    expect(defaultReportMonth('2027-01-03')).toBe('2026-12')
  })

  it('kalimi mes muajve dhe forma YYYY-MM', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-11', 0)).toBe('2026-11')
    expect(['2026-11', '2026-1', '2026-13', '2026-00', 'nentor', '2026-11-01'].map(isReportMonth)).toEqual([true, false, false, false, false, false])
  })
})

describe('raporti i muajit (V120)', () => {
  it('stërvitja: seancat e mbyllura, setet e punës, koha, vëllimi, rekordet dhe e1RM i tre ushtrimeve kryesore', async () => {
    const { store } = await november()
    const report = await monthReport(store, '2026-11', { now: NOW })
    expect(report).toMatchObject({ month: '2026-11', first: '2026-11-01', last: '2026-11-30', until: '2026-11-30', days: 30, current: false })
    // 4 seanca × 66 min; 15 sete pune (pa ngrohjen, pa seancën e hapur); vëllimi 4 405 + 3 935 + 1 740 + 1 800 kg.
    // Rekordet: Bench Press 2 nëntor dhe 30 nëntor, Squat 9 dhe 30 nëntor, Romanian Deadlift 30 nëntor.
    expect(report!.training).toMatchObject({ sessions: 4, workSets: 15, minutes: 264, volumeKg: 11880, records: 5 })
    // Ushtrimet kryesore me radhën e lëvizjeve (V218c), jo sipas seteve; Leg Press 1 set mbetet jashtë. 30 nëntori është
    // e para pas tri javësh pushim (V187b): pa çift të krahasueshëm del vetëm 1RM-ja e seancës së fundit që numërohet.
    expect(report!.training!.lifts).toEqual([
      { exerciseId: await exerciseId(store, SQUAT), name: SQUAT, sets: 5, startKg: null, endKg: 113.33 },
      { exerciseId: await exerciseId(store, RDL), name: RDL, sets: 2, startKg: null, endKg: 98 },
      { exerciseId: await exerciseId(store, BENCH), name: BENCH, sets: 7, startKg: null, endKg: 83.33 },
    ])
    expect(await monthWorkouts(store, '2026-11')).toBe(4)
  })

  it('1RM-ja nga → te: i njëjti krahasim si te Progresi, me fund muajin (V218b)', async () => {
    const { store, setClock } = await setup()
    for (const [date, kg] of [['2026-11-02', 60], ['2026-11-09', 61], ['2026-11-16', 62], ['2026-11-23', 63], ['2026-11-30', 65]] as const) await session(store, date, [[BENCH, kg, 10]])
    setClock(NOW)
    const [bench] = (await monthReport(store, '2026-11', { now: NOW }))!.training!.lifts
    expect(bench).toMatchObject({ startKg: 80, endKg: 86.7 })
    // Muaji tjetër: hera e re është e tija, ajo e vjetër mund të jetë e muajit para.
    await session(store, '2026-12-01', [[BENCH, 66, 10]])
    const december = (await monthReport(store, '2026-12', { now: NOW }))!.training!.lifts[0]
    expect(december).toMatchObject({ startKg: 80, endKg: 88 })
  })

  it('pulpat me më shumë sete nuk dalin para ushtrimeve kryesore; pa tri kryesore plotësohet sipas seteve (V218c)', async () => {
    const { store, setClock } = await setup()
    const calf = 'Seated Calf Raise'
    const curl = 'Barbell Curl'
    await session(store, '2026-11-02', [[calf, 40, 12], [calf, 40, 12], [calf, 40, 12], [curl, 30, 10], [curl, 30, 10], ['Leg Extension', 40, 10], [SQUAT, 80, 10]])
    setClock(NOW)
    const report = await monthReport(store, '2026-11', { now: NOW })
    expect(report!.training!.lifts.map((lift) => lift.name)).toEqual([SQUAT, calf, curl])
  })

  it('trupi: pesha mesatare e javës së parë dhe të fundit, matjet që ndryshuan', async () => {
    const { store } = await november()
    const report = await monthReport(store, '2026-11', { now: NOW })
    expect(report!.body).toEqual({
      weight: { first: { monday: '2026-11-02', averageKg: 88.2 }, last: { monday: '2026-11-30', averageKg: 87 } },
      // Yndyra dhe beli kundrejt tetorit, krahu brenda muajit; gjoksi (pa ndryshim) dhe vithet (një matje) jo.
      measurements: [
        { key: 'body_fat_pct', from: 18, to: 17.5 },
        { key: 'waist_cm', from: 86, to: 84.5 },
        { key: 'arm_left_cm', from: 38, to: 38.5 },
      ],
    })
  })

  it('ushqimi, uji, kardio, zakonet dhe gatishmëria', async () => {
    const { store } = await november()
    const report = await monthReport(store, '2026-11', { now: NOW })
    const targets = await Promise.all(['2026-11-03', '2026-11-04', '2026-11-10'].map(async (date) => (await dayTargets(store, date))!))
    expect(report!.food).toEqual({
      loggedDays: 3,
      averageKcal: 2500,
      averageProteinG: 160,
      targetKcal: Math.round(targets.reduce((total, day) => total + day.kcal, 0) / 3),
      targetProteinG: Math.round(targets.reduce((total, day) => total + day.proteinG, 0) / 3),
      waterDays: 2,
      waterLoggedDays: 3,
    })
    expect(report!.cardio).toEqual({ minutes: 75, sessions: 2 })
    expect(report!.habits).toEqual({ done: 25, planned: 47 })
    expect(report!.readiness).toEqual({ average: 76, days: 2 })
  })

  it('zakoni i krijuar pas mesnate, kur dita e ushqimit është ende dje, numërohet nga shenja e parë', async () => {
    const context = await setup()
    const id = await habit(context, '2026-12-01', { name: 'Pa sheqer', days: [1, 2, 3, 4, 5, 6, 7] })
    // Krijuar 1 dhjetor 00:30; shenja është për 30 nëntor (dita e ushqimit ende e djeshme).
    context.setClock(at('2026-12-01', '00:30'))
    await context.store.put('habits', { id, created_at: at('2026-12-01', '00:30').toISOString() })
    await context.store.put('habit_logs', { habit_id: id, date: '2026-11-30', done: true })
    const report = await monthReport(context.store, '2026-11', { now: NOW })
    expect(report!.habits).toEqual({ done: 1, planned: 1 })
  })

  it('muaji i tanishëm deri sot (dita e ushqimit); muaji që s\'ka ardhur nuk ka raport', async () => {
    const { store } = await november()
    const december = await monthReport(store, '2026-12', { now: NOW })
    expect(december).toMatchObject({ month: '2026-12', first: '2026-12-01', last: '2026-12-31', until: '2026-12-03', days: 3, current: true })
    expect(december!.training).toMatchObject({ sessions: 1, workSets: 1 })
    expect(december!.cardio).toEqual({ minutes: 20, sessions: 1 })
    expect(await monthReport(store, '2027-01', { now: NOW })).toBeNull()
    expect(await monthReport(store, 'nentor', { now: NOW })).toBeNull()
    // 1 dhjetor 02:00 është ende dita e ushqimit 30 nëntor (V46): dhjetori nuk ka ardhur.
    expect(await monthReport(store, '2026-12', { now: at('2026-12-01', '02:00') })).toBeNull()
    expect(await monthReport(store, '2026-11', { now: at('2026-12-01', '02:00') })).toMatchObject({ until: '2026-11-30', current: true })
  })

  it('lexon vetëm tabelat e raportit (V124: as fotot e trupit, as cikli)', async () => {
    const { store } = await november()
    // Çdo tabelë që prek raporti duhet të jetë te kjo listë; një tabelë e re kërkon një vendim, jo vetëm një rresht këtu.
    const allowed = new Set([
      'workout_sessions',
      'set_logs',
      'exercises',
      'body_measurements',
      'diary_entries',
      'water_logs',
      'cardio_logs',
      'habits',
      'habit_logs',
      'daily_states',
      // Ndihmësit e përbashkët: dita e ushqimit dhe objektivat (`user_settings`, `weekly_checks`, `nutrition_targets`),
      // historiku i stërvitjes (`program_blocks`, `one_rm_overrides`).
      'user_settings',
      'weekly_checks',
      'nutrition_targets',
      'program_blocks',
      'one_rm_overrides',
      // Intervalet e planit dhe seancat më të lehta, për krahasimin e forcës (V218b).
      'programs',
      'program_days',
      'program_slots',
      'slot_prescriptions',
      'program_state',
      'daily_choices',
    ])
    const read = new Set<string>()
    const spy = new Proxy(store, {
      get: (target, key: keyof LocalStore) => {
        const value = target[key]
        if (typeof value !== 'function') return value
        return (...args: unknown[]) => {
          if (key === 'all' || key === 'where' || key === 'get' || key === 'pulled') read.add(String(args[0]))
          return (value as (...values: unknown[]) => unknown).apply(target, args)
        }
      },
    })
    await monthReport(spy, '2026-11', { now: NOW })
    expect([...read].filter((table) => !allowed.has(table))).toEqual([])
  })

  it('setet për muskul janë mesatarja e javëve të plota të muajit, edhe kur muaji nis në mes të javës (V244)', async () => {
    const { store, setClock } = await setup()
    const ten = Array.from({ length: 10 }, (): [string, number, number] => [BENCH, 60, 10])
    // Dhjetori nis të martën; e hëna 30 nëntor është pjesë e javës së parë të tij (e enjtja 3 dhjetor).
    for (const date of ['2026-11-30', '2026-12-07', '2026-12-14']) await session(store, date, ten)
    await session(store, '2026-12-21', [[BENCH, 60, 10]])
    const chest = async (today: string) => {
      setClock(at(today))
      return (await monthReport(store, '2026-12', { now: at(today) }))!.training!.muscles.find((muscle) => muscle.group === 'gjoksi')?.sets
    }
    // Java e 21 dhjetorit është ende në vazhdim.
    expect(await chest('2026-12-27')).toBe(10)
    // Muaji mbaroi: 31 sete në 5 javë; java e 28 dhjetorit (e enjtja 31) është e dhjetorit.
    expect(await chest('2027-01-05')).toBe(6.2)
    // Pa asnjë javë të plotë nuk ka gjykim.
    await session(store, '2026-12-01', [[BENCH, 60, 10]])
    expect(await chest('2026-12-03')).toBeUndefined()
  })

  it('pjesët pa të dhëna janë null', async () => {
    const { store } = await november()
    expect(await monthReport(store, '2026-09', { now: NOW })).toEqual({
      month: '2026-09',
      first: '2026-09-01',
      last: '2026-09-30',
      until: '2026-09-30',
      days: 30,
      current: false,
      training: null,
      body: null,
      food: null,
      cardio: null,
      habits: null,
      readiness: null,
    })
    // Tetori: një seancë, pesha e hapave të parë dhe matja e 20 tetorit (pa ndryshim brenda muajit), kardio dhe gatishmëria.
    const october = await monthReport(store, '2026-10', { now: NOW })
    expect(october!.training).toMatchObject({ sessions: 1, workSets: 1, records: 0 })
    expect(october!.body).toEqual({ weight: { first: { monday: '2026-10-26', averageKg: 88 }, last: null }, measurements: [] })
    expect(october!.food).toBeNull()
    expect(october!.habits).toBeNull()
    expect(october!.readiness).toEqual({ average: 50, days: 1 })
  })
})
