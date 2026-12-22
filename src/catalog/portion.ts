import { portionSq } from './portion-sq'
import type { CatalogFood, CatalogPortion } from './types'

// Porcioni i gatshëm i Listës së Vrullit (V174): ai që ha një njeri me një prekje, jo i pari i burimit. Logjikë pa UI.
// Radha: pjata shqiptare; etiketa që vendosi Admini; lista e shkurtër me dorë; copa para filxhanit; pastaj lugët dhe
// filxhani. Ushqimet e dendura nuk marrin kurrë filxhan dhe asnjë porcion mbi 600 kcal nuk propozohet vetë.

export const MAX_PORTION_KCAL = 600
/** Mbi këtë kalori për 100 g filxhani nuk propozohet (mjalti, vaji, gjalpi, arrat). */
export const DENSE_KCAL = 300
/** Nën këtë peshë një copë (1 kërpudhë, 1 luleshtrydhe) vjen pas filxhanit, përveç fetës. */
const SMALL_G = 25
/** Nën këtë peshë një copë (1 ulli, 1 kraker) nuk propozohet fare. */
const CRUMB_G = 5
/** Deri këtu filxhani i një ushqimi të dendur e të lehtë (drithërat, kokoshkat) është një porcion, pa e quajtur filxhan. */
const LIGHT_CUP_G = 60
/** Arrat dhe farat pa lugë merren me grusht. */
const NUTS = /^(nuts|mixed nuts|peanuts|seeds|trail mix)\b/i

type Language = 'sq' | 'en'
type Portion = { label: string | null; grams: number }
type Hand = readonly [grams: number, sq: string, en: string]

const TBSP: [string, string] = ['1 lugë gjelle', '1 tbsp']
const HANDFUL: Hand = [28, '1 grusht', '1 handful']

/**
 * Ushqimet më të përdorura ku burimi s'ka porcion të mirë ose e jep me etiketë që nuk përkthehet. Gramët vijnë nga
 * `portions` e katalogut ose nga e njëjta tabelë USDA (grushti 1 oz = 28 g), jo nga hamendja.
 */
const BY_HAND: Readonly<Record<string, Hand>> = {
  'usda-fdc-171287': [50, '1 vezë', '1 egg'],
  'usda-fdc-173424': [50, '1 vezë', '1 egg'],
  'usda-fdc-173423': [46, '1 vezë', '1 egg'],
  'usda-fdc-169640': [21, ...TBSP],
  'usda-fdc-171413': [13.5, ...TBSP],
  'usda-fdc-171025': [13.6, ...TBSP],
  'usda-fdc-173430': [14.2, ...TBSP],
  'usda-fdc-2262072': [16, ...TBSP],
  'usda-fdc-173904': [40, '1 porcion', '1 serving'],
  'usda-fdc-173180': [32, '1 lugë matëse', '1 scoop'],
  'usda-fdc-169737': [124, '1 filxhan', '1 cup'],
  'usda-fdc-2259793': [245, '1 filxhan', '1 cup'],
  'usda-fdc-2259794': [170, '1 kuti', '1 container'],
  'usda-fdc-171477': [86, 'gjysmë gjoksi', 'half a breast'],
  'usda-fdc-746771': [140, '1 copë', '1 orange'],
  'usda-fdc-327198': [102, '1 thelë', '1 wedge'],
  'usda-fdc-167762': [144, '1 filxhan', '1 cup'],
  'usda-fdc-174852': [370, '1 kanaçe', '1 can'],
  'usda-fdc-171314': [12.8, ...TBSP],
  'ciqual-16550': [12.8, ...TBSP],
}

// Njësitë amerikane nuk janë porcion për ne; paketa, koka dhe tufa janë blerje, jo vakt.
const NOT_A_PORTION = /(^|[^a-z])(oz|lb|lbs|pound|fl|quart|pint|gallon|inch|package|head|bunch|melon)([^a-z]|$)/

/** "1 medium (7\" to 7-7/8\" long)" → "1 medium": kllapat dhe fjalët e tepërta të burimit hiqen; null kur s'është një njësi. */
function bare(label: string): string | null {
  const text = label
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*yields$/, '')
    .replace(/, (any size|nfs)$/, '')
    .trim()
    .replace(/^1 (nlea serving|serving \d.*)$/, '1 serving')
    .replace(/^1 (potato|fruit|each) (?=small|medium|large|extra)/, '1 ')
    .replace(/^1 (small|medium|large) whole$/, '1 $1')
  return /^1 [^\d"]+$/.test(text) && text.length <= 24 && !NOT_A_PORTION.test(text) ? text : null
}

const isCup = (text: string) => /(^|\s)(cup|bowl|glass|filxhan|gotë|tas)(\s|,|$)/.test(text)

/** Sa më i vogël, aq më i mirë; null = ky porcion nuk propozohet për këtë ushqim. Barazimi: radha e burimit. */
function rank(text: string, grams: number, dense: boolean): number | null {
  const unit = text.slice(2)
  if (isCup(unit)) return dense ? null : 6
  // Lugët rrinë me filxhanin: burimi e vë të parën atë që përdoret (salcat me lugë gjelle, erëzat me lugë çaji).
  if (/^(tbsp|tablespoon|tsp|teaspoon)/.test(unit)) return dense ? 4 : 6
  if (/^slice/.test(unit)) return grams < 10 && !dense ? 7 : 2
  if (grams < CRUMB_G) return null
  if (grams < SMALL_G) return 7
  if (/^medium/.test(unit)) return 0
  if (/^large/.test(unit)) return 1
  if (/^(small|extra)/.test(unit)) return 3
  if (/^(serving|container)/.test(unit)) return 5
  return 2
}

export function commonPortion(food: CatalogFood, language: Language = 'en'): Portion {
  const dense = food.kcal > DENSE_KCAL
  const fits = (grams: number) => grams > 0 && grams <= 1000 && (food.kcal * grams) / 100 <= MAX_PORTION_KCAL
  // Pjata shqiptare (V65): porcioni është i recetës, me etiketën në gjuhën e kërkuar ("1 copë" / "1 piece").
  if (food.dish && food.portions[0] && fits(food.portions[0].grams)) return { label: food.dish.portion[language], grams: food.portions[0].grams }
  // Etiketa shqipe e Adminit është zgjedhje e përdoruesit: fiton mbi listën me dorë dhe mbi radhën tonë.
  if (language === 'sq') {
    const chosen = food.portions.find((item) => item.labelSq?.trim() && fits(item.grams) && !(dense && (isCup(item.labelSq) || isCup(item.label.toLowerCase()))))
    if (chosen) return { label: chosen.labelSq!.trim(), grams: chosen.grams }
  }
  const hand = BY_HAND[food.id]
  if (hand && fits(hand[0])) return { label: language === 'sq' ? hand[1] : hand[2], grams: hand[0] }
  let best: (Portion & { rank: number }) | null = null
  for (const item of food.portions) {
    const candidate = scored(item, language, dense)
    if (candidate && fits(candidate.grams) && (!best || candidate.rank < best.rank)) best = candidate
  }
  if (NUTS.test(food.nameEn) && dense && !(best && best.rank === 4) && fits(HANDFUL[0])) return { label: language === 'sq' ? HANDFUL[1] : HANDFUL[2], grams: HANDFUL[0] }
  if (best) return { label: best.label, grams: best.grams }
  const cup = dense ? food.portions.find((item) => /^1 cup/i.test(item.label) && item.grams <= LIGHT_CUP_G && fits(item.grams)) : undefined
  if (cup) return { label: language === 'sq' ? '1 porcion' : '1 serving', grams: cup.grams }
  // Pa porcion: 100 g, dhe më pak kur edhe 100 g kalojnë kufirin (vaji, dhjami).
  return { label: null, grams: fits(100) ? 100 : Math.floor((MAX_PORTION_KCAL * 100) / food.kcal / 5) * 5 }
}

function scored(item: CatalogPortion, language: Language, dense: boolean): (Portion & { rank: number }) | null {
  const text = bare(item.label)
  if (!text) return null
  const score = rank(text, item.grams, dense)
  const label = language === 'en' ? text : portionSq(text)
  return score === null || !label ? null : { label, grams: item.grams, rank: score }
}
