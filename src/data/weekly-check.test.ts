import { decideWeeklyCheck, readWeeklyCheck } from './weekly-check'
import { createDatabase } from './db'
import { nutritionDay } from './nutrition'
import { completeOnboarding } from './profile'
import { setMealSkipped } from './schedule-settings'
import { createLocalStore } from './store'
import { EMPTY_TARGETS_PROFILE, readTargetsProfile, refreshSavedTargets, saveTargetsProfile } from './targets-profile'

// Kontrolli javor (V33, V2-E2-04) në bazë: objektivat personale nga e hëna 2 nëntor (java 1), java
// e rishikuar 9–15 nëntor (java 2), 6 ditë me 2 800 kcal dhe pesha 88 kg pa lëvizur.
const USER = '11111111-1111-4111-8111-111111111111'
const at = (date: string, time = '09:00') => new Date(`${date}T${time}:00`)
const REVIEWED = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']

async function setup({ personal = true, logged = REVIEWED } = {}) {
  const store = createLocalStore(createDatabase(`weekly-check-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-11-16') })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => at('2026-11-02', '08:00'))
  if (personal) await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain' }, '2026-11-02')
  for (const date of logged) await store.put('diary_entries', { date, meal: 'lunch', kcal: 2800, protein_g: 170, carbs_g: 350, fat_g: 80, logged_at: at(date, '13:00').toISOString() })
  await store.put('body_measurements', { date: '2026-11-15', weight_kg: 88 })
  return store
}

describe('kontrolli javor', () => {
  it('e hëna e javës 3: propozon +90 kcal dhe tregon objektivat e reja', async () => {
    const store = await setup()
    const view = await readWeeklyCheck(store, '2026-11-16')
    expect(view).toMatchObject({ weekStart: '2026-11-09', week: 2, goal: 'gain', decided: null, training: 3020, rest: 2720 })
    expect(view?.result).toMatchObject({ kind: 'proposal', kcal: 90, loggedDays: 6, averageKcal: 2800, changeKg: 0, plannedChangeKg: 0.22 })
  })

  it('"Po" ndryshon objektivat nga sot, edhe ato të ruajtura; ditët e kaluara mbeten', async () => {
    const store = await setup()
    await store.put('nutrition_targets', { date: '2026-11-16', day_type: 'training', kcal: 2930, protein_g: 176, carbs_g: 379, fat_g: 79, bodyweight_kg: 88, is_manual: false })
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    await decideWeeklyCheck(store, view, 'accepted', '2026-11-16')

    const today = await nutritionDay(store, '2026-11-16', at('2026-11-16'))
    expect(today.targets).toMatchObject({ kcal: 3020, carbsG: 402, proteinG: 176, fatG: 79 })
    expect((await nutritionDay(store, '2026-11-17', at('2026-11-16'))).targets?.kcal).toBe(3020)
    expect((await nutritionDay(store, '2026-11-18', at('2026-11-16'))).targets?.kcal).toBe(2720)
    expect((await nutritionDay(store, '2026-11-13', at('2026-11-16'))).targets?.kcal).toBe(2930)
    expect(await readWeeklyCheck(store, '2026-11-16')).toMatchObject({ decided: { status: 'accepted', kcal: 90 } })
    expect(await store.all('weekly_checks')).toMatchObject([{ week_start: '2026-11-09', status: 'accepted', kcal: 90, applies_from: '2026-11-16', logged_days: 6, average_kcal: 2800 }])
  })

  it('qëllimi i ndryshuar pas javës: java gjykohet me atë që vlente atëherë dhe pa sugjerim kalorish (V260a)', async () => {
    const store = await setup()
    const before = (await readWeeklyCheck(store, '2026-11-16'))!
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'lose' }, '2026-11-16')
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view).toMatchObject({ goal: 'gain', changed: true, training: null, rest: null, goalKg: before.goalKg })
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: false, plannedChangeKg: 0.22 })
  })

  // Të shtunën dhe të dielën e javës 9–15 nëntor: e diela s'bie para `until`, por shumica e javës ishte me "gain".
  it.each([
    ['të shtunën', '2026-11-14', 'gain', 0.22],
    ['të dielën në mbrëmje', '2026-11-15', 'gain', 0.22],
    ['të martën', '2026-11-10', 'lose', null],
  ] as const)('qëllimi i ndryshuar brenda javës (%s): gjykon shumica e ditëve, pa sugjerim (V260a)', async (_, date, goal, planned) => {
    const store = await setup()
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'lose' }, date)
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view).toMatchObject({ goal, changed: true, training: null, rest: null })
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: false, ...(planned === null ? {} : { plannedChangeKg: planned }) })
  })

  it('një ndryshim që nuk prek kaloritë (proteina) e mban sugjerimin (V260a)', async () => {
    const store = await setup()
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain', proteinGPerKg: 2.2 }, '2026-11-16')
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view.changed).toBe(false)
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: 90 })
  })

  it('vlerat jashtë kufijve të serverit ruhen bosh; vendimi i dytë ndryshon të njëjtin rresht', async () => {
    const store = await setup()
    const read = (await readWeeklyCheck(store, '2026-11-16'))!
    // Vlera të pamundura (mospërputhja i ndal para kësaj, V173): rreshti nuk duhet të refuzohet nga serveri.
    const view = { ...read, result: { ...read.result, kcal: -150, maintenanceKcal: 300, changeKg: 11 } as typeof read.result }
    await decideWeeklyCheck(store, view, 'dismissed', '2026-11-16')
    await decideWeeklyCheck(store, view, 'accepted', '2026-11-16')
    const rows = await store.all('weekly_checks')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'accepted', kcal: -150, maintenance_kcal: null, trend_change_kg: null, average_kcal: 2800 })
  })

  it('"Jo tani" e lë deri të hënën tjetër dhe objektivat mbeten', async () => {
    const store = await setup()
    await decideWeeklyCheck(store, (await readWeeklyCheck(store, '2026-11-16'))!, 'dismissed', '2026-11-16')
    expect(await readWeeklyCheck(store, '2026-11-18')).toMatchObject({ decided: { status: 'dismissed' } })
    expect((await nutritionDay(store, '2026-11-17', at('2026-11-17'))).targets?.kcal).toBe(2930)
    // Java tjetër ka vendimin e vet.
    expect(await readWeeklyCheck(store, '2026-11-23')).toMatchObject({ weekStart: '2026-11-16', decided: null })
  })

  it('me më pak se 4 ditë ushqim: pa propozim', async () => {
    const store = await setup({ logged: REVIEWED.slice(0, 3) })
    expect((await readWeeklyCheck(store, '2026-11-16'))?.result).toEqual({ kind: 'insufficient', reason: 'days', loggedDays: 3, weighIns: 1 })
  })

  it('+3,4 kg në një javë: regjistrimet nuk përputhen me peshën, pa propozim (V173)', async () => {
    const store = await setup()
    for (const day of [3, 4, 5, 6, 7, 8]) await store.put('body_measurements', { date: `2026-11-0${day}`, weight_kg: 84 })
    expect((await readWeeklyCheck(store, '2026-11-16'))?.result).toMatchObject({ kind: 'insufficient', reason: 'mismatch' })
  })

  it('me 55% të objektivit dita numërohet vetëm me planin e mbyllur dhe së shumti një vakt të kapërcyer', async () => {
    const store = await setup({ logged: [] })
    const days = REVIEWED.slice(0, 4)
    for (const date of days) await store.put('diary_entries', { date, meal: 'lunch', kcal: 1700, protein_g: 100, carbs_g: 200, fat_g: 50, logged_at: at(date, '13:00').toISOString() })
    const full = async () => (await readWeeklyCheck(store, '2026-11-16'))!.result.loggedDays
    expect(await full()).toBe(0)
    // Çdo vakt tjetër i planit i ngrënë (pa kalori të reja), përveç njërit që kapërcehet.
    for (const date of days) {
      const meals = (await nutritionDay(store, date, at('2026-11-16'))).meals.map((meal) => meal.meal).filter((meal) => meal !== 'lunch')
      for (const meal of meals.slice(1)) await store.put('diary_entries', { date, meal, kcal: 0, logged_at: at(date, '14:00').toISOString() })
      await setMealSkipped(store, date, meals[0], true)
    }
    expect(await full()).toBe(4)
    // Dy të kapërcyera: plani nuk quhet i mbyllur.
    const second = (await nutritionDay(store, days[0], at('2026-11-16'))).meals.filter((meal) => meal.status === 'done' && meal.meal !== 'lunch')[0].meal
    const row = (await store.where('diary_entries', 'date', days[0])).find((entry) => entry.meal === second)!
    await store.remove('diary_entries', row.id)
    await setMealSkipped(store, days[0], second, true)
    expect(await full()).toBe(3)
  })

  it('java e parë dhe objektivat e Jimit: pa kontroll', async () => {
    expect(await readWeeklyCheck(await setup(), '2026-11-09')).toBeNull()
    expect(await readWeeklyCheck(await setup({ personal: false }), '2026-11-16')).toBeNull()
  })
})

// Dyshemeja vlen kudo (V190): kontrolli krahason me mungesën që objektivat kanë vërtet, dhe korrigjimet
// nuk e ulin asnjë ditë nën 1 200 kcal (gra) ose BMR-në.
describe('dyshemeja te kontrolli javor (V190)', () => {
  async function woman({ heightCm, weightKg, endKg, ratePct, kcal }: { heightCm: number; weightKg: number; endKg: number; ratePct: number | null; kcal: number }) {
    const store = createLocalStore(createDatabase(`weekly-floor-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-11-16') })
    await completeOnboarding(store, { weightKg, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => at('2026-11-02', '08:00'))
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm, activity: 'sedentary', goal: 'lose', ratePct }, '2026-11-02')
    for (const date of [...REVIEWED, '2026-11-15']) await store.put('diary_entries', { date, meal: 'lunch', kcal, protein_g: 90, carbs_g: 100, fat_g: 40, logged_at: at(date, '13:00').toISOString() })
    await store.put('body_measurements', { date: '2026-11-08', weight_kg: weightKg })
    await store.put('body_measurements', { date: '2026-11-15', weight_kg: endKg })
    return store
  }

  it('150 cm, 45 kg, humbje 1%, të dyja ditët te 1 200, pesha ecën si plani: pa ulje', async () => {
    // Mungesa e vërtetë është 287 kcal në ditë: 0,26 kg në javë, jo 0,45 kg që kërkon ritmi.
    const store = await woman({ heightCm: 150, weightKg: 45, endKg: 44.74, ratePct: 1, kcal: 1200 })
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view).toMatchObject({ training: 1200, rest: 1200 })
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: 0, changeKg: -0.26, plannedChangeKg: -0.26, atFloor: false })
  })

  it('te dyshemeja, kush humb me ritmin që zgjodhi nuk merr "Shto kalori"', async () => {
    const store = await woman({ heightCm: 150, weightKg: 45, endKg: 44.55, ratePct: 1, kcal: 1200 })
    expect((await readWeeklyCheck(store, '2026-11-16'))!.result).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: false, plannedChangeKg: -0.45 })
  })

  it('te dyshemeja, edhe kur pesha nuk lëviz: pa ulje, dhe kontrolli thotë pse', async () => {
    const store = await woman({ heightCm: 150, weightKg: 45, endKg: 45, ratePct: 1, kcal: 1300 })
    expect((await readWeeklyCheck(store, '2026-11-16'))!.result).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: true })
  })

  it('pak mbi dyshemenë: ulja pritet te 70 kcal dhe pranimi ndalet te BMR-ja, edhe te ditët e ruajtura', async () => {
    const store = await woman({ heightCm: 165, weightKg: 60, endKg: 60, ratePct: null, kcal: 1550 })
    await store.put('nutrition_targets', { date: '2026-11-18', day_type: 'rest', kcal: 1390, protein_g: 132, carbs_g: 94, fat_g: 54, bodyweight_kg: 60, is_manual: false })
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: -70, atFloor: false })
    expect(view.rest).toBe(1320)
    await decideWeeklyCheck(store, view, 'accepted', '2026-11-16')
    expect((await nutritionDay(store, '2026-11-18', at('2026-11-16'))).targets?.kcal).toBe(1320)
    // Dy korrigjime të vjetra (para V190) që mblidhen nën BMR-në nuk e ulin më ditën.
    await store.put('weekly_checks', { week_start: '2026-11-02', status: 'accepted', kcal: -150, applies_from: '2026-11-09' })
    await refreshSavedTargets(store, await readTargetsProfile(store), '2026-11-16')
    expect((await nutritionDay(store, '2026-11-18', at('2026-11-16'))).targets?.kcal).toBe(1320)
    expect((await nutritionDay(store, '2026-11-25', at('2026-11-16'))).targets?.kcal).toBe(1320)
  })

  it('një shtim që dyshemeja e ha nuk propozohet: numrat nuk do të lëviznin', async () => {
    const store = await woman({ heightCm: 165, weightKg: 60, endKg: 59.5, ratePct: null, kcal: 1320 })
    await store.put('weekly_checks', { week_start: '2026-11-02', status: 'accepted', kcal: -150, applies_from: '2026-11-09' })
    await store.put('weekly_checks', { week_start: '2026-10-26', status: 'accepted', kcal: -150, applies_from: '2026-11-02' })
    await store.put('weekly_checks', { week_start: '2026-10-19', status: 'accepted', kcal: -100, applies_from: '2026-11-02' })
    const view = (await readWeeklyCheck(store, '2026-11-16'))!
    expect(view).toMatchObject({ training: 1320, rest: 1320 })
    expect(view.result).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: true })
  })

  it('një korrigjim që u kthye mbrapsht nuk lë kalori të tepërta kur ritmi i ri bie te dyshemeja', async () => {
    const store = await woman({ heightCm: 165, weightKg: 60, endKg: 59.6, ratePct: null, kcal: 1320 })
    await store.put('weekly_checks', { week_start: '2026-10-26', status: 'accepted', kcal: -90, applies_from: '2026-11-02' })
    await store.put('weekly_checks', { week_start: '2026-11-02', status: 'accepted', kcal: 90, applies_from: '2026-11-09' })
    const { weightKg: _weightKg, ...profile } = { ...(await readTargetsProfile(store)), weightKg: 60 }
    await saveTargetsProfile(store, { ...profile, ratePct: 1 }, '2026-11-16')
    expect((await nutritionDay(store, '2026-11-17', at('2026-11-16'))).targets?.kcal).toBe(1320)
  })
})
