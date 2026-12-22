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
  ['171477', 86, 'gjysmë gjoksi', 'half a breast'],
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
  ['2346406', 150, 'gjysmë kastraveci', 'half a cucumber'],
  ['171705', 100, 'gjysmë avokadoje', 'half an avocado'],
  ['169096', 13.5, '5 ullinj', '5 olives'],
  ['171719', 82, '10 qershi', '10 cherries'],
  ['171241', 28, '1 fetë', '1 slice'],
  ['171891', 59, '1 filxhan', '1 cup'],
  ['174915', 60, '1 bukë pita', '1 pita'],
  ['175304', 85, '1 porcion', '1 serving'],
  // "1 piece (yield from 1 lb raw meat)" nuk është copë: 313 g lepur dhe 351 g viç bien te 100 g.
  ['172522', 100, null, null],
  ['173822', 100, null, null],
]

describe('porcioni i gatshëm (V174)', () => {
  it('ushqimet e përditshme marrin atë që ha një njeri', () => {
    for (const [source, grams, sq, en] of EXPECTED) {
      const food = byId.get(`usda-fdc-${source}`)!
      expect(commonPortion(food, 'en'), food.nameEn).toEqual({ label: en, grams })
      // Patatja e pagatuar: "potato medium" del me emrin e vet shqip ose si copë.
      if (sq !== null || en === null) expect(commonPortion(food, 'sq'), food.nameEn).toEqual({ label: sq, grams })
      else expect(commonPortion(food, 'sq').grams, food.nameEn).toBe(grams)
    }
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
