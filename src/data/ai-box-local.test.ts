import commonFile from '@/catalog/data/foods-common.json'
import { decodeFile } from '@/catalog/decode'
import { buildIndex } from '@/catalog/search'
import type { CatalogFile } from '@/catalog/types'
import { i18nFor } from '@/i18n'
import { type BoxDraft, boxContext, boxedText, boxedToast, findsDish, hasRows, isUnderstood, localDraft, logBoxDraft, moveToday, resolveDraft, undoBox } from './ai-box'
import { createDatabase } from './db'
import { createCustomFood, removeFood } from './foods'
import { logFood, nutritionDay, planFoodId } from './nutrition'
import { mealPortions, saveOwnMeal } from './own-meals'
import { completeOnboarding } from './profile'
import { logQuickMacros } from './quick-food'
import { createLocalStore, type LocalStore } from './store'
import { saveFoodSetup } from './schedule-settings'
import { ensureSupplements, saveSupplement } from './supplements'
import { setTargetsChoice } from './targets-profile'

// Kutia pa AI (V177): teksti lexohet në telefon, me ushqimet e përdoruesit dhe Listën e Vrullit, dhe regjistrohet si
// drafti i AI-së.
const USER = '11111111-1111-4111-8111-111111111111'
const WEDNESDAY = '2026-12-09'
const NOON = new Date('2026-12-09T12:40:00')
const sq = i18nFor('sq')
const catalog = decodeFile(commonFile as unknown as CatalogFile)

async function setup() {
  const store = createLocalStore(createDatabase(`ai-box-local-${crypto.randomUUID()}`), { userId: () => USER, now: () => NOON })
  await completeOnboarding(store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' }, () => new Date('2026-12-01T08:00:00'))
  await setTargetsChoice(store, 'jim', '2026-12-01')
  await ensureSupplements(store)
  return store
}
const read = async (store: LocalStore, text: string, i18n = sq) => localDraft(store, text, await boxContext(store, NOON, i18n), catalog, NOON, i18n)

describe('leximi pa AI', () => {
  it('ushqimet shkojnë te vakti i thënë dhe te ditari, me ushqimin e Listës të ruajtur një herë', async () => {
    const store = await setup()
    const draft = await read(store, 'në mëngjes 2 patate të ziera, në drekë 200 g gjoks pule dhe 150 g oriz')
    expect(isUnderstood(draft)).toBe(true)
    expect(draft.foods.map((row) => row.meal)).toEqual(['breakfast_1', 'lunch', 'lunch'])
    expect(draft.foods.every((row) => !row.isNew)).toBe(true)
    await logBoxDraft(store, draft)
    await logBoxDraft(store, await read(store, 'në darkë 100 g oriz'))
    const day = await nutritionDay(store, WEDNESDAY, NOON)
    expect(day.meals.find((meal) => meal.meal === 'lunch')?.entries).toHaveLength(2)
    const saved = (await store.all('foods')).filter((food) => food.source === 'catalog')
    expect(new Set(saved.map((food) => food.source_id)).size).toBe(saved.length)
    expect(saved.filter((food) => String(food.name).startsWith('Oriz'))).toHaveLength(1)
  })

  it('ora e një suplementi jashtë vakteve njihet te teksti; ushqimi me po atë orë shkon te vakti më afër saj (V198)', async () => {
    const store = await setup()
    await saveFoodSetup(store, { meals: 4, logging: 'day' }, '2026-12-01')
    const whey = await saveSupplement(store, { name: 'Whey Gold', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 30, timing: ['bedtime'], macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1 }, countsAsFood: true })
    for (const [text, i18n, meal] of [['whey gold para gjumit', sq, 'bedtime'], ['whey gold before bed', i18nFor('en'), 'bedtime']] as const) {
      const draft = await read(store, text, i18n)
      expect(draft.supplements, text).toEqual([expect.objectContaining({ supplementId: whey, meal })])
      expect(draft.notUnderstood, text).toEqual([])
    }
    // Një suplement tjetër i thënë te ajo orë mbetet te koha e vet, ku e presin rripi dhe rikujtuesi.
    const lunch = await saveSupplement(store, { name: 'Magnez Forte', kind: 'capsule', doseAmount: 1, doseUnit: 'capsule', scoopG: null, timing: ['lunch'], macros: null, countsAsFood: false })
    expect((await read(store, 'whey gold dhe magnez forte para gjumit')).supplements.map((row) => [row.supplementId, row.meal])).toEqual([[whey, 'bedtime'], [lunch, 'lunch']])
    const [rice] = (await read(store, '150 g oriz para gjumit')).foods
    expect(rice).toMatchObject({ grams: 150, meal: 'dinner' })
  })

  it('pa sasi: gramët e herës së fundit të ushqimit', async () => {
    const store = await setup()
    await logBoxDraft(store, await read(store, 'dje në darkë 230 g salmon të pjekur'))
    const draft = await read(store, 'salmon i pjekur')
    expect(draft.foods[0]).toMatchObject({ grams: 230, estimated: true, target: { kind: 'food' } })
  })

  it('ushqimi i planit pa sasi: gramët e herës së fundit; pa histori, porcioni i planit dhe asnjë rresht i ri (V177c)', async () => {
    const store = await setup()
    expect((await read(store, 'bukë integrale')).foods[0]).toMatchObject({ grams: 32, target: { kind: 'plan' } })
    expect((await store.all('foods')).filter((food) => food.source === 'template')).toEqual([])
    const { target } = (await read(store, 'bukë integrale')).foods[0]
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: await planFoodId(store, target.kind === 'plan' ? target.food : ''), grams: 96 })
    expect((await read(store, 'bukë integrale')).foods[0]).toMatchObject({ grams: 96, estimated: true, target: { kind: 'plan' } })
  })

  it('ushqimi i përdoruesit fiton mbi Listën', async () => {
    const store = await setup()
    const id = (await store.put('foods', { source: 'custom', source_id: null, name: 'Kos fshati', brand: null, kcal: 70, protein_g: 4, carbs_g: 5, fat_g: 4, serving_g: null, serving_label: null })).id
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: id, grams: 300 })
    const draft = await read(store, '250 g kos fshati')
    expect(draft.foods[0]).toMatchObject({ name: 'Kos fshati', grams: 250, target: { kind: 'food', id } })
    expect(draft.foods[0].macros.kcal).toBe(175)
  })

  it('uji dhe suplementi', async () => {
    const store = await setup()
    const draft = await read(store, '2 gota ujë dhe kreatinë')
    expect(draft.water).toMatchObject([{ ml: 500, date: WEDNESDAY }])
    expect(draft.supplements).toMatchObject([{ name: 'Kreatinë', amount: 1 }])
    expect(isUnderstood(draft)).toBe(true)
    // Doza e kreatinës është 5 g: gramët bëhen doza.
    expect((await read(store, '10 g kreatinë')).supplements).toMatchObject([{ name: 'Kreatinë', amount: 2 }])
  })

  it('pas mesnate "mbrëmë" është darka e ditës që nuk ka mbaruar, dhe në mesditë ajo e djeshmja', async () => {
    const store = await setup()
    const midnight = new Date('2026-12-10T00:30:00')
    const late = await localDraft(store, 'mbrëmë 200 g oriz', await boxContext(store, midnight, sq), catalog, midnight, sq)
    expect(late.foods.map((row) => [row.date, row.meal])).toEqual([[WEDNESDAY, 'dinner']])
    expect((await read(store, 'mbrëmë 200 g oriz')).foods.map((row) => [row.date, row.meal])).toEqual([['2026-12-08', 'dinner']])
  })

  it('një vakt i ruajtur bëhet rreshtat e ushqimeve të tij (V178)', async () => {
    const store = await setup()
    const bread = (await store.put('foods', { source: 'custom', source_id: null, name: 'Bukë shtëpie', brand: null, kcal: 250, protein_g: 9, carbs_g: 50, fat_g: 1, serving_g: null, serving_label: null })).id
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: bread, grams: 60 })
    await logQuickMacros(store, { date: '2026-12-08', meal: 'lunch', name: 'Krem kaçkavalli', kcal: 120, proteinG: 6, carbsG: 2, fatG: 10, favorite: false })
    await saveOwnMeal(store, 'Sanduiçi im', await mealPortions(store, '2026-12-08', 'lunch'))
    const draft = await read(store, 'në darkë 2 sanduiçi im')
    expect(isUnderstood(draft)).toBe(true)
    expect(draft.foods.map((row) => row.grams).sort()).toEqual([120, 200])
    await logBoxDraft(store, draft)
    const dinner = (await nutritionDay(store, WEDNESDAY, NOON)).meals.find((meal) => meal.meal === 'dinner')!
    expect(Math.round(dinner.totals.kcal)).toBe(540)
    expect(dinner.entries.find((entry) => entry.name === 'Krem kaçkavalli')?.grams).toBeNull()
  })

  it('një pyetje ose diçka e panjohur nuk është e lexuar e tëra', async () => {
    const store = await setup()
    const question = await read(store, 'sa proteina më kanë mbetur?')
    expect(hasRows(question)).toBe(false)
    const partly = await read(store, '3 vezë dhe 2 zgjurla')
    expect(hasRows(partly)).toBe(true)
    expect(isUnderstood(partly)).toBe(false)
    expect(partly.notUnderstood).toEqual(['2 zgjurla'])
  })

  it('rreshtat e vaktit të ruajtur në anglisht: emri si te fleta e vaktit, dhe makrot e shpejta një porcion', async () => {
    const store = await setup()
    const en = i18nFor('en')
    const { target } = (await read(store, 'bukë integrale')).foods[0]
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: await planFoodId(store, target.kind === 'plan' ? target.food : ''), grams: 64 })
    await logQuickMacros(store, { date: '2026-12-08', meal: 'lunch', name: 'Office soup', kcal: 120, proteinG: 6, carbsG: 2, fatG: 10, favorite: false })
    await saveOwnMeal(store, 'Work lunch', await mealPortions(store, '2026-12-08', 'lunch'))
    const draft = await read(store, '2 work lunch', en)
    expect(draft.foods.map((row) => [row.name, row.grams, row.quick ?? false]).sort()).toEqual([['Office soup', 200, true], ['Wholemeal bread', 128, false]].sort())
    // Vetë makrot e shpejta, pa vaktin.
    expect((await read(store, 'office soup', en)).foods[0]).toMatchObject({ name: 'Office soup', quick: true })
  })

  describe('teksti për AI-në pa vaktet e ruajtura (V178e)', () => {
    async function withMeals(...names: string[]) {
      const store = await setup()
      const bread = (await store.put('foods', { source: 'custom', source_id: null, name: 'Bukë shtëpie', brand: null, kcal: 250, protein_g: 9, carbs_g: 50, fat_g: 1, serving_g: null, serving_label: null })).id
      for (const name of names) await saveOwnMeal(store, name, [{ foodId: bread, name: 'Bukë shtëpie', sourceId: null, grams: 60, servings: null, kcal: 150, proteinG: 5 }])
      return store
    }

    it.each([
      ['sanduiçi im dhe zgjurla', 'zgjurla'],
      ['në darkë hëngra 2 sanduiçi im, 200 g oriz dhe zgjurla', 'në darkë 200 g oriz dhe zgjurla'],
      ['200 g oriz dhe sanduiçin tim në darkë, zgjurla', '200 g oriz dhe në darkë, zgjurla'],
      ['dje hëngra sanduiçin tim dhe bëra bench 60 kg x 10', 'dje dhe bëra bench 60 kg x 10'],
      ['dje 2 vezë, sot sanduiçi im, zgjurla', 'dje 2 vezë, sot zgjurla'],
      ['dreka e punës dhe zgjurla', 'zgjurla'],
    ])('"%s" → "%s"', async (text, forAi) => {
      const draft = await read(await withMeals('Sanduiçi im', 'Dreka e punës'), text)
      expect(draft.foods.filter((row) => row.own).map((row) => row.name)).toEqual(['Bukë shtëpie'])
      expect(draft.forAi).toBe(forAi)
    })

    it('null kur teksti s\'ka vakt të ruajtur ose s\'ka asgjë tjetër', async () => {
      const store = await withMeals('Sanduiçi im')
      expect((await read(store, '3 vezë dhe zgjurla')).forAi).toBeNull()
      expect((await read(store, 'hëngra sanduiçin tim në darkë')).forAi).toBeNull()
    })
  })
})

describe('"Zhbëj" pas kutisë (V201)', () => {
  const left = async (store: LocalStore) => ({
    diary: (await store.all('diary_entries')).length,
    water: (await store.all('water_logs')).length,
    supplements: (await store.all('supplement_logs')).length,
  })

  it('heq çdo rresht që shkroi, dhe vetëm ata', async () => {
    const store = await setup()
    await logBoxDraft(store, await read(store, 'në drekë 2 gota ujë dhe kreatinë'))
    const before = await left(store)
    const draft = await read(store, 'në drekë 200 g oriz, 1 gotë ujë dhe kreatinë')
    const { written } = await logBoxDraft(store, draft)
    // Kreatina ishte e shënuar tashmë: nuk u shkrua, ndaj "Zhbëj" nuk e heq.
    expect(written.supplement_logs).toEqual([])
    expect(written.diary_entries).toHaveLength(1)
    expect(written.water_logs).toHaveLength(1)
    await undoBox(store, written)
    expect(await left(store)).toEqual(before)
  })

  it('njoftimi: vakti dhe kaloritë kur është vetëm ushqim, përndryshe numri i rreshtave', async () => {
    const store = await setup()
    const food = await read(store, 'në drekë 200 g oriz')
    const boxed = (await boxedToast(store, food, (await logBoxDraft(store, food)).written))!
    expect(boxedText(sq.t, boxed)).toBe(`U shtua te Dreka · ${Math.round(food.foods[0].macros.kcal)} kcal`)
    const mixed = await read(store, 'në darkë 100 g oriz dhe 1 gotë ujë')
    expect(boxedText(sq.t, (await boxedToast(store, mixed, (await logBoxDraft(store, mixed)).written))!)).toBe('U regjistruan 2 rreshta')
    const nothing = await read(store, 'kreatinë')
    await logBoxDraft(store, nothing)
    expect(await boxedToast(store, nothing, (await logBoxDraft(store, nothing)).written)).toBeNull()
  })
})

describe('njoftimi me datë (V248)', () => {
  it('një rresht që shkon te një ditë tjetër e thotë datën', async () => {
    const store = await setup()
    const past = await read(store, 'dje në darkë 100 g oriz')
    const boxed = (await boxedToast(store, past, (await logBoxDraft(store, past)).written))!
    expect(boxedText(sq.t, boxed, sq.fmt)).toBe(`U shtua te Darka · ${boxed.kcal} kcal · për 8 dhjetor`)
    const mixed = await read(store, 'dje në darkë 100 g oriz, sot 1 gotë ujë')
    const both = (await boxedToast(store, mixed, (await logBoxDraft(store, mixed)).written))!
    expect(boxedText(sq.t, both, sq.fmt)).toBe('U regjistruan 2 rreshta · për 8 dhjetor')
  })
})

describe('pas mesnatës (V248)', () => {
  const NIGHT = new Date('2026-12-10T00:30:00')
  const night = async (store: LocalStore, text: string, i18n = sq) => localDraft(store, text, await boxContext(store, NIGHT, i18n), catalog, NIGHT, i18n)
  const byAi = async (store: LocalStore) =>
    resolveDraft(
      store,
      {
        foods: [{ said: 'byrek', ref: null, name: 'Byrek shtëpie', grams: 200, portion: '', estimated: false, per100: { kcal: 300, proteinG: 8, carbsG: 30, fatG: 16 }, options: [], meal: 'dinner', time: null, day: -1 }],
        water: [{ ml: 500, time: null, day: -1 }],
        supplements: [{ ref: 's1', amount: 1, meal: null, time: null, day: -1 }],
        sets: [],
        answer: null,
        notUnderstood: [],
      },
      await boxContext(store, NIGHT, sq),
      NIGHT,
    )
  const datesOf = (draft: BoxDraft) => [...draft.foods, ...draft.water, ...draft.supplements].map((row) => row.date)

  it.each(['dje në darkë 100 g oriz', 'mbrëmë 100 g oriz', 'sot në darkë 100 g oriz'])('"%s" shkon te dita e hapur', async (text) => {
    expect((await night(await setup(), text)).foods.map((row) => [row.date, row.meal])).toEqual([[WEDNESDAY, 'dinner']])
  })

  it('anglisht "yesterday at dinner" njësoj', async () => {
    expect((await night(await setup(), 'yesterday at dinner 100 g rice', i18nFor('en'))).foods.map((row) => row.date)).toEqual([WEDNESDAY])
  })

  it('edhe rruga e AI-së: "dje" e saj është dita e hapur për ushqimin, ujin dhe suplementet', async () => {
    const draft = await byAi(await setup())
    expect(datesOf(draft)).toEqual([WEDNESDAY, WEDNESDAY, WEDNESDAY])
  })

  it('kutia e hapur nga një ditë e shkuar nuk e zhvendos "dje" e thënë, por zhvendos "sot" dhe ditën e pathënë', async () => {
    const store = await setup()
    for (const draft of [await night(store, 'dje në darkë 100 g oriz, dje 1 gotë ujë'), await byAi(store)]) {
      expect(new Set(datesOf(moveToday(draft, WEDNESDAY, '2026-12-02')))).toEqual(new Set([WEDNESDAY]))
    }
    for (const text of ['sot 100 g oriz', '100 g oriz']) expect(datesOf(moveToday(await night(store, text), WEDNESDAY, '2026-12-02'))).toEqual(['2026-12-02'])
  })

  it('"dje" mbetet te teksti që i shkon AI-së bashkë me pjesën tjetër', async () => {
    const store = await setup()
    await logBoxDraft(store, await read(store, 'në drekë 200 g oriz'))
    await saveOwnMeal(store, 'Sanduiçi im', await mealPortions(store, WEDNESDAY, 'lunch'))
    expect((await night(store, 'dje sanduiçi im dhe byrek shtëpie me djathë fshati')).forAi).toMatch(/^dje /)
  })
})

describe('gjetjet e rishikimit të Valës 23', () => {
  const en = i18nFor('en')

  it('"2 scoops whey" me dozë prej 2 lugësh shkruan 60 g dhe 240 kcal', async () => {
    const store = await setup()
    await saveSupplement(store, { name: 'Whey Gold', kind: 'protein', doseAmount: 2, doseUnit: 'scoop', scoopG: 30, timing: ['bedtime'], macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1 }, countsAsFood: true })
    const draft = await read(store, '2 scoops whey', en)
    expect(draft.supplements.map((row) => row.amount)).toEqual([1])
    await logBoxDraft(store, draft)
    const entries = (await nutritionDay(store, WEDNESDAY, NOON)).meals.flatMap((meal) => meal.entries)
    expect(entries.map((entry) => [entry.grams, entry.kcal])).toEqual([[60, 240]])
  })

  it('"1 small banana" me bananen e planit (emri "Banana") merr 101 g të Listës', async () => {
    const store = await setup()
    await logFood(store, { date: '2026-12-08', meal: 'lunch', foodId: await planFoodId(store, 'vrull:banana'), grams: 118 })
    const [row] = (await read(store, '1 small banana', en)).foods
    expect(row).toMatchObject({ grams: 101, target: { kind: 'food' } })
  })
})

describe('të gjitha ushqimet e tua te leximi (V206)', () => {
  const values = { kcal: 200, proteinG: 5, carbsG: 30, fatG: 7, servingG: 150, servingLabel: '1 copë' }

  it('një ushqim jashtë të fundit njihet, i hequri jo, dhe kërkesa e AI-së nuk rritet', async () => {
    const store = await setup()
    const before = (await boxContext(store, NOON, sq)).request.context.foods
    const id = await createCustomFood(store, { name: 'Byrek me kungull', ...values })
    await removeFood(store, await createCustomFood(store, { name: 'Lakror me kungull', ...values }))
    const box = await boxContext(store, NOON, sq)
    expect(box.request.context.foods).toEqual(before)
    const draft = await localDraft(store, 'byrek me kungull', box, catalog, NOON, sq)
    expect(draft.foods).toEqual([expect.objectContaining({ name: 'Byrek me kungull', isNew: false, target: { kind: 'food', id }, grams: 150 })])
    expect(isUnderstood(draft)).toBe(true)
    await logBoxDraft(store, draft)
    expect((await store.all('diary_entries')).map((row) => row.food_id)).toEqual([id])
    expect((await localDraft(store, 'lakror me kungull', await boxContext(store, NOON, sq), catalog, NOON, sq)).foods.map((row) => row.name)).not.toContain('Lakror me kungull')
  })
})

describe('pjata dhe ushqimet jashtë atyre të AI-së (V206)', () => {
  const values = { kcal: 168, proteinG: 9, carbsG: 20, fatG: 6, servingG: 200, servingLabel: '1 pjatë' }

  it('një ushqim i paregjistruar njihet me emrin e plotë, por nuk zë vendin e "pulë" a "oriz"', async () => {
    const store = await setup()
    const id = await createCustomFood(store, { name: 'Pulë me oriz', ...values })
    for (const text of ['200 g pulë', '150 g oriz']) expect((await read(store, text)).foods.map((row) => row.name), text).not.toContain('Pulë me oriz')
    expect((await read(store, '200 g pulë me oriz')).foods.map((row) => row.target)).toEqual([{ kind: 'food', id }])
  })

  it('kërkimi nga fusha vetëm kur emri është pjata e thënë, jo copa fjalësh', async () => {
    const store = await setup()
    await createCustomFood(store, { name: 'Byrek me kungull', ...values })
    for (const text of ['byrek me kungull', 'lakror me hithra', 'mish me patate']) expect(await findsDish(store, text, buildIndex(catalog), sq), text).toBe(true)
    for (const text of ['vezë me bukë', 'kos me çokollatë', 'qumësht me kos', 'bukë me djathë']) expect(await findsDish(store, text, buildIndex(catalog), sq), text).toBe(false)
  })
})
