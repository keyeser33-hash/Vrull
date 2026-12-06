import { createDatabase } from './db'
import { logTemplateMeal, nutritionDay } from './nutrition'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { EMPTY_TARGETS_PROFILE, saveTargetsProfile, setTargetsChoice } from './targets-profile'
import { ensureSupplements, removeSupplement, saveSupplement, setSupplementEnabled, supplementList, toggleSupplement } from './supplements'

const USER = '11111111-1111-4111-8111-111111111111'
const WEDNESDAY = '2026-12-09'
const NOON = new Date('2026-12-09T12:00:00')

async function setup() {
  const store = createLocalStore(createDatabase(`supplements-${crypto.randomUUID()}`), { userId: () => USER })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
  // Lista e §10 vlen me "Plani i Jimit" te objektivat (V109).
  await setTargetsChoice(store, 'jim', '2026-12-01')
  await ensureSupplements(store)
  return store
}

const names = (day: Awaited<ReturnType<typeof nutritionDay>>, meal: string) =>
  day.meals.find((slot) => slot.meal === meal)!.supplements.map((item) => `${item.name}${item.taken ? ' ✓' : ''}`)

describe('lista fillestare sipas objektivave (V109)', () => {
  const fresh = (withRow = true) => {
    const store = createLocalStore(createDatabase(`supplements-start-${crypto.randomUUID()}`), { userId: () => USER })
    return withRow ? completeOnboarding(store, { weightKg: 62, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00')).then(() => store) : Promise.resolve(store)
  }

  it('me objektivat personale: pluhuri i fikur, kreatina 3–5 g e ndezur me një vakt, vitamina D e fikur', async () => {
    const store = await fresh()
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'light', goal: 'lose' }, '2026-12-01')
    await ensureSupplements(store)
    await ensureSupplements(store)
    const list = await supplementList(store)
    expect(list.map((item) => [item.name, item.enabled])).toEqual([['Pluhur proteine', false], ['Kreatinë', true], ['Vitaminë D', false]])
    expect(list[1]).toMatchObject({ doseText: '3–5 g', evidence: 'strong', timing: ['lunch'] })
    expect(list[2]).toMatchObject({ doseText: 'vetëm pas analizës', evidence: 'deficiency_only' })
  })

  it('me "Plani i Jimit": lista e §10', async () => {
    const store = await fresh()
    await setTargetsChoice(store, 'jim', '2026-12-01')
    await ensureSupplements(store)
    expect(await supplementList(store)).toHaveLength(10)
  })

  it('pa rresht cilësimesh ose pa zgjedhje: asgjë', async () => {
    const noRow = await fresh(false)
    await ensureSupplements(noRow)
    expect(await noRow.all('supplements')).toHaveLength(0)
    const noChoice = await fresh()
    await ensureSupplements(noChoice)
    expect(await noChoice.all('supplements')).toHaveLength(0)
  })

  it('dy thirrje njëkohësisht (nisja dhe hapat e parë) e shtojnë listën një herë', async () => {
    const store = await fresh()
    await saveTargetsProfile(store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'light', goal: 'lose' }, '2026-12-01')
    await Promise.all([ensureSupplements(store), ensureSupplements(store)])
    expect(await store.all('supplements')).toHaveLength(3)
  })

  it('llogaritë që kanë suplemente nuk preken', async () => {
    const store = await fresh()
    await store.put('supplements', { name: 'Kreatinë', dose_amount: 5, dose_unit: 'g', timing: ['post_workout'], enabled: false, position: 0 })
    await setTargetsChoice(store, 'jim', '2026-12-01')
    await ensureSupplements(store)
    expect(await store.all('supplements')).toHaveLength(1)
  })
})

describe('suplementet e ditës', () => {
  it('lista e §10 shtohet një herë, me dozën dhe evidencën', async () => {
    const store = await setup()
    await ensureSupplements(store)
    const list = await supplementList(store)
    expect(list).toHaveLength(10)
    expect(list.find((item) => item.name === 'Kreatinë')).toMatchObject({ doseText: '1,5–5 g', evidence: 'strong', enabled: true })
  })

  it('suplementet dalin te vakti i tyre; një prekje i shënon të marra dhe një tjetër e heq', async () => {
    const store = await setup()
    let day = await nutritionDay(store, WEDNESDAY, NOON)
    expect(names(day, 'lunch')).toEqual(['Multivitaminë'])
    expect(names(day, 'bedtime')).toEqual(['Pluhur proteine', 'ZMA'])
    const multivitamin = day.meals.find((slot) => slot.meal === 'lunch')!.supplements[0]
    await toggleSupplement(store, { date: WEDNESDAY, supplementId: multivitamin.id, meal: 'lunch' })
    day = await nutritionDay(store, WEDNESDAY, NOON)
    expect(names(day, 'lunch')).toEqual(['Multivitaminë ✓'])
    expect(await store.where('supplement_logs', 'date', WEDNESDAY)).toEqual([expect.objectContaining({ timing: 'lunch', supplement_id: multivitamin.id })])
    await toggleSupplement(store, { date: WEDNESDAY, supplementId: multivitamin.id, meal: 'lunch' })
    expect(names(await nutritionDay(store, WEDNESDAY, NOON), 'lunch')).toEqual(['Multivitaminë'])
  })

  it('ditë stërvitjeje: shake-u me kreatinën para dhe pas; i çaktivizuari nuk del', async () => {
    const store = await setup()
    const zma = (await supplementList(store)).find((item) => item.name === 'ZMA')!
    await setSupplementEnabled(store, zma.id, false)
    const day = await nutritionDay(store, '2026-12-07', NOON)
    expect(names(day, 'pre_workout')).toEqual(['Pluhur proteine', 'Kreatinë', 'Beta-alaninë', 'Betainë', 'BCAA'])
    expect(names(day, 'post_workout')).toContain('Glutaminë')
    expect(names(day, 'bedtime')).toEqual(['Pluhur proteine'])
  })
})

describe('pluhuri i proteinës sipas vaktit (V62, PDF faqet 13–14)', () => {
  const doses = (day: Awaited<ReturnType<typeof nutritionDay>>) =>
    day.meals.flatMap((slot) => slot.supplements.filter((item) => item.name === 'Pluhur proteine').map((item) => `${slot.meal} ${item.doseText} ${item.doseAmount}`))

  it('1 scoop te mëngjesi 1, snack-u pasdite dhe para gjumit; 2 scoop te shake-u para stërvitjes', async () => {
    const store = await setup()
    expect(doses(await nutritionDay(store, WEDNESDAY, NOON))).toEqual(['breakfast_1 1 scoop 1', 'snack_pm 1 scoop 1', 'bedtime 1 scoop 1'])
    expect(doses(await nutritionDay(store, '2026-12-07', NOON))).toEqual(['breakfast_1 1 scoop 1', 'snack_pm 1 scoop 1', 'pre_workout 2 scoop 2', 'bedtime 1 scoop 1'])
  })

  it('rreshtat e vjetër me "1–2 scoop" tregojnë dozën sipas vaktit', async () => {
    const store = await setup()
    const row = (await store.all('supplements')).find((item) => item.name === 'Pluhur proteine')!
    await store.put('supplements', { id: row.id, notes: '1–2 scoop' })
    expect(doses(await nutritionDay(store, '2026-12-07', NOON))).toContain('pre_workout 2 scoop 2')
    expect(doses(await nutritionDay(store, WEDNESDAY, NOON))).toEqual(['breakfast_1 1 scoop 1', 'snack_pm 1 scoop 1', 'bedtime 1 scoop 1'])
  })

  it('një dozë e ndryshuar nga përdoruesi mbetet e tij në çdo vakt', async () => {
    const store = await setup()
    const row = (await store.all('supplements')).find((item) => item.name === 'Pluhur proteine')!
    await store.put('supplements', { id: row.id, notes: '3 scoop', dose_amount: 3 })
    expect(doses(await nutritionDay(store, '2026-12-07', NOON))).toEqual(['breakfast_1 3 scoop 3', 'snack_pm 3 scoop 3', 'pre_workout 3 scoop 3', 'bedtime 3 scoop 3'])
  })

  it('suplementi i shtuar nga përdoruesi nuk ndryshon', async () => {
    const store = await setup()
    await saveSupplement(store, { name: 'Whey', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 30, timing: ['pre_workout'], macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1.5 }, countsAsFood: true })
    const pre = (await nutritionDay(store, '2026-12-07', NOON)).meals.find((slot) => slot.meal === 'pre_workout')!
    expect(pre.supplements.find((item) => item.name === 'Whey')).toMatchObject({ doseAmount: 1 })
  })
})

describe('suplementet e mia (V39)', () => {
  const WHEY = {
    name: 'Gold Standard 100% Whey',
    kind: 'protein' as const,
    doseAmount: 1,
    doseUnit: 'scoop' as const,
    scoopG: 30.4,
    timing: ['breakfast_1' as const, 'bedtime' as const],
    macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1.5 },
    countsAsFood: true,
  }

  it('shtohet me evidencën "E panjohur" dhe del te vaktet e tij', async () => {
    const store = await setup()
    const id = await saveSupplement(store, WHEY)
    const added = (await supplementList(store)).find((item) => item.id === id)
    expect(added).toMatchObject({ custom: true, evidence: 'unknown', kind: 'protein', scoopG: 30.4, macros: WHEY.macros, countsAsFood: true, doseText: '' })
    const day = await nutritionDay(store, WEDNESDAY, NOON)
    expect(names(day, 'bedtime')).toContain('Gold Standard 100% Whey')
  })

  it('"E mora" te proteina shton makrot te vakti një herë; heqja e shenjës i heq', async () => {
    const store = await setup()
    const id = await saveSupplement(store, WHEY)
    const take = () => toggleSupplement(store, { date: WEDNESDAY, supplementId: id, meal: 'breakfast_1' })
    await take()
    let breakfast = (await nutritionDay(store, WEDNESDAY, NOON)).meals.find((meal) => meal.meal === 'breakfast_1')!
    expect(breakfast.entries).toMatchObject([{ name: 'Gold Standard 100% Whey', grams: 30.4, kcal: 120, proteinG: 24, carbsG: 3, fatG: 1.5 }])
    await take()
    breakfast = (await nutritionDay(store, WEDNESDAY, NOON)).meals.find((meal) => meal.meal === 'breakfast_1')!
    expect(breakfast.entries).toEqual([])
    expect(breakfast.supplements.find((item) => item.id === id)?.taken).toBe(false)
  })

  it('pluhuri numërohet një herë në vakt: "E mora" pas planit nuk shton, plani pas "E mora" e lë pluhurin e planit', async () => {
    const store = await setup()
    const id = await saveSupplement(store, WHEY)
    const powders = (meal: Awaited<ReturnType<typeof nutritionDay>>['meals'][number]) => meal.entries.filter((entry) => /proteine|whey/i.test(entry.name ?? '')).map((entry) => entry.name)
    // Plani i mëngjesit, pastaj "E mora": pluhuri i planit mbetet i vetmi.
    await logTemplateMeal(store, WEDNESDAY, 'breakfast_1')
    await toggleSupplement(store, { date: WEDNESDAY, supplementId: id, meal: 'breakfast_1' })
    let day = await nutritionDay(store, WEDNESDAY, NOON)
    const breakfast = day.meals.find((meal) => meal.meal === 'breakfast_1')!
    expect(powders(breakfast)).toHaveLength(1)
    expect(breakfast.supplements.find((item) => item.id === id)?.taken).toBe(true)
    // "E mora" para gjumit, pastaj plani: pluhuri i planit nuk shtohet, mbetet proteina e përdoruesit.
    await toggleSupplement(store, { date: WEDNESDAY, supplementId: id, meal: 'bedtime' })
    await logTemplateMeal(store, WEDNESDAY, 'bedtime')
    day = await nutritionDay(store, WEDNESDAY, NOON)
    const bedtime = day.meals.find((meal) => meal.meal === 'bedtime')!
    expect(powders(bedtime)).toEqual(['Gold Standard 100% Whey'])
    expect(bedtime.entries).toHaveLength(bedtime.template.length)
  })

  it('një suplement i përdoruesit me emrin e një të listës del dhe ndryshohet', async () => {
    const store = await setup()
    const id = await saveSupplement(store, { ...WHEY, name: 'Pluhur proteine' })
    const mine = (await supplementList(store)).filter((item) => item.name === 'Pluhur proteine')
    expect(mine.map((item) => [item.id === id, item.custom, item.countsAsFood])).toEqual([
      [false, false, false],
      [true, true, true],
    ])
  })

  it('pa "Numëroje te ushqimi": vetëm shenja; ndryshimi dhe heqja', async () => {
    const store = await setup()
    const id = await saveSupplement(store, { ...WHEY, countsAsFood: false })
    await toggleSupplement(store, { date: WEDNESDAY, supplementId: id, meal: 'bedtime' })
    expect((await nutritionDay(store, WEDNESDAY, NOON)).totals.kcal).toBe(0)
    await saveSupplement(store, { ...WHEY, name: 'Whey izolat', kind: 'protein', countsAsFood: true }, id)
    expect((await supplementList(store)).find((item) => item.id === id)).toMatchObject({ name: 'Whey izolat', countsAsFood: true })
    await removeSupplement(store, id)
    expect((await supplementList(store)).some((item) => item.id === id)).toBe(false)
  })
})
