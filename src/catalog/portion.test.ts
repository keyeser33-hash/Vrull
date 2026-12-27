import { decodeFile } from './decode'
import common from './data/foods-common.json'
import { commonPortion, DENSE_KCAL, MAX_PORTION_KCAL } from './portion'

// Porcioni i gatshëm (V174) mbi të gjitha ushqimet e zakonshme, në të dyja gjuhët.
const foods = decodeFile(common as unknown as Parameters<typeof decodeFile>[0])
const byId = new Map(foods.map((food) => [food.id, food]))

/** ID (pa parashtesën USDA) → gramët, etiketa shqip, etiketa anglisht. */
const EXPECTED: [string, number, string | null, string | null][] = [
  ['171287', 50, '1 vezë', '1 egg'],
  ['173424', 50, '1 vezë', '1 egg'],
  ['173944', 118, '1 copë mesatare', '1 medium'],
  ['171688', 182, '1 copë mesatare', '1 medium'],
  ['169640', 21, '1 lugë gjelle', '1 tbsp'],
  ['171413', 13.5, '1 lugë gjelle', '1 tbsp'],
  ['173430', 14.2, '1 lugë gjelle', '1 tbsp'],
  ['325871', 27.3, '1 fetë', '1 slice'],
  ['335240', 32.1, '1 fetë', '1 slice'],
  ['168878', 158, '1 filxhan', '1 cup'],
  ['169737', 124, '1 filxhan', '1 cup'],
  ['171477', 86, 'gjysmë gjoksi', 'half breast'],
  ['171265', 244, '1 filxhan', '1 cup'],
  ['2259793', 245, '1 filxhan', '1 cup'],
  ['328637', 17, '1 fetë', '1 slice'],
  ['2346394', 28, '1 grusht', '1 handful'],
  ['2346393', 28, '1 grusht', '1 handful'],
  ['173904', 40, '1 porcion', '1 serving'],
  ['170457', 123, '1 copë mesatare', '1 medium'],
  ['170026', 213, null, '1 medium'],
  ['746771', 140, '1 copë', '1 orange'],
  ['170393', 61, '1 copë mesatare', '1 medium'],
  ['170000', 110, '1 copë mesatare', '1 medium'],
  ['169655', 4.2, '1 lugë çaji', '1 tsp'],
  ['173420', 38, '1 thelë', '1 wedge'],
  ['2346406', 150, 'gjysmë kastraveci', 'half cucumber'],
  ['171705', 100, 'gjysmë avokadoje', 'half avocado'],
  ['169096', 13.5, '1 porcion (5 ullinj)', '1 serving (5 olives)'],
  ['171719', 82, '1 porcion (10 qershi)', '1 serving (10 cherries)'],
  ['171241', 28, '1 fetë', '1 slice'],
  ['171891', 59, '1 filxhan', '1 cup'],
  ['174915', 60, '1 bukë pita', '1 pita'],
  ['175304', 85, '1 porcion', '1 serving'],
  // "1 piece (yield from 1 lb raw meat)" nuk është copë: 313 g lepur dhe 351 g viç bien te 100 g.
  // Pijet: filxhani, jo madhësia amerikane (smoothie "medium" 864 g, cappuccino 480 g).
  ['2709334', 216, '1 filxhan', '1 cup'],
  ['2710472', 240, '1 filxhan', '1 cup'],
  // Copa është thërrime (peperoni 2 g, krakeri 3 g): 30 g, jo 100 g me 504 kcal.
  ['174575', 30, null, null],
  ['175057', 30, null, null],
  // Bonfileja e pjekur e tërë (402 g) nuk është porcion.
  ['168250', 100, null, null],
  ['167571', 28, '1 porcion', '1 serving'],
  ['172522', 100, null, null],
  ['173822', 100, null, null],
]

describe('porcioni i gatshëm (V174)', () => {
  it('"1 surface inch" nuk është thërrime: waffle merr copën mesatare në të dyja gjuhët', () => {
    const waffle = {
      ...foods[0],
      id: 'usda-fdc-2708325',
      nameEn: 'Waffle, plain',
      kcal: 373,
      dish: null,
      portions: [['1 thick / Belgian waffle', 135], ['1 small waffle', 40], ['1 surface inch, Belgian waffle', 3.7], ['1 surface inch', 2.5], ['1 medium waffle', 75]].map(([label, grams]) => ({ label: String(label), labelSq: null, grams: Number(grams) })),
    }
    expect(commonPortion(waffle, 'en')).toEqual({ label: '1 medium waffle', grams: 75 })
    expect(commonPortion(waffle, 'sq')).toEqual({ label: null, grams: 75 })
  })

  it('ushqimet e përditshme marrin atë që ha një njeri', () => {
    for (const [source, grams, sq, en] of EXPECTED) {
      const food = byId.get(`usda-fdc-${source}`)!
      expect(commonPortion(food, 'en'), food.nameEn).toEqual({ label: en, grams })
      // Patatja e pagatuar: "potato medium" del me emrin e vet shqip ose si copë.
      if (sq !== null || en === null) expect(commonPortion(food, 'sq'), food.nameEn).toEqual({ label: sq, grams })
      else expect(commonPortion(food, 'sq').grams, food.nameEn).toBe(grams)
    }
  })

  it('sasia numëron porcione, ndaj etiketa nis me 1 ose pa numër, dhe asnjë porcion nuk kalon 400 g', () => {
    for (const language of ['sq', 'en'] as const) {
      for (const food of foods) {
        const portion = commonPortion(food, language)
        expect(portion.label ?? '1', `${food.nameEn} ${language}`).toMatch(/^(1 |1$|[^\d½¼¾])/)
        if (!food.dish) expect(portion.grams, `${food.nameEn} ${language}`).toBeLessThanOrEqual(400)
      }
    }
  })

  it('gjalpi me shkop dhe me lugë: 1 lugë', () => {
    const whipped = { ...byId.get('usda-fdc-173430')!, id: 'x', kcal: 731, portions: [{ label: '1 stick', labelSq: null, grams: 76 }, { label: '1 tbsp', labelSq: null, grams: 9.4 }] }
    expect(commonPortion(whipped, 'sq')).toEqual({ label: '1 lugë gjelle', grams: 9.4 })
  })

  it('pjata shqiptare merr porcionin e recetës edhe kur kalon 600 kcal', () => {
    const dishes = foods.filter((food) => food.dish && food.portions[0])
    expect(dishes.length).toBeGreaterThan(20)
    for (const food of dishes) {
      expect(commonPortion(food, 'sq'), food.nameEn).toEqual({ label: food.dish!.portion.sq, grams: food.portions[0].grams })
      expect(commonPortion(food, 'en'), food.nameEn).toEqual({ label: food.dish!.portion.en, grams: food.portions[0].grams })
    }
  })

  it('asnjë porcion mbi 600 kcal dhe asnjë ushqim i dendur me filxhan', () => {
    expect(foods).toHaveLength(943)
    for (const language of ['sq', 'en'] as const) {
      for (const food of foods) {
        const portion = commonPortion(food, language)
        expect(portion.grams, food.nameEn).toBeGreaterThan(0)
        if (!food.dish) expect((food.kcal * portion.grams) / 100, `${food.nameEn} ${language}`).toBeLessThanOrEqual(MAX_PORTION_KCAL)
        if (food.kcal > DENSE_KCAL) expect(portion.label ?? '', `${food.nameEn} ${language}`).not.toMatch(/(^|\s)(cup|filxhan|bowl|tas|glass|gotë)(\s|,|$)/)
      }
    }
  })

  it('pa porcion dhe mbi 600 kcal për 100 g: gramët që japin më pak', () => {
    const lard = { ...byId.get('usda-fdc-171413')!, id: 'x', portions: [] }
    expect(commonPortion(lard)).toEqual({ label: null, grams: 65 })
  })

  it('etiketa e Adminit fiton edhe mbi listën me dorë, por jo mbi kufirin', () => {
    const honey = byId.get('usda-fdc-169640')!
    const admin = { ...honey, portions: [{ label: '1 cup', labelSq: 'një filxhan', grams: 339 }, { label: '1 tbsp', labelSq: 'një lugë e mbushur', grams: 30 }] }
    expect(commonPortion(admin, 'sq')).toEqual({ label: 'një lugë e mbushur', grams: 30 })
    expect(commonPortion(admin, 'en')).toEqual({ label: '1 tbsp', grams: 21 })
  })
})

describe('fetat dhe gotat (V248)', () => {
  const at = (id: string, language: 'sq' | 'en') => commonPortion(byId.get(`usda-fdc-${id}`)!, language)
  it('buka e thekrës nis me fetën e zakonshme, njësoj në të dy gjuhët', () => {
    expect(at('172684', 'sq')).toEqual({ label: '1 fetë', grams: 32 })
    expect(at('172684', 'en')).toEqual({ label: '1 slice, regular', grams: 32 })
  })
  it('porcioni "snack-size" nuk del i pari', () => {
    const food = { ...byId.get('usda-fdc-172684')!, portions: [{ label: '1 slice, snack-size', grams: 7 }, { label: '1 slice, regular', grams: 32 }] }
    expect(commonPortion(food, 'sq').grams).toBe(32)
    expect(commonPortion(food, 'en').grams).toBe(32)
  })
  it('pica nis me një fetë, si te Kutia', () => expect(at('170317', 'sq')).toEqual({ label: '1 fetë', grams: 81 }))
  it('salmoni i tymosur nuk matet me filxhan; raki 42 g, vera 147 g', () => {
    expect(at('173687', 'sq')).toEqual({ label: '1 porcion', grams: 85 })
    expect(at('174818', 'sq')).toEqual({ label: '1 gotë', grams: 42 })
    expect(at('173190', 'sq')).toEqual({ label: '1 gotë', grams: 147 })
    expect(at('174837', 'en')).toEqual({ label: '1 glass', grams: 147 })
  })
})
