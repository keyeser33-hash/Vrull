import { portionSq } from './portion-sq'
import type { CatalogFood, CatalogPortion } from './types'

// Porcioni i gatshëm i Listës së Vrullit (V174): ai që ha një njeri me një prekje, jo i pari i burimit. Logjikë pa UI.
// Radha: pjata shqiptare; etiketa që vendosi Admini; lista e shkurtër me dorë; copa para filxhanit; pastaj lugët dhe
// filxhani. Ushqimet e dendura nuk marrin kurrë filxhan dhe asnjë porcion mbi 600 kcal nuk propozohet vetë, përveç pjatës
// shqiptare: porcioni i saj është i recetës (tavë kosi 554 g) dhe 100 g do të ishin më larg së vërtetës.

export const MAX_PORTION_KCAL = 600
/** Mbi këtë kalori për 100 g filxhani nuk propozohet (mjalti, vaji, gjalpi, arrat). */
export const DENSE_KCAL = 300
/** Nën këtë peshë një copë (1 kërpudhë, 1 luleshtrydhe) vjen pas filxhanit, përveç fetës. */
const SMALL_G = 25
/** Nën këtë peshë një copë (1 ulli, 1 kraker) nuk propozohet fare. */
const CRUMB_G = 5
/** Kur copa e një ushqimi të dendur është thërrime (peperoni 2 g, krakeri 3 g), "+" merr kaq gramë, jo 100. */
const SNACK_G = 30
/** Mbi këtë peshë një porcion i burimit është paketë, tavë ose madhësi amerikane (smoothie 864 g), jo një vakt. */
const MAX_PORTION_G = 400
/** Deri këtu filxhani i një ushqimi të dendur e të lehtë (drithërat, kokoshkat) është një porcion, pa e quajtur filxhan. */
const LIGHT_CUP_G = 60
/** Arrat dhe farat pa lugë merren me grusht. */
const NUTS = /^(nuts|mixed nuts|peanuts|seeds|trail mix)\b/i

type Language = 'sq' | 'en'
type Portion = { label: string | null; grams: number }
type Hand = readonly [grams: number, sq: string, en: string]

/** Ndryshon sa herë që ndryshojnë rregullat ose lista me dorë: kopjet e përdoruesit rilexohen një herë (V174). */
export const PORTION_RULES = 2

const TBSP: [string, string] = ['1 lugë gjelle', '1 tbsp']
const HANDFUL: Hand = [28, '1 grusht', '1 handful']

/**
 * Ushqimet më të përdorura ku burimi s'ka porcion të mirë ose e jep me etiketë që nuk përkthehet. Gramët vijnë nga
 * `portions` e katalogut ose nga e njëjta tabelë USDA (grushti 1 oz = 28 g), jo nga hamendja. Etiketa nis me 1 ose
 * pa numër, sepse sasia numëron porcione ("2 vezë"): "10 qershi" do të bëhej "1 qershi" me 82 g.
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
  'usda-fdc-171477': [86, 'gjysmë gjoksi', 'half breast'],
  'usda-fdc-746771': [140, '1 copë', '1 orange'],
  'usda-fdc-327198': [102, '1 thelë', '1 wedge'],
  'usda-fdc-167762': [144, '1 filxhan', '1 cup'],
  'usda-fdc-174852': [370, '1 kanaçe', '1 can'],
  'usda-fdc-171314': [12.8, ...TBSP],
  'ciqual-16550': [12.8, ...TBSP],
  // Frutat dhe perimet që burimi i jep vetëm me filxhan ose pa asnjë porcion.
  'usda-fdc-171705': [100, 'gjysmë avokadoje', 'half avocado'],
  'usda-fdc-2346406': [150, 'gjysmë kastraveci', 'half cucumber'],
  'usda-fdc-327046': [69, '1 kivi', '1 kiwi'],
  'usda-fdc-169134': [141, 'gjysmë shege', 'half pomegranate'],
  'usda-fdc-171719': [82, '1 porcion (10 qershi)', '1 serving (10 cherries)'],
  'usda-fdc-1104647': [3, '1 thelpi', '1 clove'],
  // Një ulli është thërrime (2,7–4,4 g); pesë janë ato që vihen në pjatë.
  'usda-fdc-169096': [13.5, '1 porcion (5 ullinj)', '1 serving (5 olives)'],
  'usda-fdc-169094': [22, '1 porcion (5 ullinj)', '1 serving (5 olives)'],
  'usda-fdc-332791': [16, '1 porcion (5 ullinj)', '1 serving (5 olives)'],
  // Djathërat dhe të lyershmet: feta ose luga në vend të 1 oz pa emër.
  'usda-fdc-170845': [28, '1 fetë', '1 slice'],
  'usda-fdc-171241': [28, '1 fetë', '1 slice'],
  'usda-fdc-173419': [28, '1 fetë', '1 slice'],
  'usda-fdc-170848': [28, '1 porcion', '1 serving'],
  'usda-fdc-2346385': [14.5, ...TBSP],
  'usda-fdc-2346387': [12, ...TBSP],
  'usda-fdc-2685580': [16, ...TBSP],
  'usda-fdc-321358': [17, ...TBSP],
  'usda-fdc-171275': [19, ...TBSP],
  // Pjesa tjetër: espresoja shqiptare (dopio e vogël, 2 fl oz), pita, ëmbëlsirat e kripësirat, mishi i pjekur (3 oz).
  'usda-fdc-171891': [59, '1 filxhan', '1 cup'],
  'usda-fdc-174915': [60, '1 bukë pita', '1 pita'],
  'usda-fdc-174916': [64, '1 bukë pita', '1 pita'],
  'usda-fdc-170273': [28, '1 porcion', '1 serving'],
  'usda-fdc-169677': [28, '1 porcion', '1 serving'],
  'usda-fdc-167571': [28, '1 porcion', '1 serving'],
  'usda-fdc-175304': [85, '1 porcion', '1 serving'],
  'ciqual-25547': [135, '1 tost', '1 toastie'],
  // Gota e rakisë dhe e verës (V248), dhe salmoni i tymosur, që burimi e jep me filxhan "të gatuar".
  'usda-fdc-170317': [81, '1 fetë', '1 slice'],
  'usda-fdc-172096': [66.5, '1 fetë', '1 slice'],
  'usda-fdc-174818': [42, '1 gotë', '1 glass'],
  'usda-fdc-173190': [147, '1 gotë', '1 glass'],
  'usda-fdc-174837': [147, '1 gotë', '1 glass'],
  'usda-fdc-173687': [85, '1 porcion', '1 serving'],
}

// Njësitë amerikane nuk janë porcion për ne; paketa, koka dhe tufa janë blerje; pjekja dhe tava e tërë janë për
// familjen, jo vakt.
const NOT_A_PORTION = /(^|[^a-z])(oz|lb|lbs|pound|fl|quart|pint|gallon|inch|package|head|bunch|melon|roast|recipe|king)([^a-z]|$)/
/** Pijet: burimi i jep edhe me "fl oz". Madhësitë e tyre (e vogël 540 g, e mesme 864 g) janë të lokaleve amerikane. */
const FLUID = /\bfl oz\b/i
const SIZE = /^(small|medium|large|extra|child)\b/
/** "1 piece, cooked (yield from 1 lb raw meat)": sa del nga gjysmë kile mish i papjekur, jo një copë në pjatë (340 g). */
const YIELD = /yield from [^)]*\b(lb|lbs|pound)\b/i

/** "1 medium (7\" to 7-7/8\" long)" → "1 medium": kllapat dhe fjalët e tepërta të burimit hiqen; null kur s'është një njësi. */
function bare(label: string): string | null {
  if (YIELD.test(label)) return null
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

const isSpoon = (text: string | null) => text !== null && /^1 (tbsp|tablespoon|tsp|teaspoon)/.test(text)
/** Një copë e njohur, jo lugë dhe jo matje e pakuptimtë ("1 surface inch"). */
const isPiece = (text: string | null) => text !== null && !isSpoon(text)
const isCup = (text: string) => /(^|\s)(cup|bowl|glass|filxhan|gotë|tas)(\s|,|$)/.test(text)

type Kind = { dense: boolean; fluid: boolean }

/** Sa më i vogël, aq më i mirë; null = ky porcion nuk propozohet për këtë ushqim. Barazimi: radha e burimit. */
function rank(text: string, grams: number, { dense, fluid }: Kind): number | null {
  const unit = text.slice(2)
  if (fluid && SIZE.test(unit)) return null
  // Madhësia e paketës së vogël (V248): vetëm kur s'ka tjetër.
  if (/snack[- ]size|madhësi e vogël/.test(unit)) return 8
  if (isCup(unit)) return dense ? null : 6
  // Lugët rrinë me filxhanin: burimi e vë të parën atë që përdoret (salcat me lugë gjelle, erëzat me lugë çaji).
  if (isSpoon(text)) return dense ? 4 : 6
  if (/^slice/.test(unit)) return grams < 10 && !dense ? 7 : 2
  if (grams < CRUMB_G) return null
  if (grams < SMALL_G) return 7
  if (/^medium/.test(unit)) return 0
  if (/^large/.test(unit)) return 1
  if (/^(small|extra)/.test(unit)) return 3
  if (/^(serving|container)/.test(unit)) return 5
  if (/^(envelope|packet|scoop)/.test(unit)) return 2
  // Copa pa emër të njohur: te ushqimet e dendura luga vjen para saj (gjalpi: 1 lugë, jo 1 shkop 76 g).
  return dense ? 4.5 : 2
}

export function commonPortion(food: CatalogFood, language: Language = 'en'): Portion {
  const dense = food.kcal > DENSE_KCAL
  const kind = { dense, fluid: food.portions.some((item) => FLUID.test(item.label)) }
  const fits = (grams: number) => grams > 0 && grams <= MAX_PORTION_G && (food.kcal * grams) / 100 <= MAX_PORTION_KCAL
  // Pjata shqiptare (V65): porcioni është i recetës, me etiketën në gjuhën e kërkuar ("1 copë" / "1 piece").
  if (food.dish && food.portions[0]) return { label: food.dish.portion[language], grams: food.portions[0].grams }
  // Etiketa shqipe e Adminit është zgjedhje e përdoruesit: fiton mbi listën me dorë dhe mbi radhën tonë.
  if (language === 'sq') {
    const chosen = food.portions.find((item) => item.labelSq?.trim() && fits(item.grams) && !(dense && (isCup(item.labelSq) || isCup(item.label.toLowerCase()))))
    if (chosen) return { label: chosen.labelSq!.trim(), grams: chosen.grams }
  }
  const hand = BY_HAND[food.id]
  if (hand && fits(hand[0])) return { label: language === 'sq' ? hand[1] : hand[2], grams: hand[0] }
  let best: (Portion & { rank: number }) | null = null
  for (const item of food.portions) {
    const candidate = scored(item, language, kind)
    if (candidate && fits(candidate.grams) && (!best || candidate.rank < best.rank)) best = candidate
  }
  if (NUTS.test(food.nameEn) && dense && !(best && best.rank === 4) && fits(HANDFUL[0])) return { label: language === 'sq' ? HANDFUL[1] : HANDFUL[2], grams: HANDFUL[0] }
  if (best) return { label: best.label, grams: best.grams }
  const cup = dense ? food.portions.find((item) => /^1 cup/i.test(item.label) && item.grams <= LIGHT_CUP_G && fits(item.grams)) : undefined
  if (cup) return { label: language === 'sq' ? '1 porcion' : '1 serving', grams: cup.grams }
  // Copa pa emër shqip ("1 medium waffle"): gramët e saj pa etiketë, të njëjtat si anglisht.
  if (dense && language === 'sq') return { label: null, grams: commonPortion(food, 'en').grams }
  if (dense && food.portions.some((item) => item.grams < CRUMB_G && isPiece(bare(item.label)))) return { label: null, grams: SNACK_G }
  // Pa porcion: 100 g, dhe më pak kur edhe 100 g kalojnë kufirin (vaji, dhjami).
  return { label: null, grams: fits(100) ? 100 : Math.floor((MAX_PORTION_KCAL * 100) / food.kcal / 5) * 5 }
}

function scored(item: CatalogPortion, language: Language, kind: Kind): (Portion & { rank: number }) | null {
  const text = bare(item.label)
  if (!text) return null
  const score = rank(text, item.grams, kind)
  const label = language === 'en' ? text : portionSq(text)
  return score === null || !label ? null : { label, grams: item.grams, rank: score }
}
