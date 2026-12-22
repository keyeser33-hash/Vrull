import { commonPortion, normalize } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import type { MealKey } from './meals'
import type { Macros } from './targets'

// Leximi i tekstit të lirë pa AI (V177, SPEC §0.3y): "2 vezë, 200 g kos dhe 1 gotë qumësht në mëngjes" bëhet
// rreshta me ushqimin, gramët dhe vaktin, në telefon dhe pa internet. Njeh ushqimet e përdoruesit, Listën e
// Vrullit, ujin dhe suplementet; shqip dhe anglisht, me ose pa diakritika. Çfarë nuk njeh e kthen me fjalët e
// përdoruesit, kurrë me një hamendje. Logjikë e pastër: pa bazë, pa orë dhe pa UI.

/** Një ushqim i përdoruesit (plani, të përdorurat): emri si e sheh, porcioni dhe sasia e herës së fundit. */
export interface KnownText {
  ref: string
  name: string
  per100: Macros
  /** "1 fetë" · 32 g; null pa porcion. */
  portion: { label: string; grams: number } | null
  lastGrams?: number | null
}

export interface FreeTextContext {
  language: 'sq' | 'en'
  known: readonly KnownText[]
  /** Ushqimet e zakonshme të Listës së Vrullit. */
  catalog: readonly CatalogFood[]
  supplements: readonly { ref: string; name: string }[]
  /** "Vaktet e mia" (V178): vaktet e ruajtura me emër. */
  ownMeals?: readonly { ref: string; name: string }[]
  /** Vaktet e ditës me emrin që sheh përdoruesi. */
  meals: readonly { key: MealKey; name: string }[]
}

export interface TextFood {
  /** Fjalët e përdoruesit për këtë rresht. */
  said: string
  food: { kind: 'known'; ref: string } | { kind: 'catalog'; food: CatalogFood }
  name: string
  per100: Macros
  /** null: sasia u tha në një mënyrë që nuk kthehet në gramë; ekrani e pyet me `options`. */
  grams: number | null
  /** Porcioni me fjalë ("2 feta"); bosh kur sasia u tha me gramë. */
  portion: string
  /** Gramët dalin nga një porcion i zakonshëm, jo nga fjalët e përdoruesit. */
  estimated: boolean
  options: { label: string; grams: number }[]
  meal: MealKey | null
  day: 0 | -1
}

export interface TextLog {
  foods: TextFood[]
  water: { ml: number; day: 0 | -1 }[]
  supplements: { ref: string; amount: number; meal: MealKey | null; day: 0 | -1 }[]
  ownMeals: { ref: string; count: number; meal: MealKey | null; day: 0 | -1 }[]
  /** Pjesët që nuk u njohën, me fjalët e përdoruesit. */
  notUnderstood: string[]
}

const NUMBERS: Record<string, number> = {
  nje: 1, dy: 2, tri: 3, tre: 3, kater: 4, pese: 5, gjashte: 6, shtate: 7, tete: 8, nente: 9, dhjete: 10,
  one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  gjysme: 0.5, gjysem: 0.5, half: 0.5, cerek: 0.25, quarter: 0.25,
}
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }

/** Njësitë e peshës dhe të vëllimit, në gramë ose mililitra. */
const MEASURES: Record<string, { factor: number; liquid: boolean }> = {
  g: { factor: 1, liquid: false }, gr: { factor: 1, liquid: false }, gram: { factor: 1, liquid: false }, grame: { factor: 1, liquid: false }, grams: { factor: 1, liquid: false },
  kg: { factor: 1000, liquid: false }, kile: { factor: 1000, liquid: false }, kilogram: { factor: 1000, liquid: false },
  ml: { factor: 1, liquid: true }, mililiter: { factor: 1, liquid: true }, cl: { factor: 10, liquid: true }, dl: { factor: 100, liquid: true },
  l: { factor: 1000, liquid: true }, liter: { factor: 1000, liquid: true }, litra: { factor: 1000, liquid: true }, litri: { factor: 1000, liquid: true }, litre: { factor: 1000, liquid: true }, litres: { factor: 1000, liquid: true }, liters: { factor: 1000, liquid: true },
}

/**
 * Enët dhe copat: fjalët që i thonë, fjalët anglisht të etiketave të Listës ("1 slice") dhe gramët kur ushqimi
 * s'e ka këtë porcion (null: pa vlerë të përgjithshme, sepse një "copë" varet nga ushqimi).
 */
interface Unit {
  words: string[]
  labels: string[]
  grams: number | null
}
const UNITS: Unit[] = [
  { words: ['luge caji', 'luge kafeje', 'teaspoon', 'teaspoons', 'tsp'], labels: ['tsp', 'teaspoon'], grams: 5 },
  { words: ['luge gjelle', 'luge supe', 'luge', 'lugë', 'tablespoon', 'tablespoons', 'tbsp', 'spoon', 'spoons'], labels: ['tbsp', 'tablespoon'], grams: 15 },
  { words: ['gote', 'gota', 'glass', 'glasses'], labels: ['glass', 'cup'], grams: 250 },
  { words: ['filxhan', 'filxhane', 'filxhana', 'cup', 'cups', 'mug', 'mugs'], labels: ['cup'], grams: 200 },
  { words: ['fete', 'feta', 'slice', 'slices'], labels: ['slice'], grams: null },
  { words: ['grusht', 'grushte', 'grushta', 'handful', 'handfuls'], labels: ['handful'], grams: 30 },
  { words: ['pjate', 'pjata', 'plate', 'plates'], labels: ['plate'], grams: null },
  { words: ['tas', 'tase', 'bowl', 'bowls'], labels: ['bowl'], grams: null },
  { words: ['porcion', 'porcione', 'racion', 'serving', 'servings', 'portion', 'portions'], labels: ['serving', 'plate', 'bowl'], grams: null },
  { words: ['kuti', 'kavanoz', 'kanace', 'can', 'cans', 'container', 'containers', 'pot', 'pots'], labels: ['can', 'container', 'package'], grams: null },
  { words: ['cope', 'copa', 'kokerr', 'kokrra', 'piece', 'pieces', 'pcs'], labels: ['piece', 'medium', 'large'], grams: null },
]

const LIQUID_GLASS_ML = 250
const FILLER = new Set(['e', 'i', 'te', 'se', 'rreth', 'nja', 'afro', 'pak', 'ca', 'disa', 'me', 'of', 'the', 'some', 'about', 'my', 'with', 'at', 'in', 'on', 'for'])
const VERBS = new Set(['hengra', 'hengrem', 'ate', 'piva', 'drank', 'mora', 'pata', 'had', 'kam', 'ngrene', 'pire', 'have', 'eaten', 'une', 'we', 'pastaj', 'then', 'edhe', 'also'])
const SUFFIXES = new Set(['', 'a', 'e', 'i', 'u', 't', 'n', 's', 'et', 'at', 'it', 'ut', 'en', 'in', 'un', 'es', 'ave', 'eve', 've', 'ra', 'rat', 'te', 'ish', 'esh', 'je', 'eje'])
const NEW_MEAL = /^(ne|per|at|for|in)$/
/** "Sanduiçin tim" është "Sanduiçi im". */
const MINE = new Set(['im', 'ime', 'tim', 'time', 'mi', 'mia', 'my'])

/** Fjala e tekstit është e njëjta me atë të emrit, me mbaresat e shqipes ("vezët", "bukën", "mollës"). */
export function sameWord(said: string, name: string): boolean {
  if (said === name) return true
  if (said.length < 3 || name.length < 3) return false
  const stem = (word: string) => (/[aeiou]$/.test(word) ? word.slice(0, -1) : word)
  const root = stem(name)
  if (root.length >= 3 && said.startsWith(root) && SUFFIXES.has(said.slice(root.length))) return true
  const own = stem(said)
  // Shumësi anglisht dhe njëjësi i thënë kur emri është në shumës ("egg" / "eggs", "domate" / "domatet").
  return own.length >= 3 && name.startsWith(own) && SUFFIXES.has(name.slice(own.length))
}

/**
 * Si i thonë njerëzit ushqimet e përditshme kur Lista i ka me një emër tjetër ose me disa: fjalët → ID e Listës.
 * null: fjala është tepër e përgjithshme ("peshk"), ndaj nuk zgjidhet një ushqim me hamendje. Prova kontrollon që
 * çdo ID gjendet te të zakonshmet.
 */
export const EVERYDAY: [phrases: string[], id: string | null][] = [
  [['pule', 'mish pule', 'gjoks pule', 'pule e pjekur', 'chicken', 'chicken breast'], 'usda-fdc-171477'],
  [['mish i bluar', 'mish i grire', 'mish vici i bluar', 'mish vici i grire', 'mish gjedhi i bluar', 'ground beef', 'minced beef', 'mince'], 'usda-fdc-171793'],
  [['ton', 'ton i konservuar', 'tuna'], 'usda-fdc-334194'],
  [['makarona', 'makaronat', 'spageti', 'pasta', 'spaghetti'], 'usda-fdc-169737'],
  [['fasule', 'fasulet'], 'vrull-dish-fasule'],
  [['tost', 'toast', 'buke e thekur'], 'usda-fdc-174925'],
  [['kos i kulluar', 'greek yoghurt', 'greek yogurt'], 'usda-fdc-2259794'],
  [['kafe', 'kafe turke', 'kafe ekspres', 'ekspres', 'espresso', 'coffee'], 'usda-fdc-171891'],
  [['koka kola', 'coca cola', 'cola', 'coke'], 'usda-fdc-174852'],
  [['koka kola zero', 'coca cola zero', 'coke zero', 'diet coke'], 'usda-fdc-175099'],
  [['proshute', 'ham'], 'usda-fdc-173864'],
  [['peshk', 'fish', 'mish', 'meat', 'salce', 'sauce', 'lenge', 'supe', 'soup'], null],
]

interface Candidate {
  food: TextFood['food']
  name: string
  per100: Macros
  words: string[]
  /** Fjalët e kokës së emrit, para presjes ose kllapës: sa më pak mbeten pa u thënë, aq më i saktë. */
  head: string[]
  rank: number
  known: KnownText | null
  portions: { label: string; grams: number }[]
  /** Pihet: "2 kafe" janë dy filxhanë, ndërsa "2 qofte" nuk janë dy pjata. */
  drink?: boolean
}

const words = (phrase: string) => normalize(phrase).split(' ').filter((word) => word && !FILLER.has(word))
const EVERYDAY_WORDS = EVERYDAY.flatMap(([phrases, id]) => phrases.map((phrase) => ({ words: words(phrase), id })))

/** Emri i përditshëm që ka po këto fjalë, në çfarëdo radhe; undefined kur nuk është te lista. */
const everyday = (said: readonly string[]) => EVERYDAY_WORDS.find((entry) => entry.words.length === said.length && said.every((word) => entry.words.some((own) => sameWord(word, own))))

const headOf = (name: string) =>
  normalize(name.split(/[,(]/)[0])
    .split(' ')
    .filter((word) => word && !FILLER.has(word) && !/^\d+$/.test(word))

const DRINKS = /^(beverages|coffee|tea|wine|liquor|sport and energy|fermented milk)/i

function candidates(context: FreeTextContext): Candidate[] {
  const known = context.known.map((item, index): Candidate => ({
    food: { kind: 'known', ref: item.ref },
    name: item.name,
    per100: item.per100,
    words: normalize(item.name).split(' '),
    head: headOf(item.name),
    rank: index - 10_000,
    known: item,
    portions: item.portion ? [item.portion] : [],
  }))
  const catalog = context.catalog.map((food): Candidate => {
    const own = context.language === 'sq' && food.nameSq ? food.nameSq : food.nameEn
    return {
      food: { kind: 'catalog', food },
      name: own,
      per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
      words: normalize(food.nameSq ? `${food.nameSq} ${food.nameEn}` : food.nameEn).split(' '),
      head: headOf(own),
      // I pagatuar vetëm kur thuhet: "200 g oriz" në ditar është orizi në pjatë.
      rank: (food.commonRank ?? 5000) + (/pagatuar/i.test(food.nameSq ?? '') ? 3000 : 0),
      known: null,
      portions: food.portions,
      drink: DRINKS.test(food.group),
    }
  })
  return [...known, ...catalog]
}

/**
 * Ushqimi që i përmban të gjitha fjalët e thëna; pa një të tillë null. Radha: fjalët e thëna janë te koka e emrit
 * ("oriz" është "Oriz i bardhë, i zier", jo "Sutlliash (puding orizi)"), pastaj sa pak fjalë të kokës mbeten pa u
 * thënë (ushqimi i përdoruesit falet për një), pastaj radha.
 */
function bestFood(words: readonly string[], list: readonly Candidate[]): Candidate | null {
  if (words.length === 0) return null
  // Emri i përditshëm para kërkimit, por pas ushqimit të përdoruesit me po këto fjalë.
  const usual = everyday(words)
  if (usual) {
    const own = list.find((item) => item.known && item.head.length <= words.length + 1 && words.every((word) => item.head.some((other) => sameWord(word, other))))
    return own ?? list.find((item) => item.food.kind === 'catalog' && item.food.food.id === usual.id) ?? null
  }
  let best: { item: Candidate; outside: number; missing: number } | null = null
  for (const item of list) {
    if (!words.every((word) => item.words.some((own) => sameWord(word, own)))) continue
    const outside = words.filter((word) => !item.head.some((own) => sameWord(word, own))).length
    const missing = Math.max(0, item.head.filter((own) => !words.some((word) => sameWord(word, own))).length - (item.known ? 1 : 0))
    if (!best || outside < best.outside || (outside === best.outside && (missing < best.missing || (missing === best.missing && item.rank < best.item.rank)))) best = { item, outside, missing }
  }
  return best?.item ?? null
}

interface Quantity {
  count: number | null
  measure: { factor: number; liquid: boolean } | null
  unit: Unit | null
  /** Fjalët e porcionit si u thanë ("2 feta"). */
  phrase: string
  rest: string[]
}

const number = (word: string): number | null => {
  if (/^\d+([.,]\d+)?$/.test(word)) return Number(word.replace(',', '.'))
  const fraction = /^(\d+)\/(\d+)$/.exec(word)
  if (fraction && Number(fraction[2]) > 0) return Number(fraction[1]) / Number(fraction[2])
  if (word in FRACTIONS) return FRACTIONS[word]
  return NUMBERS[normalize(word)] ?? null
}

/** Copat e një pjese: numrat ndahen nga njësia e ngjitur ("200g" → "200", "g"), pikësimi hiqet. */
const tokens = (part: string) =>
  part
    .replace(/(\d)\s*([½¼¾⅓⅔])/g, '$1 $2')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}½¼¾⅓⅔]+|[^\p{L}\p{N}½¼¾⅓⅔]+$/gu, ''))
    .filter(Boolean)

const unitOf = (words: readonly string[], at: number): { unit: Unit; length: number } | null => {
  const two = `${normalize(words[at] ?? '')} ${normalize(words[at + 1] ?? '')}`
  for (const unit of UNITS) if (unit.words.includes(two)) return { unit, length: 2 }
  const one = normalize(words[at] ?? '')
  for (const unit of UNITS) if (unit.words.includes(one)) return { unit, length: 1 }
  return null
}

function readQuantity(part: string): Quantity {
  const words = tokens(part).filter((word) => !VERBS.has(normalize(word)))
  const said: string[] = []
  let count: number | null = null
  let measure: Quantity['measure'] = null
  let unit: Unit | null = null
  const rest: string[] = []
  for (let index = 0; index < words.length; index++) {
    const word = words[index]
    // "një e gjysmë" dhe "një fetë e gjysmë": gjysma shtohet te sasia.
    if (normalize(word) === 'e' && count !== null && measure === null && normalize(words[index + 1] ?? '') === 'gjysme') {
      count += 0.5
      said.push(word, words[index + 1])
      index += 1
      continue
    }
    const value: number | null = count === null || (said.length > 0 && word in FRACTIONS) ? number(word) : null
    if (value !== null && measure === null && unit === null) {
      count = (count ?? 0) + value
      said.push(word)
      continue
    }
    if (count !== null && measure === null && unit === null && MEASURES[normalize(word)]) {
      measure = MEASURES[normalize(word)]
      said.push(word)
      continue
    }
    if (measure === null && unit === null) {
      const found = unitOf(words, index)
      // "feta" pa numër dhe pa fjalë tjetër është djathi, jo një fetë.
      if (found && (count !== null || words.length > found.length)) {
        const alone = count === null && normalize(word) === 'feta'
        if (!alone) {
          unit = found.unit
          said.push(...words.slice(index, index + found.length))
          index += found.length - 1
          continue
        }
      }
    }
    rest.push(word)
  }
  return { count, measure, unit, phrase: said.join(' '), rest: rest.map(normalize).filter((word) => word && !FILLER.has(word)) }
}

/** Gramët e një njësie për ushqimin: porcioni i tij me atë emër, përndryshe vlera e përgjithshme e enës. */
function unitGrams(unit: Unit, item: Candidate): { grams: number; estimated: boolean } | null {
  for (const label of unit.labels) {
    const own = item.portions.find((portion) => new RegExp(`^1 (${label})s?\\b`, 'i').test(portion.label))
    if (own) return { grams: own.grams, estimated: false }
  }
  if (item.known?.portion && unit.words.some((word) => normalize(item.known!.portion!.label).split(' ').some((own) => sameWord(word, own)))) return { grams: item.known.portion.grams, estimated: false }
  return unit.grams === null ? null : { grams: unit.grams, estimated: true }
}

/** Porcioni është një pjatë, tas, gotë ose filxhan i tërë, jo një copë që numërohet. */
const isWhole = (label: string) => /^1 (pjatë|tas|porcion|gotë|filxhan|plate|bowl|serving|glass|cup)(?=[\s,]|$)/i.test(label)

const round = (grams: number) => Math.max(1, Math.round(grams))

function amount(quantity: Quantity, item: Candidate, language: 'sq' | 'en'): Pick<TextFood, 'grams' | 'portion' | 'estimated' | 'options'> {
  const usual = item.food.kind === 'catalog' ? commonPortion(item.food.food, language) : (item.known?.portion ?? { label: null, grams: 100 })
  const count = quantity.count ?? 1
  // Porcioni mund të jetë disa copa ose një pjesë ("1 porcion (10 qershi)", "gjysmë avokadoje"): një numër i thënë ka të
  // bëjë me copën, dhe fjala "porcion" me të gjithë.
  const pieces = Number(/\((\d+) /.exec(usual.label ?? '')?.[1] ?? 0)
  const one = usual.grams / (pieces || (usual.label ? (readQuantity(usual.label).count ?? 1) : 1))
  const whole = usual.label !== null && !pieces && isWhole(usual.label)
  if (quantity.measure) return { grams: round(count * quantity.measure.factor), portion: '', estimated: false, options: [] }
  if (quantity.unit) {
    const found = unitGrams(quantity.unit, item)
    if (found) return { grams: round(count * found.grams), portion: quantity.phrase, estimated: found.estimated, options: [] }
    if (quantity.unit.words.includes('porcion') && usual.label) return { grams: round(count * usual.grams), portion: quantity.phrase, estimated: false, options: [] }
    // "3 copë petulla": copa është vetë porcioni i ushqimit, kur ai nuk është një pjatë e tërë.
    if (quantity.unit.words.includes('cope') && usual.label && !whole) return { grams: round(count * one), portion: quantity.phrase, estimated: false, options: [] }
  } else if (quantity.count === null) {
    // Pa sasi: si herën e fundit, ose porcioni i zakonshëm.
    if (item.known?.lastGrams) return { grams: round(item.known.lastGrams), portion: '', estimated: true, options: [] }
    if (usual.label) return { grams: round(usual.grams), portion: usual.label, estimated: true, options: [] }
  } else if (usual.label && (count <= 1 || item.drink || !whole)) {
    // "2 qofte" nuk janë dy pjata: me porcion pjate vlen vetëm një.
    return { grams: round(count * one), portion: quantity.phrase, estimated: whole, options: [] }
  }
  // Sasia nuk kthehet në gramë: pyetet, pa hamendje.
  const choices = [...(usual.label ? [{ label: usual.label, grams: round(usual.grams) }] : []), ...[100, 150, 200].map((grams) => ({ label: '', grams }))]
  return { grams: null, portion: quantity.phrase, estimated: false, options: choices.filter((option, index) => choices.findIndex((other) => other.grams === option.grams) === index).slice(0, 4) }
}

const MEAL_WORDS: { words: string[]; keys: MealKey[] }[] = [
  { words: ['para gjumit', 'before bed', 'bedtime'], keys: ['bedtime'] },
  { words: ['para stervitjes', 'pre workout', 'before training'], keys: ['pre_workout'] },
  { words: ['pas stervitjes', 'post workout', 'after training'], keys: ['post_workout'] },
  { words: ['mengjes', 'mengjesi', 'mengjesin', 'breakfast'], keys: ['breakfast_1', 'breakfast_2'] },
  { words: ['dreke', 'dreka', 'dreken', 'lunch'], keys: ['lunch'] },
  { words: ['darke', 'darka', 'darken', 'dinner'], keys: ['dinner'] },
  { words: ['zemer', 'snack'], keys: ['snack_am', 'snack_pm'] },
]
const YESTERDAY = ['dje', 'mbreme', 'yesterday']

/** Vakti i thënë në këtë pjesë dhe pjesa pa fjalët e tij. */
function mealIn(part: string, context: FreeTextContext): { meal: MealKey | null; text: string } {
  const words = part.split(/\s+/)
  const plain = words.map(normalize)
  for (const entry of MEAL_WORDS) {
    for (const phrase of entry.words) {
      const target = phrase.split(' ')
      const at = plain.findIndex((_, index) => target.every((word, offset) => plain[index + offset] === word))
      if (at < 0) continue
      const meal = entry.keys.find((key) => context.meals.some((slot) => slot.key === key))
      if (!meal) continue
      const from = at > 0 && NEW_MEAL.test(plain[at - 1]) ? at - 1 : at
      return { meal, text: [...words.slice(0, from), ...words.slice(at + target.length)].join(' ') }
    }
  }
  return { meal: null, text: part }
}

/** Pjesët e tekstit: rreshtat, presjet (jo ato të numrave dhjetorë), "dhe", "and", "plus". */
const partsOf = (text: string) =>
  text
    .split(/\n|;|\+|&|•|,(?!\d)|(?<!\d),|\.(?=\s|$)|\s(?:dhe|and|plus)\s/i)
    .map((part) => part.trim())
    .filter(Boolean)

/** Sa sasi me shifra ka teksti dhe ku; "3x8" dhe "2%" nuk janë sasi. */
const quantityAt = (list: readonly string[]) => list.flatMap((word, index) => (/^\d+([.,/]\d+)?\p{L}{0,3}$/u.test(word) && !/\dx/i.test(word) ? [index] : []))

/**
 * "3 vezë 2 feta bukë" dhe "vezë 3 bukë 2 feta": disa sasi pa ndarës janë disa ushqime. Kur teksti nis me sasi, çdo
 * sasi nis një pjesë; përndryshe pjesa mbaron pas sasisë dhe njësisë së saj.
 */
function splitAtQuantities(part: string): string[] {
  const list = part.split(/\s+/)
  const at = quantityAt(list)
  if (at.length < 2) return [part]
  const cuts = at[0] === 0 ? at.slice(1) : at.slice(0, -1).map((index) => index + 1 + (MEASURES[normalize(list[index + 1] ?? '')] ? 1 : (unitOf(list, index + 1)?.length ?? 0)))
  return [0, ...cuts].map((from, index, all) => list.slice(from, all[index + 1]).join(' ')).filter(Boolean)
}

/** "me" ndan pjesën menjëherë kur sasia nuk është në krye ose kur ka disa: "gjoks pule 200 g me oriz 150 g". */
function splitAtWith(part: string): string[] {
  const at = quantityAt(part.split(/\s+/))
  return at.length > 1 || (at.length === 1 && at[0] > 0) ? part.split(/\s(?:me|with)\s/i) : [part]
}

const isWater = (words: readonly string[]) => words.length > 0 && words.every((word) => ['uje', 'uji', 'ujin', 'water'].includes(word))

export function readFreeText(text: string, context: FreeTextContext): TextLog {
  const log: TextLog = { foods: [], water: [], supplements: [], ownMeals: [], notUnderstood: [] }
  // Një pyetje i takon AI-së ("sa proteina më kanë mbetur?").
  if (text.includes('?')) return { ...log, notUnderstood: [text.trim()] }
  const list = candidates(context)
  let meal: MealKey | null = null
  let day: 0 | -1 = 0
  const ownNames = (context.ownMeals ?? []).map((own) => ({ ref: own.ref, words: words(own.name).filter((word) => !MINE.has(word)) })).filter((own) => own.words.length > 0)
  /** Vakti i ruajtur me emrin e tij të plotë; një fjalë e vetme e emrit ("kos") është ushqimi. */
  const addOwn = ({ rest, count, measure }: Quantity): boolean => {
    const said = rest.filter((word) => !MINE.has(word))
    const own = measure ? undefined : ownNames.find((item) => item.words.length === said.length && item.words.every((word) => said.some((other) => sameWord(other, word))))
    if (!own) return false
    log.ownMeals.push({ ref: own.ref, count: count ?? 1, meal, day })
    return true
  }
  const add = (part: string): boolean => {
    const amountSaid = readQuantity(part)
    const { rest } = amountSaid
    if (rest.length === 0) return false
    if (addOwn(amountSaid)) return true
    if (isWater(rest)) {
      const ml = amountSaid.measure ? (amountSaid.count ?? 1) * amountSaid.measure.factor : (amountSaid.count ?? 1) * (amountSaid.unit?.grams ?? LIQUID_GLASS_ML)
      log.water.push({ ml: Math.round(ml), day })
      return true
    }
    const supplement = context.supplements.find((item) => rest.every((word) => normalize(item.name).split(' ').some((own) => sameWord(word, own))))
    if (supplement && !amountSaid.measure) {
      log.supplements.push({ ref: supplement.ref, amount: amountSaid.count ?? 1, meal, day })
      return true
    }
    const item = bestFood(rest, list)
    if (!item) return false
    log.foods.push({ said: part, food: item.food, name: item.name, per100: item.per100, ...amount(amountSaid, item, context.language), meal, day })
    return true
  }
  for (const raw of partsOf(text)) {
    const words = raw.split(/\s+/).filter((word) => {
      const past = YESTERDAY.includes(normalize(word))
      if (past) day = -1
      return !past
    })
    // "Dreka e punës" është emri i një vakti të ruajtur, jo dreka.
    if (addOwn(readQuantity(words.join(' ')))) continue
    const found = mealIn(words.join(' '), context)
    if (found.meal) meal = found.meal
    // "Bench 60 kg × 10" dhe "3x8" janë sete: mbeten të tëra për AI-në, pa u ndarë te sasitë.
    if (/\d\s*(kg|lb)?\s*[x×]\s*\d/i.test(found.text)) {
      log.notUnderstood.push(raw)
      continue
    }
    for (const part of splitAtWith(found.text.replace(/^[\s:,-]+|[\s:,-]+$/g, '')).flatMap(splitAtQuantities)) {
      const said = readQuantity(part)
      if (said.rest.length === 0 && said.count === null) continue
      if (add(part)) continue
      // "2 feta bukë me gjalpë": pa një ushqim me të gjitha fjalët, secila anë e "me" lexohet vetëm.
      const sides = part.split(/\s(?:me|with)\s/i).map((side) => side.trim()).filter(Boolean)
      if (sides.length < 2) log.notUnderstood.push(part)
      else for (const side of sides) if (!add(side)) log.notUnderstood.push(side)
    }
  }
  return log
}

/**
 * Përgjigjja te "Sa {ushqim} hëngre?" kur është vetëm një sasi: "150 g", "150" ose "2 feta" sipas porcioneve që u
 * ofruan. null: përgjigjja thotë diçka tjetër dhe lexohet si një mesazh i ri.
 */
export function answerGrams(answer: string, options: readonly { label: string; grams: number }[]): { grams: number; portion: string } | null {
  const said = readQuantity(answer)
  if (said.rest.length > 0 || said.count === null || said.count <= 0) return null
  if (said.measure) return { grams: round(said.count * said.measure.factor), portion: '' }
  const own = options.flatMap((option) => {
    const parsed = readQuantity(option.label)
    return parsed.count && parsed.unit === said.unit && parsed.rest.length === 0 && option.label ? [option.grams / parsed.count] : []
  })
  if (own.length > 0) return { grams: round(said.count * own[0]), portion: said.phrase }
  // Një numër i thatë është gramë, jo copë: "150". Nën 10 nuk është as njëra, as tjetra.
  return said.unit === null && said.count >= 10 ? { grams: round(said.count), portion: '' } : null
}
