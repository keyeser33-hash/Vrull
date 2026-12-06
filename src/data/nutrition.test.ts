import { createDatabase } from './db'
import { currentFoodDate, logTemplateMeal, nutritionDay, removeDiaryEntry, setDayType } from './nutrition'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'

const USER = '11111111-1111-4111-8111-111111111111'
const MONDAY = '2026-12-07'
const WEDNESDAY = '2026-12-09'
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

async function setup() {
  const store = createLocalStore(createDatabase(`nutrition-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(MONDAY, '06:00') })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () =>
    at('2026-12-01', '08:00'),
  )
  return store
}

describe('vakti pas stërvitjes (V62)', () => {
  it('ora = fillimi + kohëzgjatja e vlerësuar e stërvitjes së radhës + 15 min', async () => {
    const store = await setup()
    const { plannedWorkoutMinutes } = await import('./training')
    const minutes = await plannedWorkoutMinutes(store)
    expect(minutes).toBeGreaterThan(0)
    const day = await nutritionDay(store, MONDAY, at(MONDAY, '06:30'))
    const post = day.meals.find((meal) => meal.meal === 'post_workout')!.time
    const total = 18 * 60 + minutes! + 15
    expect(post).toBe(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`)
  })

  it('pa program aktiv: 60 + 15 min', async () => {
    const store = await setup()
    const [settings] = await store.all('user_settings')
    await store.put('user_settings', { id: settings.id, active_program_id: null })
    const day = await nutritionDay(store, MONDAY, at(MONDAY, '06:30'))
    expect(day.meals.find((meal) => meal.meal === 'post_workout')?.time).toBe('19:15')
  })
})

describe('dita e ushqimit', () => {
  it('ditë pushimi për 80 kg: objektivat e Shtojcës C dhe shtatë vaktet me orë', async () => {
    const store = await setup()
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '06:30'))
    expect(day).toMatchObject({ dayType: 'rest', dayTypeManual: false, weightKg: 80, targets: { kcal: 3037, proteinG: 260, carbsG: 255, fatG: 108 } })
    expect(day.meals.map((meal) => `${meal.time} ${meal.meal}`)).toEqual([
      '07:00 breakfast_1',
      '07:45 breakfast_2',
      '10:30 snack_am',
      '13:00 lunch',
      '15:30 snack_pm',
      '18:30 dinner',
      '22:30 bedtime',
    ])
    expect(day.next?.meal).toBe('breakfast_1')
    // Emri shqip i shabllonit me çelësin dhe sasinë, që ekrani t'i thotë në gjuhën e app-it.
    expect(day.next?.template.map(({ food, name, portion }) => [food, name, portion])).toEqual([
      ['protein', 'Pluhur proteine', { count: 1, unit: 'scoop' }],
      ['cantaloupe', 'Pjepër', { count: 1, unit: 'halfMelon' }],
    ])
    expect(Math.round(day.next!.templateTotals.kcal)).toBe(214)
  })

  it('dita e stërvitjes nga cilësimet: vaktet para dhe pas, objektivat e stërvitjes', async () => {
    const store = await setup()
    const day = await nutritionDay(store, MONDAY, at(MONDAY, '17:30'))
    expect(day).toMatchObject({ dayType: 'training', targets: { kcal: 3625 } })
    expect(day.meals.map((meal) => meal.meal)).toEqual([
      'breakfast_1',
      'breakfast_2',
      'snack_am',
      'lunch',
      'snack_pm',
      'pre_workout',
      'post_workout',
      'dinner',
      'bedtime',
    ])
    expect(day.next?.meal).toBe('pre_workout')
    expect(day.meals.slice(0, 5).every((meal) => meal.status === 'missed')).toBe(true)
  })

  it('një stërvitje e regjistruar e bën ditën e pushimit ditë stërvitjeje; ndryshimi me dorë fiton', async () => {
    const store = await setup()
    await store.put('workout_sessions', { date: WEDNESDAY, status: 'completed' })
    expect((await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))).dayType).toBe('training')
    await setDayType(store, WEDNESDAY, 'rest')
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))
    expect(day).toMatchObject({ dayType: 'rest', dayTypeManual: true, targets: { kcal: 3037 } })
    expect(await store.where('nutrition_targets', 'date', WEDNESDAY)).toEqual([expect.objectContaining({ day_type: 'rest', is_manual: true, kcal: 3037 })])
  })

  it('vakti i Jimit regjistrohet me një prekje; ushqimet krijohen një herë; objektivat e ditës ruhen', async () => {
    const store = await setup()
    await logTemplateMeal(store, WEDNESDAY, 'lunch')
    await logTemplateMeal(store, WEDNESDAY, 'snack_pm')
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '13:10'))
    const lunch = day.meals.find((meal) => meal.meal === 'lunch')!
    expect(lunch.status).toBe('done')
    expect(lunch.entries.map((entry) => [entry.name, entry.sourceId, entry.grams])).toEqual([
      ['Ton albacore në ujë', 'jim:tuna', 142],
      ['Bukë integrale', 'jim:wheat_bread', 64],
      ['Majonezë light', 'jim:light_mayo', 15],
      ['Mollë', 'jim:apple', 223],
    ])
    expect(Math.round(lunch.totals.kcal)).toBe(495)
    expect(Math.round(day.totals.kcal)).toBe(495 + 431)
    expect((await store.all('foods')).filter((food) => food.name === 'Bukë integrale')).toHaveLength(1)
    expect(await store.where('nutrition_targets', 'date', WEDNESDAY)).toEqual([expect.objectContaining({ day_type: 'rest', is_manual: false, kcal: 3037, bodyweight_kg: 80 })])
    expect(day.next?.meal).toBe('dinner')
    expect(day.meals.slice(0, 3).map((meal) => meal.status)).toEqual(['missed', 'missed', 'missed'])
  })

  it('dita e Jimit me shtatë prekje afrohet me 3100 kcal; një regjistrim hiqet', async () => {
    const store = await setup()
    for (const meal of ['breakfast_1', 'breakfast_2', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'bedtime'] as const) await logTemplateMeal(store, WEDNESDAY, meal)
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '23:00'))
    expect(day.totals.kcal).toBeGreaterThan(3000)
    expect(day.totals.kcal).toBeLessThan(3200)
    expect(day.next).toBeNull()
    const [first] = day.meals[0].entries
    await removeDiaryEntry(store, first.id)
    expect((await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '23:00'))).meals[0].entries).toHaveLength(1)
  })

  it('i radhës mbetet vakti që ka kaluar më pak se 1 orë', async () => {
    const store = await setup()
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '13:50'))
    expect(day.next?.meal).toBe('lunch')
    expect(day.meals.find((meal) => meal.meal === 'snack_am')?.status).toBe('missed')
  })

  it('objektivat e ruajtura nuk ndryshojnë kur ndryshon pesha më vonë; jashtë planit të Jimit thuhet', async () => {
    const store = await setup()
    await logTemplateMeal(store, WEDNESDAY, 'breakfast_1')
    await store.put('body_measurements', { date: WEDNESDAY, weight_kg: 70 })
    await logTemplateMeal(store, WEDNESDAY, 'breakfast_2')
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))
    expect(day.targets?.kcal).toBe(3037)
    expect(await store.where('nutrition_targets', 'date', WEDNESDAY)).toEqual([expect.objectContaining({ bodyweight_kg: 80 })])
    expect((await nutritionDay(store, '2026-12-10', at(WEDNESDAY, '09:00'))).outsideJimRange).toBe(true)
    expect(day.outsideJimRange).toBe(false)
  })

  it('kur dita bëhet stërvitje pas regjistrimit, objektivat ndjekin llojin e ri', async () => {
    const store = await setup()
    await logTemplateMeal(store, WEDNESDAY, 'breakfast_1')
    await store.put('workout_sessions', { date: WEDNESDAY, status: 'in_progress' })
    expect((await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '18:00'))).targets?.kcal).toBe(3625)
    await logTemplateMeal(store, WEDNESDAY, 'post_workout')
    expect(await store.where('nutrition_targets', 'date', WEDNESDAY)).toEqual([expect.objectContaining({ day_type: 'training', kcal: 3625 })])
  })

  it('pa peshë: pa objektiva, por vaktet dhe totalet dalin', async () => {
    const store = createLocalStore(createDatabase(`nutrition-${crypto.randomUUID()}`), { userId: () => USER })
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '09:00'))
    expect(day.targets).toBeNull()
    expect(day.meals).toHaveLength(7)
  })
})

// V46: gjumi pas mesnate; vakti para gjumit në 00:30 i përket ditës që mbaron.
describe('dita e ushqimit pas mesnate', () => {
  async function lateSetup() {
    const store = createLocalStore(createDatabase(`nutrition-late-${crypto.randomUUID()}`), { userId: () => USER })
    await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () =>
      at('2026-12-01', '08:00'),
    )
    return store
  }

  it('hapat e parë pas mesnate: dita e ushqimit (dje) merr peshën e parë dhe objektivat; dita para saj jo', async () => {
    const store = createLocalStore(createDatabase(`nutrition-first-night-${crypto.randomUUID()}`), { userId: () => USER, now: () => at('2026-12-10', '01:30') })
    // Pesha e parë shkruhet në 01:30 të 10 dhjetorit; dita e ushqimit është ende 9 dhjetori.
    await completeOnboarding(store, { weightKg: 78, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => at('2026-12-10', '01:30'))
    expect((await nutritionDay(store, '2026-12-09', at('2026-12-10', '01:30'))).targets).not.toBeNull()
    expect((await nutritionDay(store, '2026-12-08', at('2026-12-10', '01:30'))).targets).toBeNull()
  })

  it('në 14:00 vakti para gjumit nuk del "Pa regjistruar"', async () => {
    const store = await lateSetup()
    const day = await nutritionDay(store, WEDNESDAY, at(WEDNESDAY, '14:00'))
    expect(day.meals.at(-1)).toMatchObject({ meal: 'bedtime', time: '00:30', status: 'todo' })
    expect(day.meals.find((meal) => meal.meal === 'breakfast_1')?.status).toBe('missed')
  })

  it('në 00:20 dita e ushqimit është ende e mërkura dhe vakti para gjumit është i radhës', async () => {
    const store = await lateSetup()
    const now = at('2026-12-10', '00:20')
    expect(await currentFoodDate(store, now)).toBe(WEDNESDAY)
    const day = await nutritionDay(store, WEDNESDAY, now)
    expect(day.isToday).toBe(true)
    expect(day.next?.meal).toBe('bedtime')
    expect(await currentFoodDate(store, at('2026-12-10', '06:00'))).toBe('2026-12-10')
  })
})
