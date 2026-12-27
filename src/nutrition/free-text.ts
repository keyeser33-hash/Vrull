import { everyday, WHEY_ID } from '@/catalog/everyday'
import { commonPortion } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { FILLER, normalize, sameWord, words } from '@/catalog/words'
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
  /** Ushqimi i Listës që ky është (kopje ose plan), edhe me emër tjetër: porcionet për madhësinë merren prej tij. */
  catalogId?: string | null
  /** Vlen vetëm me emrin e plotë: një ushqim jashtë atyre që i shkojnë AI-së nuk zë vendin e "pulë" a "kafe" (V206). */
  whole?: boolean
}

export interface FreeTextContext {
  language: 'sq' | 'en'
  known: readonly KnownText[]
  /** Ushqimet e zakonshme të Listës së Vrullit. */
  catalog: readonly CatalogFood[]
  /** `doseGrams`: doza në gramë kur dihet ("5 g"), që "10 g kreatinë" të jetë dy doza. `scoopsPerDose`: sa lugë matëse ka doza. */
  supplements: readonly { ref: string; name: string; doseGrams?: number | null; scoopsPerDose?: number | null }[]
  /** "Vaktet e mia" (V178): vaktet e ruajtura me emër. */
  ownMeals?: readonly { ref: string; name: string }[]
  /** Vaktet e ditës me emrin që sheh përdoruesi. */
  meals: readonly { key: MealKey; name: string }[]
  /** Orët e suplementeve që nuk janë vakt i ditës (V198): "whey para gjumit". */
  supplementHours?: readonly MealKey[]
  /** Ora e tanishme (0–23): vlen vetëm për "snack". */
  clock?: { hour: number }
  /** Përbërësit e një gatimi (V259b): peshohen të pagatuar, ndaj "oriz" është i pagatuari, përveç kur thuhet i gatuar. */
  ingredients?: boolean
}

export { EVERYDAY } from '@/catalog/everyday'
export { sameWord }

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
  mg: { factor: 0.001, liquid: false }, g: { factor: 1, liquid: false }, gr: { factor: 1, liquid: false }, gram: { factor: 1, liquid: false }, grame: { factor: 1, liquid: false }, grams: { factor: 1, liquid: false },
  kg: { factor: 1000, liquid: false }, kile: { factor: 1000, liquid: false }, kilo: { factor: 1000, liquid: false }, kila: { factor: 1000, liquid: false }, kilogram: { factor: 1000, liquid: false }, kilograme: { factor: 1000, liquid: false },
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
/** Luga matëse e pluhurave (V206). */
const SCOOP: Unit = { words: ['luge matese', 'luge mates', 'scoop', 'scoops', 'mates', 'matese', 'matesa'], labels: ['scoop'], grams: null }
/** "Lugë" e thatë: lugë gjelle te ushqimet, dhe luga matëse te pluhurat. */
const SPOON: Unit = { words: ['luge', 'spoon', 'spoons'], labels: ['tbsp', 'tablespoon'], grams: 15 }
const TABLESPOON: Unit = { words: ['luge gjelle', 'luge supe', 'tablespoon', 'tablespoons', 'tbsp'], labels: ['tbsp', 'tablespoon'], grams: 15 }
const TEASPOON: Unit = { words: ['luge caji', 'luge kafeje', 'teaspoon', 'teaspoons', 'tsp'], labels: ['tsp', 'teaspoon'], grams: 5 }
/** Gota: 250 ml, veç kur ushqimi e ka tjetër ose është verë a pije e fortë (V248). */
const GLASS: Unit = { words: ['gote', 'gota', 'glass', 'glasses'], labels: ['glass', 'cup'], grams: 250 }
const UNITS: Unit[] = [
  SCOOP,
  TEASPOON,
  TABLESPOON,
  SPOON,
  GLASS,
  // Uji dhe birra e madhe; Lista i ka kanaçet, jo shishet.
  { words: ['shishe', 'shishja', 'shisheje', 'bottle', 'bottles'], labels: ['bottle'], grams: 500 },
  { words: ['pint', 'pints'], labels: ['pint'], grams: 568 },
  { words: ['filxhan', 'filxhane', 'filxhana', 'filxhani', 'filxhanit', 'cup', 'cups', 'mug', 'mugs'], labels: ['cup'], grams: 200 },
  { words: ['fete', 'feta', 'slice', 'slices'], labels: ['slice'], grams: null },
  { words: ['grusht', 'grushte', 'grushta', 'grushti', 'grushtit', 'dore', 'duar', 'handful', 'handfuls'], labels: ['handful'], grams: 30 },
  { words: ['pjate', 'pjata', 'plate', 'plates'], labels: ['plate'], grams: null },
  { words: ['tas', 'tase', 'tasi', 'tasit', 'bowl', 'bowls'], labels: ['bowl'], grams: null },
  { words: ['porcion', 'porcione', 'porcioni', 'porcionit', 'racion', 'racioni', 'racionit', 'serving', 'servings', 'portion', 'portions'], labels: ['serving', 'plate', 'bowl'], grams: null },
  { words: ['kuti', 'kutie', 'kavanoz', 'kanace', 'kanoce', 'konserve', 'can', 'cans', 'container', 'containers', 'pot', 'pots'], labels: ['can', 'container', 'package'], grams: null },
  { words: ['cope', 'copa', 'kokerr', 'kokrra', 'piece', 'pieces', 'pcs'], labels: ['piece', 'medium', 'large'], grams: null },
]

const LIQUID_GLASS_ML = 250
/**
 * Foljet e ngrënies dhe të pirjes: me to teksti është fjali për kutinë, jo emër për kërkimin. "Pite", "pate" dhe "pine"
 * mbeten jashtë: janë ushqime (pite me mollë, pâté, pine nuts).
 */
const EATING = new Set([
  'ha', 'hengra', 'hengre', 'hengri', 'hengrem', 'hengret', 'hengren', 'ngrene', 'pi', 'piva', 'pive', 'piu', 'pime', 'pire', 'mora', 'morem', 'moret', 'moren', 'pata', 'patem', 'patet', 'paten',
  'ate', 'eaten', 'eating', 'drank', 'drunk', 'drinking', 'had', 'having',
])
/** Fjalët rreth ushqimit që nuk janë emri i tij: foljet e mësipërme, ndihmëset dhe lidhëzat. */
const VERBS = new Set([...EATING, 'kam', 'ke', 'ka', 'kemi', 'keni', 'kane', 'kisha', 'kishe', 'kishte', 'kishim', 'kishit', 'kishin', 'po', 'have', 'has', 'une', 'we', 'pastaj', 'then', 'edhe', 'also', 'i', 'just', 'vetem'])
/** Një mohim nuk është ushqim: "pa salcë" dhe "no rice" mbeten me fjalët e përdoruesit. */
const WITHOUT = new Set(['pa', 'jo', 'no', 'without'])
const NEW_MEAL = /^(ne|per|at|for|in)$/
/** Setet e stërvitjes i lexon AI-ja: "Bench 60 kg × 10", "3x8", "3 sete me 10". */
const SETS = /\d\s*(kg|lb)?\s*[x×]\s*\d|(^|\s)\d+\s*(sete?|seri|sets?|reps?|përsëritje|perseritje)(\s|$)/i
/** "Sanduiçin tim" është "Sanduiçi im". */
const MINE = new Set(['im', 'ime', 'tim', 'time', 'mi', 'mia', 'my'])

/** Madhësia e thënë (V206): zgjedh porcionin përkatës të Listës, dhe nuk e prish njohjen e emrit. */
export type Size = 'large' | 'medium' | 'small'
const SIZE_WORDS: Record<string, Size> = {
  madhe: 'large', madh: 'large', medhenj: 'large', medha: 'large', big: 'large', large: 'large',
  vogel: 'small', vogla: 'small', small: 'small',
  mesme: 'medium', mesatare: 'medium', mesatar: 'medium', medium: 'medium',
}
const sizeOf = (word: string): Size | undefined => SIZE_WORDS[normalize(word)]

interface Candidate {
  food: TextFood['food']
  name: string
  per100: Macros
  words: string[]
  /** Emri si shkruhet, në çdo gjuhë që ka: për pjatat me "me" dhe "with". */
  names: string[]
  /** Fjalët e kokës së emrit, para presjes ose kllapës: sa më pak mbeten pa u thënë, aq më i saktë. */
  head: string[]
  /** Koka e emrit në gjuhën tjetër: "chicken thighs" lexohet edhe kur app-i është në shqip. */
  otherHead?: string[]
  rank: number
  known: KnownText | null
  portions: { label: string; grams: number }[]
  /** Jashtë të zakonshmeve të Listës (V257): pa një fjalë të thënë, ose në një gjendje të pathënë, del pas tyre. */
  rare?: boolean
  /** Pihet: "2 kafe" janë dy filxhanë, ndërsa "2 qofte" nuk janë dy pjata. */
  drink?: boolean
  /** Po lexohen përbërës gatimi (V259b). */
  pot?: boolean
  /** Te përbërësit: i gatuar ose pjatë e përgatitur, ndaj pas të pagatuarit. */
  made?: boolean
}

/** Koka e emrit: para presjes ose kllapës; presja e një numri ("me 3,5% yndyrë") nuk e ndan. */
const headPart = (name: string) => name.split(/,(?!\d)|\(/)[0]

const headOf = (name: string) =>
  normalize(headPart(name))
    .split(' ')
    .filter((word) => word && !FILLER.has(word) && !/^\d+$/.test(word))

const DRINKS = /^(beverages|coffee|tea|wine|liquor|sport and energy|fermented milk)/i

/** I gatuar sipas emrit (pa theksa), shqip dhe anglisht; konservat peshohen siç janë. */
const COOKED_NAME = /(?:^| )(?:i|e|te) (?:zier|ziera|pjekur|pjekura|gatuar|gatuara|skuqur|skuqura|avulluar)(?: |$)|(?:^| )ne (?:skare|furre|tigan)(?: |$)|(?:^| )(?:cooked|boiled|roasted|baked|fried|grilled|braised|stewed|sauteed|broiled|steamed|microwaved)(?: |$)/
/** Fjala me të cilën përdoruesi thotë se e peshoi të gatuar. */
const COOKED_SAID = /^(zier|ziera|pjekur|pjekura|gatuar|gatuara|skuqur|skuqura|skare|furre|cooked|boiled|roasted|baked|fried|grilled|braised|stewed|steamed|sauteed)$/
const PREPARED = /mbushur|stuffed|gjelle|supe|soup|stew/

/** Një ushqim i gatuar ose një pjatë: jo ajo që hidhet e para në tenxhere. */
const isMade = (names: readonly string[]) =>
  names.some((name) => {
    const plain = normalize(name)
    return COOKED_NAME.test(plain) || PREPARED.test(plain) || headPart(name).split(WITH).slice(1).some((side) => !ATTRIBUTE.test(headOf(side)[0] ?? ''))
  })

/** Ku fjala e përditshme është e gatuar ose pjatë, në tenxhere hyn i pagatuari (V259b). */
const RAW: [phrases: string[], id: string][] = [
  [['pule', 'mish pule', 'gjoks pule', 'fileto pule', 'chicken', 'chicken breast', 'chicken fillet'], 'usda-fdc-2646170'],
  [['mish i bluar', 'mish i grire', 'mish vici i bluar', 'mish vici i grire', 'mish gjedhi i bluar', 'ground beef', 'minced beef', 'mince'], 'usda-fdc-2514744'],
  [['makarona', 'makaronat', 'spageti', 'pasta', 'spaghetti'], 'usda-fdc-169736'],
  [['fasule', 'fasulet', 'groshë', 'beans', 'white beans', 'navy beans'], 'usda-fdc-175202'],
  [['oriz', 'rice', 'white rice'], 'usda-fdc-2512381'],
  [['patate', 'patatet', 'potato', 'potatoes'], 'usda-fdc-170026'],
  [['spec', 'speca', 'pepper', 'peppers', 'bell pepper'], 'usda-fdc-170108'],
  [['thjerreza', 'lentils'], 'usda-fdc-172420'],
  [['qiqra', 'chickpeas'], 'usda-fdc-173756'],
  [['steak', 'beef steak', 'sirloin steak'], 'usda-fdc-2727574'],
  [['shrimp', 'prawns', 'karkaleca', 'karkaleca deti'], 'usda-fdc-2684443'],
  [['gjel deti', 'mish gjeli deti', 'gjoks gjeli deti', 'fileto gjeli deti', 'fileto gjeli', 'turkey', 'turkey breast'], 'usda-fdc-171098'],
  [['ground turkey', 'turkey mince', 'minced turkey', 'mish gjeli i grirë'], 'usda-fdc-2514747'],
  [['chicken thigh'], 'usda-fdc-2727567'],
  [['chicken drumstick', 'drumstick', 'kërci pule', 'këmbë pule'], 'usda-fdc-172373'],
  [['chicken wing'], 'usda-fdc-2727568'],
  [['chicken leg'], 'usda-fdc-172378'],
  [['duck', 'rosë', 'mish rose'], 'usda-fdc-172408'],
  [['rabbit', 'mish lepuri'], 'ciqual-34001'],
  [['goat'], 'ciqual-21800'],
  [['mish qingji'], 'livsmedelsverket-5067'],
  [['liver', 'beef liver'], 'usda-fdc-169451'],
  [['ribs', 'pork ribs'], 'usda-fdc-167853'],
  [['beef stew meat', 'stew meat'], 'usda-fdc-170810'],
  [['salmon'], 'usda-fdc-2684441'],
  [['trout'], 'usda-fdc-173717'],
  [['mussels'], 'usda-fdc-174216'],
  [['fasule të zeza', 'black beans'], 'usda-fdc-173734'],
  [['kidney beans'], 'usda-fdc-173744'],
  [['peas', 'green peas'], 'usda-fdc-170419'],
  [['sojë', 'soja', 'soybeans', 'soy beans'], 'usda-fdc-174270'],
  [['noodles'], 'usda-fdc-169755'],
  [['karrota', 'karotë', 'carrot'], 'usda-fdc-170393'],
]
const RAW_WORDS = RAW.flatMap(([phrases, id]) => phrases.map((phrase) => ({ words: words(phrase), id })))
const rawFor = (said: readonly string[]) => RAW_WORDS.find((entry) => entry.words.length === said.length && said.every((word) => entry.words.some((own) => sameWord(word, own))))?.id

function candidates(context: FreeTextContext): Candidate[] {
  const known = context.known.map((item, index): Candidate => ({
    food: { kind: 'known', ref: item.ref },
    name: item.name,
    per100: item.per100,
    words: normalize(item.name).split(' '),
    names: [item.name],
    head: headOf(item.name),
    rank: index - 10_000,
    known: item,
    portions: item.portion ? [item.portion] : [],
    pot: context.ingredients,
    made: context.ingredients && isMade([item.name]),
  }))
  const catalog = context.catalog.map((food): Candidate => {
    const own = context.language === 'sq' && food.nameSq ? food.nameSq : food.nameEn
    const other = own === food.nameEn ? food.nameSq : food.nameEn
    return {
      food: { kind: 'catalog', food },
      name: own,
      per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
      words: normalize(food.nameSq ? `${food.nameSq} ${food.nameEn}` : food.nameEn).split(' '),
      names: food.nameSq ? [food.nameSq, food.nameEn] : [food.nameEn],
      head: headOf(own),
      otherHead: other ? headOf(other) : undefined,
      // I pagatuar vetëm kur thuhet: "200 g oriz" në ditar është orizi në pjatë. Te përbërësit e gatimit, anasjelltas.
      rank: (food.commonRank ?? 5000) + (!context.ingredients && /pagatuar/i.test(food.nameSq ?? '') ? 3000 : 0),
      pot: context.ingredients,
      made: context.ingredients && (food.dish !== null || isMade(food.nameSq ? [food.nameSq, food.nameEn] : [food.nameEn])),
      known: null,
      rare: food.commonRank === null,
      portions: food.portions,
      drink: DRINKS.test(food.group),
    }
  })
  return [...known, ...catalog]
}

/** "Me 2% yndyrë", "with skin": cilësim i ushqimit, jo një pjesë e dytë e pjatës. */
const ATTRIBUTE = /^(yndyr|lekur|kock|kripe|skin|bone|fat|salt)/

/**
 * "X me Y" ku njëra anë s'u tha fare (V248): "pulë" nuk është "Pulë me oriz". Pjata fiton kur thuhet edhe pjesa tjetër,
 * ose kur nuk ka asgjë tjetër.
 */
const unsaidSide = (names: readonly string[], said: readonly string[]) =>
  names.some((name) => {
    const sides = headPart(name).split(WITH)
    return (
      sides.length > 1 &&
      sides.map(headOf).some((side, at) => (at === 0 || (side.length > 0 && !ATTRIBUTE.test(side[0]))) && !side.some((own) => said.some((word) => sameWord(word, own))))
    )
  })

/** I pagatuar, i thatë, i ngrirë ose pluhur: në ditar thuhet kur është kështu ("çaj" nuk janë gjethet e thata). */
const STATE = /pagatuar|(?:^|\s)(?:i|e|të) (?:that|ngrir)|pluhur/i
/** Te përbërësit "i pagatuar" dhe "i thatë" janë gjendja e zakonshme. */
const POT_STATE = /(?:^|\s)(?:i|e|të) ngrir|pluhur/i
const unsaidState = (item: Candidate, said: readonly string[]) =>
  item.rare === true && (item.pot ? POT_STATE : STATE).test(item.name) && !said.some((word) => /^(pagatu|that|ngrir|pluhur|raw|dry|dried|frozen|powder)/.test(word))

/**
 * Ushqimi që i përmban të gjitha fjalët e thëna; pa një të tillë null. Radha: fjalët e thëna janë te koka e emrit
 * ("oriz" është "Oriz i bardhë, i zier", jo "Sutlliash (puding orizi)") dhe të paktën njëra duhet të jetë aty, pastaj
 * ushqimi para pjatës me një anë të pathënë (V248), pastaj sa pak fjalë të kokës mbeten pa u thënë (në barazim ushqimi
 * i përdoruesit është i pari), pastaj radha. Një ushqim jashtë të zakonshmeve (V257) del para tyre vetëm kur koka e emrit
 * të tij u tha e tëra ("mish derri" është "Mish derri, i gatuar", por "raki" nuk është "Raki frutash"); me një anë të
 * pathënë nuk del fare ("supë domatesh" nuk është "Supë me fasule të bardha dhe domate").
 */
function bestFood(words: readonly string[], list: readonly Candidate[]): Candidate | null {
  if (words.length === 0) return null
  const cooked = words.some((word) => COOKED_SAID.test(word))
  const raw = list[0]?.pot && !cooked ? rawFor(words) : undefined
  if (raw) {
    const own = list.find((item) => item.known && !item.made && item.head.length <= words.length + 1 && words.every((word) => item.head.some((other) => sameWord(word, other))) && !unsaidSide(item.names, words))
    const found = own ?? list.find((item) => item.food.kind === 'catalog' && item.food.food.id === raw)
    if (found) return found
  }
  // Emri i përditshëm para kërkimit, por pas ushqimit të përdoruesit me po këto fjalë.
  const usual = raw ? undefined : everyday(words)
  if (usual) {
    const ofKind = ({ head, name }: Candidate) => sameWord(words[0], head[0] ?? '') || (!WITH.test(name) && sameWord(words[0], head.at(-1) ?? ''))
    const fits = (item: Candidate) => {
      if (usual.own === 'kind' && !item.known?.whole) return ofKind(item)
      return item.head.length <= words.length + (item.known?.whole || usual.own === 'exact' ? 0 : 1)
    }
    const own = list.filter((item) => item.known && fits(item) && words.every((word) => item.head.some((other) => sameWord(word, other))))
    return (
      own.find((item) => !unsaidSide(item.names, words)) ??
      list.find((item) => item.food.kind === 'catalog' && item.food.food.id === usual.id) ??
      // Pa ushqim tjetër: pjata që nis me fjalën e thënë ("sanduiç" te "Sanduiç me proshutë", jo "mish" te "Bamje me mish").
      own.find((item) => sameWord(words[0], item.head[0] ?? '')) ??
      null
    )
  }
  let best: { item: Candidate; outside: number; made: number; state: number; dish: number; missing: number } | null = null
  for (const item of list) {
    if (!words.every((word) => item.words.some((own) => sameWord(word, own)))) continue
    const state = Number(unsaidState(item, words))
    const side = unsaidSide(item.names, words)
    if (side && item.rare) continue
    for (const head of item.otherHead ? [item.head, item.otherHead] : [item.head]) {
      const unmatched = words.filter((word) => !head.some((own) => sameWord(word, own))).length
      if (unmatched === words.length) continue
      const left = head.filter((own) => !words.some((word) => sameWord(word, own))).length
      if (item.known?.whole && left > 0) continue
      // Ushqimit të përdoruesit i falet një fjalë e pathënë kur u tha koka e tij: "bukë integrale" është "Bukë e thekur
      // integrale", por "butter" nuk është "Peanut butter".
      const missing = Math.max(0, left - (item.known && words.some((word) => sameWord(word, head[0])) ? 1 : 0))
      const dish = Number(side || (item.rare === true && missing > 0))
      // Fjala pas presjes te një i zakonshëm ("Patate, e zier") vlen sa ajo te koka e një të rralli me fjalë të pathëna.
      const outside = unmatched + Number(item.rare === true && missing > 0)
      const made = Number(!cooked && item.made === true)
      const better = !best || outside - best.outside || made - best.made || state - best.state || dish - best.dish || missing - best.missing || item.rank - best.item.rank
      if (better === true || better < 0) best = { item, outside, made, state, dish, missing }
    }
  }
  return best?.item ?? null
}

const WITH = /\s(?:me|with)\s/i
const isBread = (word: string) => sameWord(word, 'buke') || word === 'bread'
const JOINER = new Set(['dhe', 'and'])
const ingredients = (name: string) => headOf(name).filter((word) => !JOINER.has(word))

/**
 * A shton emri një ushqim pas "me": një pjesë e listës ("…, qepë, djathë dhe ullinj") pa asnjë fjalë të thënë. "Mish
 * qengji" te "bamje me mish" e saktëson mishin, dhe kllapat ("(au gratin)") e përshkruajnë pjatën.
 */
const addsFood = (name: string, said: readonly string[]) =>
  name
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s(?:me|with)\s/i)
    .slice(1)
    .flatMap((part) => part.split(/,|\s(?:dhe|and)\s/i))
    // "Pa salcë" thotë çfarë mungon, jo çfarë shtohet.
    .filter((part) => !/^\s*(?:pa|without)\s/i.test(part))
    .map(headOf)
    .some((group) => group.length > 0 && !group.some((own) => said.some((word) => sameWord(word, own))))

/** Emri anglisht "Chicken soup with egg" flet për supën: fjala para "with" duhet të jetë ajo që u tha e fundit. */
const englishHead = (segment: string, said: string) =>
  segment
    .split(/\swith\s/i)[0]
    .split(/\sor\s/i)
    .some((name) => sameWord(said, headOf(name).at(-1) ?? ''))

/**
 * Pjata me një emër të vetëm për "X me Y" (V206), para se anët të lexohen veç. Emri i saj i ka të gjitha fjalët e thëna dhe
 * ose ka vetë "me"/"with" e nis me anën e parë ("Lakror me miell misri dhe hithra"), edhe me fjalë të pathëna, ose është
 * një emër i përbërë me po ato fjalë dhe me kokën e duhur: shqip koka është fjala e parë ("Supë perimesh"), anglisht e
 * fundit ("Vegetable soup"). Vetëm emri para presjes: "Bread, cornbread, made with milk" nuk është "bread with milk".
 * Pa fjalë të pathëna vlen edhe radha tjetër ("oriz me pulë" është "Pulë me oriz"), pas asaj me radhën e thënë. Buka me
 * diçka është dy ushqime kur emri thotë më shumë se ç'u tha ("Bukë e skuqur me vezë" nuk është "bukë me vezë").
 * Po ashtu kur emri shton ushqime pas "me" dhe ana e parë është vetë një ushqim i thjeshtë: "tost me djathë" nuk sjell
 * proshutë, "sandviç me proshutë" sjell djathin, sepse edhe "sandviç" i vetëm është sanduiç i mbushur.
 * `spare`: emrit i mbeten fjalë pa u thënë.
 */
function plate(said: readonly string[], first: readonly string[], english: boolean, list: readonly Candidate[]): { item: Candidate; spare: boolean } | null {
  said = said.filter((word) => !JOINER.has(word))
  if (first.length === 0 || said.length <= first.length) return null
  const bread = first.some(isBread)
  const alone = bestFood(first, list)
  const plainSide = alone !== null && !alone.names.some((name) => WITH.test(name))
  let best: { item: Candidate; spare: boolean; reversed: boolean; missing: number } | null = null
  for (const item of list) {
    if (!said.every((word) => item.words.some((own) => sameWord(word, own)))) continue
    for (const name of item.names) {
      const segment = headPart(name)
      const head = ingredients(segment)
      if (!said.every((word) => head.some((own) => sameWord(word, own)))) continue
      const left = head.filter((own) => !said.some((word) => sameWord(word, own))).length
      if (bread && left > 0) continue
      const joined = WITH.test(segment)
      const starts = first.every((word, at) => head[at] !== undefined && sameWord(word, head[at]))
      // Jashtë të zakonshmeve (V257) ana e parë thuhet e tëra: "sallatë me ton" nuk është "Sallatë makaronash me ton".
      if (item.rare && (left > 1 || (joined && starts && ingredients(segment.split(WITH)[0]).length > first.length))) continue
      // Radha tjetër vlen kur anët ndërrojnë vend të plota: "vezë të skuqura me bukë" nuk është "Bukë e skuqur me vezë".
      const swapped = () => {
        const [before, after] = segment.split(/\s(?:me|with)\s/i).map(ingredients)
        const within = (words: readonly string[], part: readonly string[] = []) => words.every((word) => part.some((own) => sameWord(word, own)))
        return within(first, after) && within(said.filter((word) => !first.includes(word)), before)
      }
      const exact = left === 0 && head.length === said.length && (!joined || starts || swapped())
      const fits = joined ? starts || exact : exact && (english ? sameWord(first[first.length - 1], head[head.length - 1]) : sameWord(first[0], head[0]))
      if (!fits) continue
      if (joined && !exact && /\swith\s/i.test(segment) && !englishHead(segment, first[first.length - 1])) continue
      if (joined && plainSide && addsFood(name, said)) continue
      const reversed = joined && !starts
      // Ushqimit të përdoruesit i falet një fjalë e pathënë, si te `bestFood`.
      const missing = Math.max(0, left - (item.known && !item.known.whole ? 1 : 0))
      const better = !best || Number(reversed) - Number(best.reversed) || missing - best.missing || item.rank - best.item.rank
      if (better === true || better < 0) best = { item, spare: left > 0, reversed, missing }
    }
  }
  return best
}

interface Quantity {
  count: number | null
  measure: { factor: number; liquid: boolean } | null
  unit: Unit | null
  /** Fjalët e porcionit si u thanë ("2 feta"). */
  phrase: string
  rest: string[]
  /** U tha "im", "ime", "my": një vakt i ruajtur me emrin e një vakti të ditës del vetëm kështu. */
  mine: boolean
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
    // "kos grek 5%": përqindja e yndyrës nuk është sasi.
    .replace(/\d+([.,]\d+)?\s*%/g, ' ')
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
    // "një e gjysmë", "një fetë e gjysmë" dhe "një kile e gjysmë": gjysma shtohet te sasia.
    if (normalize(word) === 'e' && count !== null && rest.length === 0 && normalize(words[index + 1] ?? '') === 'gjysme') {
      count += 0.5
      said.push(word, words[index + 1])
      index += 1
      continue
    }
    // "një çerek kile", "a quarter": numri i parë është vetëm neni.
    if (count === 1 && measure === null && unit === null && /^(nje|a)$/.test(normalize(said.at(-1) ?? '')) && ['cerek', 'quarter', 'gjysme', 'gjysem', 'half'].includes(normalize(word))) {
      count = NUMBERS[normalize(word)]
      said.push(word)
      continue
    }
    const value: number | null = count === null || (said.length > 0 && word in FRACTIONS) ? number(word) : null
    if (value !== null && measure === null && unit === null) {
      count = (count ?? 0) + value
      said.push(word)
      continue
    }
    // "half an avocado": neni pas numrit nuk është një sasi e dytë.
    if (count !== null && measure === null && unit === null && /^an?$/i.test(word)) continue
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
          const spoken = words.slice(index, index + found.length)
          index += found.length - 1
          // "Lugë e vogël" dhe "small spoon" janë luga e çajit.
          if (found.unit === SPOON) {
            const before = sizeOf(rest.at(-1) ?? '') === 'small' ? [rest.pop()!] : []
            const link = /^(e|te)$/.test(normalize(words[index + 1] ?? '')) ? 1 : 0
            const after = sizeOf(words[index + 1 + link] ?? '') === 'small' ? words.slice(index + 1, index + 2 + link) : []
            if (before.length || after.length) {
              unit = TEASPOON
              spoken.unshift(...before)
              spoken.push(...after)
              index += after.length
            }
          }
          said.push(...spoken)
          continue
        }
      }
    }
    rest.push(word)
  }
  const left = rest.map(normalize).filter((word) => word && !FILLER.has(word))
  const own = left.filter((word) => !MINE.has(word))
  return { count, measure, unit, phrase: said.join(' '), rest: own, mine: own.length < left.length }
}

/** Gota e verës dhe e pijeve të forta (rakia, vodka), kur burimi s'e ka (V248). Birra, uji dhe qumështi mbeten 250. */
const WINE_GLASS_G = 147
const SPIRIT_GLASS_G = 42
function alcoholGlass(food: CatalogFood | undefined): number | null {
  if (!food) return null
  const kind = `${food.group} ${food.nameEn}`
  if (/distilled|liqueur|liquor|spirits/i.test(kind)) return SPIRIT_GLASS_G
  return /(^|[\s,])wine([\s,]|$)/i.test(`${food.group === 'Wine' ? 'wine' : ''} ${food.nameEn}`) ? WINE_GLASS_G : null
}

/** Pica: fetë, gjysma ose e tëra (V248). Gramët e së tërës janë të paketës së zakonshme të burimit; feta, 1/8. */
const PIZZA_ID = 'usda-fdc-170317'
const PIZZAS: Record<string, { slice: number; whole: number }> = {
  'usda-fdc-170317': { slice: 81, whole: 452 },
  'usda-fdc-172096': { slice: 66.5, whole: 532 },
  'usda-fdc-170373': { slice: 69, whole: 556 },
}
/** Pica e paketuar pa asnjë porcion te burimi ("Pica me proshutë"). */
const PLAIN_PIZZA_G = 400
const WHOLE_PIZZA = /^1 (medium pizza|pizza|pie)\b/i
function pizzaSizes(food: CatalogFood | undefined): { slice: number; whole: number } | null {
  if (!food || !/^pizza\b(?! (dough|rolls))/i.test(food.nameEn)) return null
  if (PIZZAS[food.id]) return PIZZAS[food.id]
  const slice = food.portions.find((portion) => /^1 (slice|piece, medium|piece)\b/i.test(portion.label))?.grams
  const whole = food.portions.find((portion) => WHOLE_PIZZA.test(portion.label))?.grams ?? (slice ? slice * 8 : PLAIN_PIZZA_G)
  return { slice: slice ?? whole / 8, whole }
}

/** "E tërë", "e gjithë", "whole": e gjithë pica. Vetëm te pica; te ushqimet e tjera mbeten pjesë e emrit. */
const ENTIRE = new Set(['tere', 'tera', 'gjithe', 'whole', 'entire'])
const PIZZA_NAMES = {
  sq: { slice: '1 fetë', slices: 'feta', half: 'gjysma', whole: 'e tëra', wholes: 'të tëra' },
  en: { slice: '1 slice', slices: 'slices', half: 'half', whole: 'whole', wholes: 'whole' },
}
function pizzaOptions({ slice, whole }: { slice: number; whole: number }, count: number, language: 'sq' | 'en') {
  const names = PIZZA_NAMES[language]
  if (count <= 1) return [{ label: names.slice, grams: round(slice) }, { label: names.half, grams: round(whole / 2) }, { label: names.whole, grams: round(whole) }]
  // "2 pica": dy feta, apo dy të tëra?
  return [{ label: `${count} ${names.slices}`, grams: round(count * slice) }, { label: `${count} ${names.wholes}`, grams: round(count * whole) }]
}

/** Gramët e një njësie për ushqimin: porcioni i tij me atë emër, përndryshe vlera e përgjithshme e enës. */
function unitGrams(unit: Unit, item: Candidate, listed?: CatalogFood): { grams: number; estimated: boolean } | null {
  for (const label of unit.labels) {
    const own = item.portions.find((portion) => new RegExp(`^1 (${label})s?\\b`, 'i').test(portion.label))
    if (own) return { grams: own.grams, estimated: false }
  }
  if (item.known?.portion) {
    // "lugë gjelle" krahasohet si frazë: "1 lugë çaji" nuk është lugë gjelle.
    const label = normalize(item.known.portion.label)
    const said = (word: string) => (word.includes(' ') ? ` ${label} `.includes(` ${word} `) : label.split(' ').some((own) => sameWord(word, own)))
    if (unit.words.some(said)) return { grams: item.known.portion.grams, estimated: false }
  }
  const alcohol = unit === GLASS ? alcoholGlass(listed) : null
  if (alcohol) return { grams: alcohol, estimated: true }
  return unit.grams === null ? null : { grams: unit.grams, estimated: true }
}

/** Porcioni është një enë (pjatë, tas, gotë, filxhan, lugë, grusht), jo një copë që numërohet: "20 bajame" nuk janë 20 grushte. */
const isWhole = (label: string) => /^1 (pjatë|tas|porcion|gotë|filxhan|lugë|grusht|plate|bowl|serving|glass|cup|tbsp|tablespoon|tsp|teaspoon|handful)(?=[\s,]|$)/i.test(label)

/** Një numër pa njësi: nga 30 e lart është gramë ("200 pulë"), mes 13 dhe 29 pyetet, përveç copave të vogla (qershi, ullinj). */
const GRAMS_FROM = 30
const PIECES_MAX = 12
const SMALL_PIECE_G = 15
/** Mbi këto gramë një numër copash pyetet, dhe një peshë e thënë nuk është ushqim ("gjoks 80 kg"). */
const ASK_ABOVE_G = 1500
const MEASURE_MAX_G = 3000

const round = (grams: number) => Math.max(1, Math.round(grams))

const SIZE_NAMES: Record<'sq' | 'en', Record<Size, string>> = {
  sq: { large: 'e madhe', medium: 'mesatare', small: 'e vogël' },
  en: { large: 'large', medium: 'medium', small: 'small' },
}

/** Porcioni i Listës për këtë madhësi ("1 large (3-1/4\" dia)"); "extra small" nuk është "small". */
const sizePortion = (size: Size, portions: readonly { label: string; grams: number }[]) =>
  portions.find((portion) => new RegExp(`^1 (\\p{L}+, )?${size}(?![\\p{L}/-])`, 'iu').test(portion.label))

const isWhey = (item: Candidate) => (item.food.kind === 'catalog' && item.food.food.id === WHEY_ID) || /whey|pluhur proteine|proteine pluhur|protein powder/.test(normalize(item.name))

function amount(quantity: Quantity, item: Candidate, language: 'sq' | 'en', size?: Size, listed?: CatalogFood, entire = false): Pick<TextFood, 'grams' | 'portion' | 'estimated' | 'options'> {
  // Ushqimi i Listës që ky është: ai vetë, ose kopja e tij te ushqimet e tua.
  const source = item.food.kind === 'catalog' ? item.food.food : listed
  const sizes: readonly { label: string; grams: number }[] = listed?.portions ?? item.portions
  const usual = item.food.kind === 'catalog' ? commonPortion(item.food.food, language) : (item.known?.portion ?? { label: null, grams: 100 })
  const count = quantity.count ?? 1
  // "2 mollë të mëdha": madhësia vlen për copat, jo për gramët dhe jo për enët.
  const sized = size && !quantity.measure && (quantity.unit === null || quantity.unit.words.includes('cope')) && count < GRAMS_FROM ? sizePortion(size, sizes) : undefined
  if (sized && count * sized.grams <= ASK_ABOVE_G) return { grams: round(count * sized.grams), portion: count === 1 ? `1 ${SIZE_NAMES[language][size!]}` : `${String(count).replace('.', language === 'sq' ? ',' : '.')} × ${SIZE_NAMES[language][size!]}`, estimated: false, options: [] }
  // Madhësia e thënë pa porcion përkatës: sasia është vetëm një vlerësim.
  const unsized = size !== undefined && !quantity.measure && (quantity.unit === null || quantity.unit.words.includes('cope'))
  if ((quantity.unit === SCOOP || quantity.unit === SPOON) && isWhey(item)) return { grams: round(count * usual.grams), portion: quantity.phrase, estimated: false, options: [] }
  // Porcioni mund të jetë disa copa ose një pjesë ("1 porcion (10 qershi)", "gjysmë avokadoje"): një numër i thënë ka të
  // bëjë me copën, dhe fjala "porcion" me të gjithë.
  const pieces = Number(/\((\d+) /.exec(usual.label ?? '')?.[1] ?? 0)
  const one = usual.grams / (pieces || (usual.label ? (readQuantity(usual.label).count ?? 1) : 1))
  const whole = usual.label !== null && !pieces && isWhole(usual.label)
  if (quantity.measure) return { grams: round(count * quantity.measure.factor), portion: '', estimated: false, options: [] }
  // "Një pice" pyet sa (V248): pa "fetë" dhe pa gramë nuk dihet a është një fetë apo e tëra.
  const pizza = pizzaSizes(source)
  // Sasia u tha si pjesë e së tërës ("gjysmë pice", "e tërë"): nuk pyetet.
  if (pizza && quantity.unit === null && (entire || count < 1)) return { grams: round(count * pizza.whole), portion: count === 0.5 ? PIZZA_NAMES[language].half : quantity.phrase || PIZZA_NAMES[language].whole, estimated: false, options: [] }
  if (pizza && (quantity.unit === null || quantity.unit.words.includes('porcion')) && count < GRAMS_FROM && !(quantity.count === null && item.known?.lastGrams)) return { grams: null, portion: quantity.phrase, estimated: false, options: pizzaOptions(pizza, count, language) }
  if (pizza && quantity.unit?.words.includes('fete')) return { grams: round(count * pizza.slice), portion: quantity.phrase, estimated: false, options: [] }
  const small = usual.label !== null && !whole && one <= SMALL_PIECE_G
  if (quantity.unit === null && count >= GRAMS_FROM && !small) return { grams: round(count), portion: '', estimated: true, options: [] }
  if (quantity.unit) {
    const found = unitGrams(quantity.unit, item, source)
    if (found && count * found.grams <= ASK_ABOVE_G) return { grams: round(count * found.grams), portion: quantity.phrase, estimated: found.estimated, options: [] }
    if (quantity.unit.words.includes('porcion') && usual.label) return { grams: round(count * usual.grams), portion: quantity.phrase, estimated: false, options: [] }
    // "3 copë petulla": copa është vetë porcioni i ushqimit, kur ai nuk është një pjatë e tërë.
    if (quantity.unit.words.includes('cope') && usual.label && !whole) return { grams: round(count * one), portion: quantity.phrase, estimated: unsized, options: [] }
  } else if (quantity.count === null) {
    // Pa sasi: si herën e fundit, ose porcioni i zakonshëm.
    if (item.known?.lastGrams) return { grams: round(item.known.lastGrams), portion: '', estimated: true, options: [] }
    if (usual.label) return { grams: round(usual.grams), portion: usual.label, estimated: true, options: [] }
  } else if (usual.label && (count <= 1 || item.drink || !whole) && (count <= PIECES_MAX || small) && count * one <= ASK_ABOVE_G) {
    // "2 qofte" nuk janë dy pjata: me porcion pjate vlen vetëm një.
    return { grams: round(count * one), portion: quantity.phrase, estimated: whole || unsized, options: [] }
  }
  // Sasia nuk kthehet në gramë: pyetet, pa hamendje.
  const glass = alcoholGlass(source)
  const general = glass ? [glass, 2 * glass] : [100, 150, 200]
  const choices = [...(usual.label ? [{ label: usual.label, grams: round(usual.grams) }] : []), ...general.map((grams) => ({ label: '', grams }))]
  return { grams: null, portion: quantity.phrase, estimated: false, options: choices.filter((option, index) => choices.findIndex((other) => other.grams === option.grams) === index).slice(0, 4) }
}

const MEAL_WORDS: { words: string[]; keys: MealKey[] }[] = [
  { words: ['para gjumit', 'before bed', 'bedtime'], keys: ['bedtime'] },
  { words: ['para stervitjes', 'pre workout', 'before training'], keys: ['pre_workout'] },
  { words: ['pas stervitjes', 'post workout', 'after training'], keys: ['post_workout'] },
  { words: ['mengjes', 'mengjesi', 'mengjesin', 'breakfast'], keys: ['breakfast_1', 'breakfast_2'] },
  { words: ['dreke', 'dreka', 'dreken', 'lunch'], keys: ['lunch'] },
  { words: ['darke', 'darka', 'darken', 'mbremje', 'mbremjen', 'dinner', 'supper', 'evening'], keys: ['dinner'] },
  { words: ['snack paradite', 'zemer paradite', 'morning snack'], keys: ['snack_am', 'snack_pm'] },
  { words: ['snack pasdite', 'zemer pasdite', 'afternoon snack', 'zemer', 'zemra', 'zemren'], keys: ['snack_pm', 'snack_am'] },
  { words: ['snack'], keys: ['snack_am', 'snack_pm'] },
]
/** Fjalët e ditës. "Mbrëmë" dhe "sonte" thonë edhe darkën, kur vakti nuk thuhet. */
const DAY_WORDS: { words: string[]; day: 0 | -1; evening?: boolean }[] = [
  { words: ['last night', 'mbreme', 'mbrema'], day: -1, evening: true },
  { words: ['dje', 'yesterday'], day: -1 },
  { words: ['sonte', 'tonight'], day: 0, evening: true },
  { words: ['sot', 'today'], day: 0 },
]
/** "Zemër pule" është mish, jo zemra e pasdites. */
const HEARTS = new Set(['pule', 'vici', 'gjedhi', 'qengji', 'derri'])

interface Mark<T> {
  value: T
  /** Fjalët e shenjës: [nga, deri), me parafjalën para saj. */
  from: number
  to: number
}

const phraseAt = (plain: readonly string[], phrase: string, at: number) => phrase.split(' ').every((word, offset) => plain[at + offset] === word)

/** Vaktet e thëna në një pjesë, sipas radhës. */
function mealMarks(plain: readonly string[], context: FreeTextContext): Mark<MealKey>[] {
  const marks: Mark<MealKey>[] = []
  for (let at = 0; at < plain.length; at++) {
    for (const entry of MEAL_WORDS) {
      const phrase = entry.words.find((candidate) => phraseAt(plain, candidate, at))
      if (!phrase || (plain[at].startsWith('zem') && HEARTS.has(plain[at + 1] ?? ''))) continue
      // "Snack" pa pjesë të ditës është ai më i afërt me orën.
      const keys = phrase === 'snack' && (context.clock?.hour ?? 0) >= 14 ? [...entry.keys].reverse() : entry.keys
      const meal = keys.find((key) => context.meals.some((slot) => slot.key === key)) ?? keys.find((key) => context.supplementHours?.includes(key))
      if (!meal) continue
      const from = at > 0 && NEW_MEAL.test(plain[at - 1]) ? at - 1 : at
      marks.push({ value: meal, from, to: at + phrase.split(' ').length })
      at += phrase.split(' ').length - 1
      break
    }
  }
  return marks
}

function dayMarks(plain: readonly string[]): Mark<{ day: 0 | -1; evening: boolean }>[] {
  const marks: Mark<{ day: 0 | -1; evening: boolean }>[] = []
  for (let at = 0; at < plain.length; at++) {
    const entry = DAY_WORDS.find((candidate) => candidate.words.some((phrase) => phraseAt(plain, phrase, at)))
    const phrase = entry?.words.find((candidate) => phraseAt(plain, candidate, at))
    if (!entry || !phrase) continue
    // Cila ditë ushqimi është "dje" pas mesnate e zgjidh drafti i kutisë (V248), njësoj për AI-në.
    marks.push({ value: { day: entry.day, evening: entry.evening === true }, from: at, to: at + phrase.split(' ').length })
  }
  return marks
}

/** Një pjesë me një vakt dhe një ditë; `after`: shenja vjen pas ushqimit ("2 vezë në mëngjes"). */
interface Clause {
  text: string
  meal: { value: MealKey; after: boolean } | null
  day: { value: 0 | -1; after: boolean } | null
  evening: boolean
}

/**
 * Pjesa si klauzola: dy vakte në një pjesë pa presje e ndajnë atë ("mëngjes 3 vezë drekë 200 g pulë"; "3 vezë mëngjes 200 g
 * pulë drekë"), sipas anës ku qëndron i pari. `last`: pjesa mbyll fjalinë, ndaj një shenjë e vetme ("…, dje") vlen mbrapsht.
 */
function clausesOf(part: string, context: FreeTextContext, last: boolean): Clause[] {
  const list = part.split(/\s+/)
  const plain = list.map((word) => normalize(word))
  const found = mealMarks(plain, context)
  const days = dayMarks(plain)
  // "Pre workout" është vakti kur ka ushqim pranë ose dy pika; vetëm, është emri i një suplementi ("1 lugë pre workout",
  // "pre workout dje"). Të tjerat ("para gjumit", "breakfast") janë gjithnjë vakte, edhe kur i ka një emër suplementi.
  const named = (mark: Mark<MealKey>) => ['pre_workout', 'post_workout'].includes(mark.value) && !/:\s*$/.test(part) && context.supplements.some((item) => ` ${normalize(item.name)} `.includes(` ${plain.slice(mark.from, mark.to).join(' ')} `))
  const alone = readQuantity(list.filter((_, index) => ![...found, ...days].some((mark) => index >= mark.from && index < mark.to)).join(' ')).rest.length === 0
  const meals = alone ? found.filter((mark) => !named(mark)) : found
  const inside = (index: number) => [...meals, ...days].some((mark) => index >= mark.from && index < mark.to)
  const isFood = (index: number) => !inside(index) && plain[index] !== '' && !VERBS.has(plain[index]) && !FILLER.has(plain[index])
  const foodBefore = (at: number, from = 0) => plain.some((_, index) => index >= from && index < at && isFood(index))
  const bare = !plain.some((_, index) => isFood(index))
  const leads = meals.length > 0 && !foodBefore(meals[0].from)
  const cuts = leads ? meals.slice(1).map((mark) => mark.from) : meals.map((mark) => mark.to).filter((to) => foodBefore(plain.length, to))
  return [0, ...cuts].map((from, index, all): Clause => {
    const to = all[index + 1] ?? list.length
    const own = <T,>(marks: Mark<T>[]) => marks.find((mark) => mark.from >= from && mark.to <= to)
    const meal = own(meals)
    const day = own(days)
    const after = (mark: Mark<unknown>) => (bare ? last : foodBefore(mark.from, from))
    return {
      text: list.slice(from, to).filter((_, offset) => !inside(from + offset)).join(' '),
      meal: meal ? { value: meal.value, after: after(meal) } : null,
      day: day ? { value: day.value.day, after: after(day) } : null,
      evening: day?.value.evening ?? false,
    }
  })
}

/** Fjalitë: një rresht, një pikë ose një pikëpresje. Pika e një njësie ("200 gr. pulë") nuk e mbyll fjalinë. */
const sentencesOf = (text: string) =>
  text
    .replace(/(\d\s*(?:mg|gr?|kg|ml|cl|dl|l))\.(?=\s)/gi, '$1')
    .split(/\n|;|•|\.(?=\s|$)/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)

/** Pjesët e një fjalie: presjet (jo ato të numrave dhjetorë), "dhe", "and", "plus". */
const partsOf = (text: string) =>
  text
    .split(/\+|&|,(?!\d)|(?<!\d),|\s(?:dhe|and|plus)\s/i)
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

/** Emri i një vakti të ruajtur që ndarja e tekstit do ta copëtonte: "Vezë dhe bukë", "Kos + mjaltë", "Omëletë me 3 vezë". */
const isSplit = (name: string) => partsOf(name).length > 1 || sentencesOf(name).length > 1 || /\d/.test(name) || /\s(me|with)\s/i.test(name) || tokens(name).some((_, at, list) => unitOf(list, at) !== null)

/** Fjala që zë vendin e një emri të tillë gjatë leximit; vetëm shkronja, që asnjë rregull numrash të mos e prekë. */
const placeholder = (index: number) => `zzvakt${[...String(index)].map((digit) => 'abcdefghij'[Number(digit)]).join('')}zz`

/**
 * Emrat e vakteve të ruajtura me "dhe", presje, numra ose enë, të gjetur në tekst para se ai të ndahet, dhe të zëvendësuar me
 * një fjalë të vetme. `restore` i kthen fjalët e përdoruesit te pjesët që nuk u njohën.
 */
function markOwnMeals(text: string, own: readonly { ref: string; name: string }[]): { text: string; refs: Map<string, string>; restore: (part: string) => string } {
  const refs = new Map<string, string>()
  const said = new Map<string, string>()
  let marked = text
  own
    .map((item, index) => ({ ...item, mark: placeholder(index), plain: normalize(item.name).split(' ').filter(Boolean) }))
    .filter((item) => item.plain.length > 1 && isSplit(item.name))
    .sort((a, b) => b.plain.length - a.plain.length)
    .forEach((item) => {
      const list = [...marked.matchAll(/[\p{L}\p{N}½¼¾⅓⅔]+/gu)].map((match) => ({ word: normalize(match[0]), from: match.index, to: match.index + match[0].length }))
      const at = list.findIndex((_, start) => item.plain.every((word, offset) => list[start + offset] && (sameWord(list[start + offset].word, word) || (MINE.has(word) && MINE.has(list[start + offset].word)))))
      if (at < 0) return
      const from = list[at].from
      const to = list[at + item.plain.length - 1].to
      refs.set(item.mark, item.ref)
      said.set(item.mark, marked.slice(from, to))
      marked = `${marked.slice(0, from)}${item.mark}${marked.slice(to)}`
    })
  return { text: marked, refs, restore: (part) => [...said].reduce((result, [mark, words]) => result.replaceAll(mark, words), part) }
}

/** Një mohim i zakonshëm që nuk ndryshon ushqimin: kafeja dhe çaji i Listës janë pa sheqer dhe pa qumësht. */
const PLAIN_DRINK = /\s(pa|without|no)\s(sheqer|qumesht|qumësht|sugar|milk)$/i

const isBare = ({ count, measure, unit }: Quantity) => count === null && measure === null && unit === null

/** I njëjti ushqim nga të dyja anët e "me" shkruhet një herë, me sasinë që u tha kur njëra anë e ka. */
function once(rows: readonly TextFood[]): TextFood[] {
  const key = ({ food }: TextFood) => (food.kind === 'known' ? food.ref : food.food.id)
  return rows.filter((row, at) => !rows.some((other, index) => index !== at && key(other) === key(row) && (other.estimated === row.estimated ? index < at : row.estimated)))
}

/** Pjesa e "me" si pjatë e vetme; null kur anët lexohen veç. */
function dishOf(part: string, list: readonly Candidate[]) {
  const sides = part.split(/\s(?:me|with)\s/i).map((side) => side.trim()).filter(Boolean)
  // Një anë e dytë me sasinë e vet ("byrek me dy vezë") është gjithnjë një ushqim tjetër.
  if (sides.length < 2 || !sides.slice(1).every((side) => isBare(readQuantity(side)))) return null
  const named = (text: string) => readQuantity(text).rest.filter((word) => !sizeOf(word))
  return plate(named(part), named(sides[0]), /\swith\s/i.test(part), list)
}

/**
 * "Tavë me pulë 300 g" (V259a): sasia pas një emri "X me Y" i takon gjithë pjatës kur ajo gjendet; atëherë shkruhet në
 * krye, që "me" të mos e ndajë. Pa një pjatë të tillë teksti mbetet siç është.
 */
function amountFirst(part: string, list: readonly Candidate[]): string {
  const said = part.split(/\s+/)
  for (let at = 1; at < said.length; at++) {
    const tail = said.slice(at).join(' ')
    const amount = readQuantity(tail)
    if (isBare(amount) || amount.rest.length > 0) continue
    const name = said.slice(0, at).join(' ')
    return WITH.test(name) && isBare(readQuantity(name)) && dishOf(name, list) ? `${tail} ${name}` : part
  }
  return part
}

interface Read {
  text: string
  meal: MealKey | null
  day: 0 | -1
  /** "dhe" ose "and" që e ndau nga pjesa para saj; bosh kur e ndau diçka tjetër. */
  joiner: string
}

/** "Tost me proshutë dhe djathë" është një emër: pjesët që "dhe" i ndau bashkohen kur bashkë janë pjatë. */
function wholeDishes(read: readonly Read[], list: readonly Candidate[]): Read[] {
  const out: Read[] = []
  for (let at = 0; at < read.length; at++) {
    let row = read[at]
    let text = row.text
    for (let next = at + 1; next < read.length; next++) {
      const other = read[next]
      if (!other.joiner || other.meal !== row.meal || other.day !== row.day) break
      text = `${text} ${other.joiner} ${other.text}`
      if (WITH.test(text) && dishOf(amountFirst(text, list), list)) {
        row = { ...row, text }
        at = next
      }
    }
    out.push(row)
  }
  return out
}

export function readFreeText(text: string, context: FreeTextContext): TextLog {
  const log: TextLog = { foods: [], water: [], supplements: [], ownMeals: [], notUnderstood: [] }
  // Një pyetje i takon AI-së ("sa proteina më kanë mbetur?").
  if (text.includes('?')) return { ...log, notUnderstood: [text.trim()] }
  const list = candidates(context)
  const own = markOwnMeals(text, context.ownMeals ?? [])
  const mealWord = (word: string) => MEAL_WORDS.some((entry) => entry.words.some((phrase) => phrase.split(' ').includes(word)))
  const ownNames = (context.ownMeals ?? []).map((item) => ({ ref: item.ref, words: words(item.name).filter((word) => !MINE.has(word)) })).filter((item) => item.words.length > 0)
  /** Vakti i ruajtur me emrin e tij të plotë; një fjalë e vetme e emrit ("kos") është ushqimi. */
  const ownMeal = ({ rest, measure, unit, mine }: Quantity): string | null => {
    // Një peshë, një fetë ose një lugë është e një ushqimi: "3 feta bukë" nuk janë tri herë "Buka ime".
    if (measure || (unit && !unit.words.includes('porcion'))) return null
    if (rest.length === 1 && own.refs.has(rest[0])) return own.refs.get(rest[0])!
    // "Mëngjesi:" është kreu i vaktit; "Mëngjesi im" kërkon fjalën "im".
    const found = ownNames.find((item) => item.words.length === rest.length && item.words.every((word) => rest.some((other) => sameWord(other, word))) && (mine || !item.words.every(mealWord)))
    return found?.ref ?? null
  }
  const add = (part: string, meal: MealKey | null, day: 0 | -1, dish?: { item: Candidate; spare: boolean }, spoken = part): boolean => {
    const said = readQuantity(part)
    const { rest } = said
    if (rest.length === 0) return false
    const saved = ownMeal(said)
    if (saved) {
      log.ownMeals.push({ ref: saved, count: said.count ?? 1, meal, day })
      return true
    }
    // Madhësia ("e madhe", "small") nuk është pjesë e emrit, veç kur një ushqim e ka vërtet te emri.
    const plainRest = rest.filter((word) => !sizeOf(word))
    const size = rest.map(sizeOf).find(Boolean)
    if (plainRest.length === 0) return false
    if (isWater(plainRest)) {
      const ml = said.measure ? (said.count ?? 1) * said.measure.factor : (said.count ?? 1) * (said.unit?.grams ?? LIQUID_GLASS_ML)
      log.water.push({ ml: Math.round(ml), day })
      return true
    }
    // "whey" (V206): pluhuri i përdoruesit kur e ka te suplementet, përndryshe ai i Listës.
    const whey = everyday(plainRest)?.id === WHEY_ID
    const supplement =
      context.supplements.find((item) => plainRest.every((word) => normalize(item.name).split(' ').some((other) => sameWord(word, other)))) ??
      (whey ? context.supplements.find((item) => /whey|protein/.test(normalize(item.name))) : undefined)
    const dose = (amount: number) => {
      log.supplements.push({ ref: supplement!.ref, amount, meal, day })
      return true
    }
    const inGrams = () => dose(supplement!.doseGrams ? Math.max(0.5, Math.round((((said.count ?? 1) * said.measure!.factor) / supplement!.doseGrams) * 2) / 2) : 1)
    const scoops = said.unit === SCOOP || said.unit === SPOON ? supplement?.scoopsPerDose : null
    // Luga e gjellës dhe e çajit e një pluhuri të matur në gramë janë 15 dhe 5 g, jo doza (V206).
    const spoonG = said.unit === TABLESPOON || said.unit === TEASPOON ? said.unit.grams : null
    if (supplement && spoonG && (supplement.doseGrams ?? 0) >= 1) return dose(Math.round((((said.count ?? 1) * spoonG) / supplement.doseGrams!) * 100) / 100)
    if (supplement && !said.measure) return dose((said.count ?? 1) / (scoops || 1))
    if (supplement && whey && supplement.doseGrams) return inGrams()
    if (WITHOUT.has(plainRest[0])) return false
    if (said.measure && (said.count ?? 1) * said.measure.factor > MEASURE_MAX_G) return false
    const named = dish?.item ?? bestFood(rest, list)
    const partial = plainRest.filter((word) => !ENTIRE.has(normalize(word)))
    const entire = partial.length < plainRest.length
    const item = named ?? (entire ? bestFood(partial, list) : size ? bestFood(plainRest, list) : null)
    if (item) {
      // Kopja e përdoruesit e një ushqimi të Listës ka vetëm një porcion; madhësitë merren nga Lista.
      const { known } = item
      const listed = known
        ? (list.find((other) => other.food.kind === 'catalog' && other.food.food.id === known.catalogId) ?? list.find((other) => other.food.kind === 'catalog' && normalize(other.name) === normalize(item.name)))
        : undefined
      const copied = listed?.food.kind === 'catalog' ? listed.food.food : undefined
      // "Një mollë e tërë" nuk lexohet me hamendje: fjala "e tërë" njihet vetëm te pica.
      if (!named && entire && !pizzaSizes(item.food.kind === 'catalog' ? item.food.food : copied)) return false
      const found = amount(said, item, context.language, named && !dish ? undefined : size, copied, entire)
      log.foods.push({ said: own.restore(spoken), food: item.food, name: item.name, per100: item.per100, ...found, estimated: found.estimated || (dish?.spare === true && found.grams !== null), meal, day })
      return true
    }
    // "5 g kreatinë": gramët kthehen në doza; pa dozën në gramë, një dozë.
    return supplement ? inGrams() : false
  }
  const unread = (part: string) => log.notUnderstood.push(own.restore(part))

  // Vakti dhe dita: një shenjë para ushqimit vlen që aty e tutje ("në mëngjes 2 vezë, bukë"); një shenjë pas tij vlen edhe
  // për pjesët para saj në fjali, deri te shenja e mëparshme ("2 vezë dhe një fetë bukë në mëngjes").
  const read: Read[] = []
  let meal: MealKey | null = null
  let day: 0 | -1 = 0
  for (const sentence of sentencesOf(own.text)) {
    let mealFrom = read.length
    let dayFrom = read.length
    const parts = partsOf(sentence)
    let from = 0
    parts.forEach((part, index) => {
      const at = sentence.indexOf(part, from)
      const joiner = index > 0 ? (/^\s+(dhe|and)\s+$/i.exec(sentence.slice(from, at))?.[1] ?? '') : ''
      from = at + part.length
      // "Dreka e punës" është emri i një vakti të ruajtur, jo dreka.
      const clauses = ownMeal(readQuantity(part)) ? [{ text: part, meal: null, day: null, evening: false }] : clausesOf(part, context, index === parts.length - 1 && index > 0)
      for (const [order, clause] of clauses.entries()) {
        if (clause.day) {
          day = clause.day.value
          if (clause.day.after) for (const earlier of read.slice(dayFrom)) earlier.day = day
        }
        const said = clause.meal?.value ?? (clause.evening && context.meals.some((slot) => slot.key === 'dinner') ? 'dinner' : null)
        const after = clause.meal ? clause.meal.after : (clause.day?.after ?? false)
        if (said) {
          meal = said
          if (after) for (const earlier of read.slice(mealFrom)) earlier.meal = meal
        }
        read.push({ text: clause.text, meal, day, joiner: order === 0 ? joiner : '' })
        // Një shenjë para ushqimit i mban pjesët e veta; një shenjë pas tij i mbylli ato.
        if (said) mealFrom = after ? read.length : Number.MAX_SAFE_INTEGER
        if (clause.day) dayFrom = clause.day.after ? read.length : Number.MAX_SAFE_INTEGER
      }
    })
  }

  for (const clause of wholeDishes(read, list)) {
    const plain = clause.text.replace(/^[\s:,-]+|[\s:,-]+$/g, '')
    if (!plain) continue
    if (SETS.test(plain)) {
      unread(plain)
      continue
    }
    const take = (part: string) => add(part, clause.meal, clause.day)
    const ordered = amountFirst(plain, list)
    for (const part of splitAtWith(ordered).flatMap(splitAtQuantities)) {
      // Fjalët siç u thanë, edhe kur sasia kaloi në krye.
      const spoken = ordered !== plain && part === ordered ? plain : part
      const said = readQuantity(part)
      if (said.rest.length === 0 && said.count === null) continue
      // "2 feta bukë me gjalpë": pa një pjatë me këtë emër, secila anë e "me" lexohet vetëm.
      const sides = part.split(/\s(?:me|with)\s/i).map((side) => side.trim()).filter(Boolean)
      const named = (text: string) => readQuantity(text).rest.filter((word) => !sizeOf(word))
      const plated = dishOf(part, list)
      // Një pjatë e gatshme nuk hidhet si përbërës; gatimi yt po.
      const dish = context.ingredients && plated && !plated.item.known ? null : plated
      if (sides.length < 2 || ownMeal(said) !== null || dish) {
        if (add(part, clause.meal, clause.day, dish ?? undefined, spoken)) continue
        const drink = part.replace(PLAIN_DRINK, '')
        if (drink !== part && bestFood(named(drink), list)?.drink && take(drink)) continue
        unread(spoken)
      } else {
        const from = log.foods.length
        for (const side of sides) if (!take(side)) unread(side)
        log.foods.splice(from, Infinity, ...once(log.foods.slice(from)))
      }
    }
  }
  return log
}

const SAME_CHOICE: Record<string, string[]> = {
  gjysma: ['gjysme', 'gjysem', 'gjysmen'],
  'e tera': ['tera', 'te tera', 'e gjitha', 'e tere', 'tere', 'te teren', 'teren', 'e gjithe', 'te gjithen'],
  half: ['a half'],
  whole: ['all', 'the whole one'],
}

/**
 * Përgjigjja te "Sa {ushqim} hëngre?" kur është vetëm një sasi: "150 g", "150" ose "2 feta" sipas porcioneve që u
 * ofruan. null: përgjigjja thotë diçka tjetër dhe lexohet si një mesazh i ri.
 */
export function answerGrams(answer: string, options: readonly { label: string; grams: number }[]): { grams: number; portion: string } | null {
  // Zgjedhja me fjalë ("gjysma", "e tëra", V248).
  const plain = normalize(answer)
  const named = options.find((option) => option.label && [normalize(option.label), ...(SAME_CHOICE[normalize(option.label)] ?? [])].includes(plain))
  if (named) return { grams: named.grams, portion: named.label }
  const said = readQuantity(answer)
  if (said.rest.length > 0 || said.count === null || said.count <= 0) return null
  if (said.measure) return { grams: round(said.count * said.measure.factor), portion: '' }
  // "2 lugë" i përgjigjet edhe porcionit "1 lugë gjelle".
  const spoon = (unit: Unit | null) => (unit === TABLESPOON ? SPOON : unit)
  const own = options.flatMap((option) => {
    const parsed = readQuantity(option.label)
    return parsed.count && spoon(parsed.unit) === spoon(said.unit) && parsed.rest.length === 0 && option.label ? [option.grams / parsed.count] : []
  })
  if (own.length > 0) return { grams: round(said.count * own[0]), portion: said.phrase }
  // Një numër i thatë është gramë, jo copë: "150". Nën 10 nuk është as njëra, as tjetra.
  return said.unit === null && said.count >= 10 ? { grams: round(said.count), portion: '' } : null
}

/** Fjalët që thonë një suplement pa e pasur përdoruesi te lista. */
const SUPPLEMENT_WORDS = ['kreatine', 'creatine', 'whey', 'vitamina', 'vitamin', 'omega', 'magnez', 'magnesium', 'zink', 'zinc']

/**
 * Fusha "Çfarë hëngre?" (V206): a i takon teksti kutisë? Po kur ka sasi ose madhësi, disa ushqime (edhe me "me"), folje
 * ngrënieje, ujë, suplement, vakt ose ditë, set ose pyetje. Një emër i vetëm pa sasi shkon te kërkimi. `joins` false: pa
 * rregullin e "me" (`joinedOnly`).
 */
export function readsInBox(text: string, supplements: readonly string[] = [], joins = true): boolean {
  if (text.includes('?') || SETS.test(text)) return true
  if (sentencesOf(text).flatMap(partsOf).length > 1) return true
  // Kërkimi i do të gjitha fjalët te një emër: "kos me mjaltë" dhe "hëngra byrek" do të dilnin bosh.
  if ((joins && WITH.test(text)) || tokens(text).some((word) => EATING.has(normalize(word)))) return true
  const { count, measure, unit, rest } = readQuantity(text)
  if (count !== null || measure || unit) return true
  if (rest.length === 0) return false
  if (rest.some(sizeOf) || isWater(rest)) return true
  // "E gjithë pica": sasi e thënë pa numër.
  if (rest.some((word) => ENTIRE.has(word)) && rest.some((word) => everyday([word])?.id === PIZZA_ID)) return true
  if (rest.some((word) => SUPPLEMENT_WORDS.includes(word))) return true
  if (supplements.some((name) => rest.every((word) => normalize(name).split(' ').some((other) => sameWord(word, other))))) return true
  const said = ` ${normalize(text)} `
  const marks = [...MEAL_WORDS, ...DAY_WORDS].flatMap((entry) => entry.words).filter((phrase) => said.includes(` ${phrase} `))
  // "Zemër pule" është mish, dhe "darka" vetëm është një emër.
  return marks.some((phrase) => !phrase.startsWith('zem') && said.trim() !== phrase)
}

/** Teksti shkon te kutia vetëm për shkak të "me"/"with": kur ushqimet e tua ose Lista e kanë atë emër, shkon te kërkimi. */
export const joinedOnly = (text: string, supplements: readonly string[] = []) => WITH.test(text) && !readsInBox(text, supplements, false)

/** Enët që nuk janë emri i ushqimit: "1 shishe birrë" kërkon "birrë". */
const CONTAINERS = new Set(['shishe', 'bustine', 'pako', 'pakete', 'qese', 'kanace', 'kanoce', 'kavanoz', 'kuti', 'pint', 'pints', 'bottle', 'bottles', 'can', 'cans', 'pack', 'packs', 'packet', 'packets', 'jar', 'jars', 'sachet', 'sachets'])

/**
 * Emrat për kërkimin e ushqimeve nga një tekst që kutia nuk e lexoi, nga më i plotit: ushqimi i parë pa sasi, njësi, enë,
 * madhësi, vakt, ditë dhe folje; pastaj ana para "me"/"with"; pastaj fjala e parë ("supë me mish" → "supë me mish",
 * "supë"). "Kërko te ushqimet" merr të parin që gjen diçka.
 */
export function foodQueries(text: string): string[] {
  const spoken = tokens(sentencesOf(text).flatMap(partsOf)[0] ?? '')
  const plain = spoken.map((word) => normalize(word))
  const marked = new Set<number>()
  for (const { words: phrases } of [...MEAL_WORDS, ...DAY_WORDS]) {
    for (const phrase of phrases) {
      plain.forEach((word, at) => {
        if (!phraseAt(plain, phrase, at) || (word.startsWith('zem') && HEARTS.has(plain[at + 1] ?? ''))) return
        const from = at > 0 && NEW_MEAL.test(plain[at - 1]) ? at - 1 : at
        for (let index = from; index < at + phrase.split(' ').length; index++) marked.add(index)
      })
    }
  }
  const food = spoken.filter((_, index) => !marked.has(index))
  const kept = new Set(readQuantity(food.join(' ')).rest.filter((word) => !sizeOf(word)))
  const named = food.filter((word) => kept.has(normalize(word)) && !CONTAINERS.has(normalize(word)))
  // "me" dhe "with" mbeten te emri i plotë, vetëm kur kanë ushqim nga të dyja anët.
  const full = food.filter((word, at) => named.includes(word) || (/^(me|with)$/i.test(word) && food.slice(0, at).some((other) => named.includes(other)) && food.slice(at + 1).some((other) => named.includes(other))))
  const joint = full.findIndex((word) => /^(me|with)$/i.test(word))
  const side = joint < 0 ? full : full.slice(0, joint)
  return [...new Set([full.join(' '), side.join(' '), side[0] ?? ''].filter(Boolean))]
}

/** Emri pa "me" dhe pa atë që vjen pas saj; pa emër, teksti siç është. */
export function foodQuery(text: string): string {
  const [full, side] = foodQueries(text)
  if (full === undefined) return text.trim()
  return WITH.test(` ${full} `) ? side : full
}

/** Setet dhe pyetjet i lexon vetëm serveri (V206): gabimi e thotë këtë, jo këshillën e sasisë. */
export const waitsForServer = (text: string) => text.includes('?') || SETS.test(text) || /^\s*(sa|[çc]far[eë]|how|what|should)\s/i.test(text)
