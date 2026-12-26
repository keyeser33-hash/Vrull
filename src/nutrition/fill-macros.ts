import type { PortionUnit } from './jim'
import { MAX_PORTION_KCAL } from '@/catalog/portion'
import { isPowderUnit, PLAN_ITEM_MAX_G, PLAN_POWDER_MAX_SCOOPS } from './my-plan'
import type { Macros } from './targets'

// Plotëso makrot (V2-E3-28c, SPEC §0.3h, GLOSSARY): propozime për proteinën që mbetet nga një listë ushqimesh, pa AI dhe
// pa rrjet. Çdo propozim ka 1–2 ushqime në porcione të plota (një lugë, një gotë, një kanoçe; pa porcion, hapa 10 g) dhe
// nuk kalon kalorit që mbeten. Renditja: sa e mbush proteinën, pastaj më pak kalori; deri në 3 propozime, secili me një
// ushqim kryesor tjetër. Pa UI dhe pa bazë; burimet i mbledh `data/fill-foods.ts`.

export type FillSource = 'supplement' | 'plan' | 'own'

/** Një ushqim që mund të propozohet: vlerat për 100 g dhe njësia e një porcioni. */
export interface FillFood {
  foodId: string
  name: string
  source: FillSource
  /** `foods.source_id`, që emri i ushqimeve të planit të përkthehet (`foodName`). */
  sourceId: string | null
  per100: Macros
  /** Gramët e një porcioni (1 lugë, 1 gotë, 1 kanoçe); pa të, shtohet me hapa 10 g. */
  servingG: number | null
  servingLabel: string | null
  /** Njësia e planit (`cup`, `slice`…), që numri të shkruhet si te Plani im; null për ushqimet e tjera. */
  unit: PortionUnit | null
}

export interface FillItem {
  food: FillFood
  /** Sa porcione (ose hapa 10 g). */
  count: number
  grams: number
  kcal: number
  proteinG: number
}

export interface FillProposal {
  items: FillItem[]
  kcal: number
  proteinG: number
  /** Pjesa e proteinës që mbetet dhe që mbushet, 0–1. */
  coverage: number
  /** Kalorit që mbeten pas propozimit (jo negative). */
  kcalLeft: number
  /** Burimi i ushqimit kryesor. */
  source: FillSource
}

/** ok: ka propozime ose nuk futet asnjë ushqim; proteinDone: proteina u mbush; noKcal: s'ka kalori; noFoods: s'ka ushqime. */
export type FillStatus = 'ok' | 'proteinDone' | 'noKcal' | 'noFoods'

export interface FillResult {
  status: FillStatus
  proposals: FillProposal[]
}

/** Sa sjellin vaktet e planit që vijnë sot (të paregjistruara dhe jo të kaluara). */
export interface PlanAhead {
  kcal: number
  proteinG: number
  meals: number
}

/** Nën këtë mungesë proteine, vaktet e planit që vijnë e mbushin vetë dhe nuk propozohet asgjë. */
export const PLAN_COVERS_G = 5

/**
 * Sa mbush Plotëso makrot: atë që mbetet pa vaktet e planit që vijnë. Në mbrëmje (pa vakte përpara) është gjithë sa mbetet;
 * gjatë ditës është ajo që mungon nga vaktet e kaluara pa u regjistruar, jo një ditë e tërë në një vakt.
 * `plan`: 'covers' kur vaktet që vijnë e mbushin proteinën; 'noRoom' kur mungon proteinë, por vaktet që vijnë i marrin
 * tashmë kalorit që mbeten (një shtesë do t'i kalonte).
 */
export function fillTarget(left: { kcal: number; proteinG: number }, ahead: PlanAhead): { kcal: number; proteinG: number; plan: 'covers' | 'noRoom' | null } {
  const proteinG = left.proteinG - ahead.proteinG
  const kcal = left.kcal - ahead.kcal
  // Pa vakte përpara, me proteinën e mbushur ose pa kalori fare, flet `fillMacros` (u mbush, mbaruan).
  if (ahead.meals === 0 || left.proteinG <= PLAN_COVERS_G || left.kcal <= 0) return { kcal, proteinG, plan: null }
  if (proteinG <= PLAN_COVERS_G) return { kcal, proteinG, plan: 'covers' }
  return { kcal, proteinG, plan: kcal <= 0 ? 'noRoom' : null }
}

export const MAX_PROPOSALS = 3
/** Hapi i ushqimeve pa porcion. */
export const STEP_GRAMS = 10
/** Kufijtë e hapave 10 g (ushqimi kryesor, ushqimi i dytë): 300 g dhe 120 g. */
const MAX_MAIN = 30
const MAX_SECOND = 12
/** Një ushqim me porcion propozohet jo më shumë se 4 herë (3 si i dyti) dhe jo mbi 350 g: jo "13 të bardha vezë". */
const MAX_SERVINGS_MAIN = 4
const MAX_SERVINGS_SECOND = 3
const MAX_ITEM_G = PLAN_ITEM_MAX_G
/** Sa mbi proteinën që mbetet lejohet një propozim (bordi: 2 kanoçe ton me 74 g nuk propozohen kur mbeten 46 g). */
export const OVERSHOOT = 1.25
const EPS = 1e-9
/** Sa mund të jetë një artikull i propozimit (V205): kaloritë (si porcioni i gatshëm, V174), djathi, mishi dhe peshku. */
export const MAX_ITEM_KCAL = MAX_PORTION_KCAL
export const MAX_CHEESE_G = 60
export const MAX_MEAT_G = 200

/**
 * Lloji nga emri (shqip ose anglisht, pa theksa) dhe nga çelësi i planit: ushqimet e përdoruesit, kopjet e Listës dhe
 * ato të planit nuk kanë një grup të përbashkët. Gjiza hahet me filxhan dhe nuk është djathë për këtë kufi.
 */
const CHEESE = /\b(djath\w*|cheese\w*|mocarel\w*|mozzarel\w*|feta|kackavall\w*|parmesan\w*|parmigiano|cheddar|gouda)\b/
/**
 * "Në feta" është i prerë, dhe çfarë vjen pas "me/with" është pjesë e një pjate ("Tost me proshutë dhe djathë"):
 * asnjëra nuk e bën ushqimin djathë. "Djathë i bardhë me pak yndyrë" mbetet djathë, sepse emri vjen para.
 */
const CHEESE_ASIDE = /\b(ne|in) feta\b|\b(me|with)\b.*/g
const NOT_CHEESE = /\b(cottage|gjiz\w*|cheesecake)\b/
const MEAT = /\b(mish\w*|pule|pula|gjoks\w*|kofshe\w*|gjel|gjeli|gjeldet\w*|vic|vici|derr|derri|qengj\w*|bizon\w*|proshut\w*|sallam\w*|suxhuk\w*|qofte\w*|biftek\w*|peshk\w*|ton|toni|salmon\w*|troft\w*|tilapia|karkalec\w*|gaforr\w*|levrek\w*|koce|sardel\w*|chicken|turkey|beef|veal|pork|ham|lamb|meat|steak|fish|tuna|trout|shrimp|prawns?|crab|cod|bison|sausage)\b/
const NOT_MEAT = /\b(veze\w*|egg\w*|vaj|oil|supe|soup)\b/
const MEAT_KEYS = /^(jim:(tuna|salmon)|vrull:(chicken_breast|beef)|pdf:(chicken_breast|chicken_thigh|turkey_breast|ground_turkey|ground_beef|tri_tip|flank_steak|pork_tenderloin|bison|trout|tilapia|shrimp|crab|deli_turkey|deli_ham|deli_roast_beef))$/
const CHEESE_KEYS = /^(jim:american_cheese|vrull:white_cheese|pdf:light_cheese)$/

/** Gramët më të shumtë të një artikulli: kufiri i vaktit, i llojit dhe i kalorive. */
export function itemCapG(food: Pick<FillFood, 'name' | 'sourceId' | 'per100'>): number {
  const name = food.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  const key = food.sourceId ?? ''
  const cheese = CHEESE_KEYS.test(key) || (CHEESE.test(name.replace(CHEESE_ASIDE, ' ')) && !NOT_CHEESE.test(name))
  const meat = MEAT_KEYS.test(key) || (MEAT.test(name) && !NOT_MEAT.test(name))
  const byKcal = food.per100.kcal > 0 ? (MAX_ITEM_KCAL * 100) / food.per100.kcal : Number.POSITIVE_INFINITY
  return Math.min(MAX_ITEM_G, cheese ? MAX_CHEESE_G : meat ? MAX_MEAT_G : MAX_ITEM_G, byKcal)
}

interface Option {
  food: FillFood
  unitG: number
  unitKcal: number
  unitProtein: number
  /** true kur njësia është porcioni i ushqimit, jo hapi 10 g. */
  serving: boolean
}

/** Pluhuri i proteinës: suplementi, ose ushqimi i planit me lugë. */
const isPowder = (food: FillFood) => food.source === 'supplement' || isPowderUnit(food.unit)

/** Sa porcione lejohen për këtë ushqim: hapat 10 g sipas `steps`, porcionet sipas `servings`, gjithmonë ≤ 350 g; pluhuri deri në 2 lugë (V145, 18). */
const capOf = (option: Option, steps: number, servings: number) =>
  Math.max(0, Math.min(option.serving ? (isPowder(option.food) ? Math.min(servings, PLAN_POWDER_MAX_SCOOPS) : servings) : steps, Math.floor(itemCapG(option.food) / option.unitG + EPS)))

const finite = (value: number) => Number.isFinite(value)
const round2 = (value: number) => Math.round(value * 100) / 100

function optionOf(food: FillFood): Option | null {
  const { kcal, proteinG } = food.per100
  if (!finite(kcal) || !finite(proteinG) || kcal < 0 || proteinG <= 0) return null
  // Një porcion mbi kufirin (kanaçe e madhe, 250 g djathë) matet me hapa 10 g.
  const serving = food.servingG !== null && finite(food.servingG) && food.servingG > 0 && (isPowder(food) || food.servingG <= itemCapG(food) + EPS)
  const unitG = serving && food.servingG !== null ? food.servingG : STEP_GRAMS
  return { food, unitG, unitKcal: (kcal * unitG) / 100, unitProtein: (proteinG * unitG) / 100, serving }
}

const itemOf = (option: Option, count: number): FillItem => ({
  food: option.food,
  count,
  grams: round2(option.unitG * count),
  kcal: option.unitKcal * count,
  proteinG: option.unitProtein * count,
})

/**
 * Numri më i madh i porcioneve që futet në kalori dhe nuk e kalon proteinën e nevojshme më shumë se `OVERSHOOT`.
 * Porcioni i parë lejohet gjithmonë kur futet në kalori (një lugë për 10 g proteinë që mbeten); më shumë se ai që e mbush
 * proteinën nuk ka kuptim. `ceiling` është proteina më e madhe që lejohet për këtë ushqim.
 */
function maxCount(option: Option, kcalLeft: number, proteinLeft: number, ceiling: number, cap: number, atLeastOne: boolean): number {
  const affordable = option.unitKcal <= EPS ? cap : Math.floor((kcalLeft + EPS) / option.unitKcal)
  const needed = Math.ceil(proteinLeft / option.unitProtein - EPS)
  const allowed = Math.floor(ceiling / option.unitProtein + EPS)
  return Math.max(0, Math.min(affordable, needed, atLeastOne ? Math.max(1, allowed) : allowed, cap))
}

interface Candidate {
  items: FillItem[]
  kcal: number
  proteinG: number
  coverage: number
}

/** Mbulimi i rrumbullakosur në 1 %, që dy propozime pothuajse të barabarta të ndahen nga kaloritë. */
const percent = (candidate: Candidate) => Math.round(candidate.coverage * 100)

/** Më e mira është ajo që mbush më shumë proteinë, pastaj ajo me më pak kalori. */
const better = (a: Candidate, b: Candidate) => percent(a) > percent(b) || (percent(a) === percent(b) && a.kcal < b.kcal - EPS)

function candidate(items: FillItem[], proteinLeft: number): Candidate {
  const proteinG = items.reduce((sum, item) => sum + item.proteinG, 0)
  return { items, kcal: items.reduce((sum, item) => sum + item.kcal, 0), proteinG, coverage: Math.min(1, proteinG / proteinLeft) }
}

export function fillMacros(left: { proteinG: number; kcal: number }, foods: readonly FillFood[]): FillResult {
  if (!finite(left.proteinG) || left.proteinG <= EPS) return { status: 'proteinDone', proposals: [] }
  if (!finite(left.kcal) || left.kcal <= EPS) return { status: 'noKcal', proposals: [] }
  const seen = new Set<string>()
  const options = foods.flatMap((food) => {
    if (seen.has(food.foodId)) return []
    seen.add(food.foodId)
    const option = optionOf(food)
    return option ? [option] : []
  })
  if (foods.length === 0) return { status: 'noFoods', proposals: [] }

  const proteinLeft = left.proteinG
  // Më i miri për çdo grup ushqimesh: {A, B} dhe {B, A} janë një propozim (V205).
  const bySet = new Map<string, Candidate>()
  const keep = (entry: Candidate) => {
    const key = entry.items.map((item) => item.food.foodId).sort().join('+')
    const current = bySet.get(key)
    if (!current || better(entry, current)) bySet.set(key, entry)
  }

  for (const main of options) {
    const mostMain = maxCount(main, left.kcal, proteinLeft, proteinLeft * OVERSHOOT, capOf(main, MAX_MAIN, MAX_SERVINGS_MAIN), true)
    if (mostMain < 1) continue
    // Vetëm: sa më shumë porcione që futen, por jo më shumë se sa e mbushin proteinën.
    const single = candidate([itemOf(main, mostMain)], proteinLeft)
    keep(single)
    if (single.coverage >= 1 - EPS) {
      // Një ushqim që e mbush vetë nuk ka nevojë për të dytin, por një numër më i vogël porcionesh me një shtesë
      // mund të kushtojë më pak kalori; kjo shmanget që propozimi të mos bëhet i çuditshëm.
      continue
    }
    for (const second of options) {
      if (second.food.foodId === main.food.foodId) continue
      for (let k1 = 1; k1 <= mostMain; k1++) {
        const rest = left.kcal - main.unitKcal * k1
        const proteinRest = proteinLeft - main.unitProtein * k1
        const mostSecond = maxCount(second, rest, Math.max(proteinRest, EPS), proteinLeft * OVERSHOOT - main.unitProtein * k1, capOf(second, MAX_SECOND, MAX_SERVINGS_SECOND), false)
        for (let k2 = 1; k2 <= mostSecond; k2++) {
          const items = [itemOf(main, k1), itemOf(second, k2)]
          // Ushqimi kryesor është ai me më shumë proteinë në propozim.
          if (items[1].proteinG > items[0].proteinG + EPS) continue
          const pair = candidate(items, proteinLeft)
          if (pair.kcal > left.kcal + EPS) continue
          // Të dytin e shton vetëm kur e rrit mbulimin me të paktën 1 %.
          if (percent(pair) < percent(single) + 1) continue
          keep(pair)
        }
      }
    }
  }

  // Ushqimi i dytë mund të ketë më shumë proteinë se i pari te lista; ushqimi kryesor është gjithmonë `items[0]`.
  // Secili propozim ka një ushqim kryesor tjetër.
  const mains = new Set<string>()
  const proposals = [...bySet.values()]
    .sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0))
    .filter((entry) => !mains.has(entry.items[0].food.foodId) && !!mains.add(entry.items[0].food.foodId))
    .slice(0, MAX_PROPOSALS)
    .map((entry): FillProposal => ({ items: entry.items, kcal: entry.kcal, proteinG: entry.proteinG, coverage: entry.coverage, kcalLeft: Math.max(0, left.kcal - entry.kcal), source: entry.items[0].food.source }))
  return { status: 'ok', proposals }
}
