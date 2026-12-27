import { type CoachAnswer, type ContextFood, type ContextSupplement, type Draft, NO_FOOD_IN_PHOTO, PARSE_ERRORS, type ParseErrorCode, type ParseMealKey, type ParseRequest } from '../../supabase/functions/log-parse/shared'
import { type BoxExercise, logSets, resolveSets, type TrainingRefs, workoutContext } from './ai-box-training'
import { coachFacts } from './ai-coach'
import { createCustomFood, type Food, isRemovedFood, keptFoods, planServingText, recentFoods, saveCatalogFood, searchFoods } from './foods'
import type { MonthSpend } from './pdf-import'
import { currentFoodDate, logFood, logServing, nutritionDay, planFoodId } from './nutrition'
import { ownMeals, portionGrams } from './own-meals'
import { isQuickFood, recentPortions } from './quick-food'
import type { LocalStore } from './store'
import { setSupplementTaken, type Supplement, supplementList } from './supplements'
import { addWater } from './water'
import type { CatalogLanguage } from '@/catalog/names'
import { type CatalogIndex, searchCatalog } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { foodName, mealName, portionText, supplementDose, supplementName } from '@/i18n/domain'
import { localDate, shiftDate } from '@/lib/calendar'
import { currentI18n, type I18n } from '@/i18n'
import { type FreeTextContext, readFreeText, type TextLog } from '@/nutrition/free-text'
import { macrosFor } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import { VRULL_FOODS, vrullKey } from '@/nutrition/vrull-plan'
import type { Macros } from '@/nutrition/targets'

// Kutia e AI-së në telefon (V40, V2-E2-13; SPEC §9 "Kutia e AI-së"): konteksti që dërgohet te funksioni
// log-parse, drafti me vaktin dhe makrot e zgjidhura në telefon, ndryshimet e përdoruesit dhe regjistrimi
// pas "Regjistro të gjitha". Asgjë nuk shkruhet në bazë para regjistrimit.

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
/** Çelësat e vakteve të funksionit janë ata të app-it (kontroll në kohën e build-it). */
const SAME_MEAL_KEYS: Same<MealKey, ParseMealKey> = true
void SAME_MEAL_KEYS

/** Ku shkon një referencë e kontekstit ("f3"): ushqimi i planit, ose një rresht te foods. */
export type FoodTarget = { kind: 'plan'; food: string } | { kind: 'food'; id: string } | { kind: 'catalog'; food: CatalogFood; language: CatalogLanguage } | { kind: 'new' }

interface KnownFood {
  target: Extract<FoodTarget, { kind: 'plan' | 'food' }>
  name: string
  per100: Macros
  /** Porcioni si njësi ("1 fetë" · 32 g), për leximin pa AI (V177); null pa porcion. */
  portion: { label: string; grams: number } | null
  /** Burimi te `foods`: me të gjendet rreshti i një ushqimi të planit pa u krijuar. */
  sourceId: string | null
}

export interface BoxRefs {
  foods: Map<string, KnownFood>
  /** `doseGrams`: sa gramë ka një dozë, kur dihet, që "10 g kreatinë" të lexohet si dy doza (V177). */
  supplements: Map<string, { id: string; name: string; timing: MealKey[]; doseGrams: number | null; scoopsPerDose: number | null }>
}

export interface BoxContext {
  request: Omit<ParseRequest, 'text' | 'history'>
  /** Orët e suplementeve jashtë vakteve të ditës (V198): telefoni i njeh në tekst; AI-së i shkojnë vetëm vaktet. */
  supplementHours: MealKey[]
  refs: BoxRefs
  training: TrainingRefs
}

/** Sa ushqime të njohura dërgohen: plani i sotëm, pastaj të përdorurat së fundi. */
const RECENT_FOODS = 80

const pad = (value: number) => String(value).padStart(2, '0')
const clockOf = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

const gramsPerDose = ({ doseUnit, doseAmount, scoopG }: Pick<Supplement, 'doseUnit' | 'doseAmount' | 'scoopG'>): number | null =>
  doseUnit === 'g' ? doseAmount : doseUnit === 'mg' ? doseAmount / 1000 : doseUnit === 'scoop' && scoopG ? scoopG * doseAmount : null

/** Një ushqim i ruajtur siç e njeh kutia. Makrot e shpejta janë një vakt i tërë (serving_g 100): një porcion. */
function knownFood(food: Food, t: I18n['t']): KnownFood {
  const label = isQuickFood(food.sourceId) ? t('food.quick.serving') : food.servingLabel
  return {
    target: { kind: 'food', id: food.id },
    name: foodName(t, { name: food.name, sourceId: food.sourceId }),
    per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
    portion: label && food.servingG ? { label, grams: food.servingG } : null,
    sourceId: food.sourceId,
  }
}

/**
 * A e ka këtë emër si një ushqim të vetëm kërkimi, dhe e lexon kutia si një (V206): "lakror me hithra" po, "kos me
 * çokollatë" jo, edhe pse kërkimi gjen një çokollatë me kokos.
 */
export async function findsDish(store: LocalStore, text: string, catalog: CatalogIndex, { lang, t }: Pick<I18n, 'lang' | 't'>): Promise<boolean> {
  if (!(await findsFood(store, text, catalog, t))) return false
  const own = await searchFoods(store, text, (food) => foodName(t, food))
  const known = own.map((food) => ({ ref: food.id, name: foodName(t, food), per100: food, portion: null }))
  return readFreeText(text, { language: lang, known, catalog: catalog.foods, supplements: [], meals: [] }).foods.length === 1
}

/** A jep kërkimi i ushqimeve diçka për këtë emër, te ushqimet e tua ose te Lista (V206). */
export async function findsFood(store: LocalStore, query: string, catalog: CatalogIndex, t: I18n['t']): Promise<boolean> {
  const own = await searchFoods(store, query, (food) => foodName(t, food))
  return own.length > 0 || searchCatalog(catalog, query, { limit: 1 }).length > 0
}

/** Konteksti i kutisë për ditën e ushqimit të tanishme (V46): vaktet, ushqimet dhe suplementet e përdoruesit. */
export async function boxContext(store: LocalStore, now: Date, i18n: I18n): Promise<BoxContext> {
  const { lang, t, fmt } = i18n
  const date = await currentFoodDate(store, now)
  // Stërvitja ndjek kalendarin, ushqimi ditën e ushqimit (V46).
  const [day, recent, supplements, training, facts] = await Promise.all([nutritionDay(store, date, now), recentFoods(store, RECENT_FOODS), supplementList(store), workoutContext(store, localDate(now), i18n), coachFacts(store, now, i18n)])
  const refs: BoxRefs = { foods: new Map(), supplements: new Map() }
  const foods: ContextFood[] = []
  const seen = new Set<string>()
  const addFood = (food: KnownFood, portion: string | null) => {
    const key = plain(food.name)
    if (seen.has(key)) return
    seen.add(key)
    const ref = `f${foods.length + 1}`
    refs.foods.set(ref, food)
    foods.push({ ref, name: food.name, portion })
  }
  for (const slot of day.meals) {
    for (const line of slot.template) {
      // Pluhuri i planit është suplement (V39): kutia e njeh te suplementet.
      if (line.food === 'protein') continue
      const { item } = line
      // Domatja dhe patatja plani i mat me gramë, por numërohen (V204).
      const counted = item.unit === 'gram' ? planServingText(line.sourceId) : null
      const portion = item.unit === 'gram' ? (counted ? `${counted.label} = ${fmt.unit(counted.grams, 'g')}` : null) : `${portionText(t, fmt, { unit: item.unit, count: 1 })} = ${fmt.unit(item.unitGrams, 'g')}`
      const target: KnownFood['target'] = line.food.startsWith('food:') ? { kind: 'food', id: line.food.slice('food:'.length) } : { kind: 'plan', food: line.food }
      addFood(
        {
          target,
          name: foodName(t, { name: line.name, sourceId: line.sourceId }),
          per100: item.per100,
          portion: item.unit === 'gram' ? counted : { label: portionText(t, fmt, { unit: item.unit, count: 1 }), grams: item.unitGrams },
          sourceId: line.sourceId,
        },
        portion,
      )
    }
  }
  for (const food of recent) {
    if (food.sourceId?.startsWith('supplement:')) continue
    // Që AI-ja ta numërojë si porcion, edhe makrot e shpejta.
    const known = knownFood(food, t)
    addFood(known, known.portion ? `${known.portion.label} = ${fmt.unit(known.portion.grams, 'g')}` : null)
  }

  const contextSupplements: ContextSupplement[] = supplements
    .filter((supplement) => supplement.enabled)
    .map((supplement, index) => {
      const ref = `s${index + 1}`
      const name = supplementName(t, supplement.name)
      refs.supplements.set(ref, {
        id: supplement.id,
        name,
        timing: supplement.timing,
        doseGrams: gramsPerDose(supplement),
        scoopsPerDose: supplement.doseUnit === 'scoop' ? supplement.doseAmount : null,
      })
      const amount = supplementDose(t, supplement.name, supplement.doseText, {
        amount: supplement.doseAmount,
        unit: supplement.doseUnit,
        fmt,
      })
      return {
        ref,
        name,
        dose: supplement.scoopG && supplement.doseUnit === 'scoop' ? `${amount} = ${fmt.unit(supplement.scoopG * supplement.doseAmount, 'g')}` : amount,
      }
    })

  return {
    request: {
      date,
      time: clockOf(now),
      context: {
        language: lang === 'en' ? 'en' : 'sq',
        meals: day.meals.map((slot) => ({
          key: slot.meal,
          name: mealName(t, slot.meal, day.meals),
          time: slot.time,
        })),
        foods,
        supplements: contextSupplements,
        workouts: training.workouts,
      },
      facts,
    },
    supplementHours: day.supplementHours.map((hour) => hour.meal),
    refs,
    training: training.refs,
  }
}

const minutes = (clock: string) => {
  const [hours, mins] = clock.split(':').map(Number)
  return hours * 60 + mins
}

/** Vakti i orarit më afër orës (rrethi i 24 orëve: 23:55 është afër 00:30); null pa vakte. */
export function nearestMeal(slots: readonly { meal: MealKey; time: string }[], clock: string): MealKey | null {
  let best: { meal: MealKey; distance: number } | null = null
  for (const slot of slots) {
    const gap = Math.abs(minutes(slot.time) - minutes(clock))
    const distance = Math.min(gap, 24 * 60 - gap)
    if (!best || distance < best.distance) best = { meal: slot.meal, distance }
  }
  return best?.meal ?? null
}

export interface BoxFood {
  key: string
  said: string
  name: string
  target: FoodTarget
  isNew: boolean
  per100: Macros
  /** null: pret përgjigjen e pyetjes. */
  grams: number | null
  portion: string
  estimated: boolean
  options: { label: string; grams: number }[]
  meal: MealKey
  date: string
  macros: Macros
  /** Makrot e shpejta: 100 "gramë" janë një porcion, dhe ekrani tregon porcionet. */
  quick?: boolean
  /** "Dje" e thënë që ra te dita e hapur pas mesnate (V248): kutia e një dite tjetër nuk e zhvendos. */
  saidDay?: boolean
  /** Rresht i një vakti të ruajtur (V178e): e njeh vetëm telefoni, ndaj mbetet siç është edhe kur pjesa tjetër shkon te AI-ja. */
  own?: boolean
}

export interface BoxWater {
  key: string
  ml: number
  date: string
  /** Ora e thënë, ose null (koha e regjistrimit). */
  time: string | null
  saidDay?: boolean
}

export interface BoxSupplement {
  key: string
  supplementId: string
  name: string
  amount: number
  meal: MealKey
  date: string
  saidDay?: boolean
}

export interface BoxDraft {
  foods: BoxFood[]
  water: BoxWater[]
  supplements: BoxSupplement[]
  exercises: BoxExercise[]
  answer: CoachAnswer | null
  notUnderstood: string[]
  /** Ku shkojnë setet (seancat dhe slotet e kontekstit kur u dërgua mesazhi). */
  training: TrainingRefs
}

export type { BoxExercise }

const ZERO: Macros = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }
const withMacros = (row: Omit<BoxFood, 'macros'>): BoxFood => ({
  ...row,
  macros: row.grams === null ? ZERO : macrosFor(row.per100, row.grams),
})

const previousDate = (date: string) => shiftDate(date, -1)

let nextKey = 0
const newKey = (kind: string) => `${kind}-${++nextKey}`

/**
 * Drafti i funksionit me vaktin dhe datën e çdo rreshti (SPEC §9: vakti i thënë, ose vakti më i afërt i orës,
 * ose i radhës; suplementi pa orë merr vaktin e vet në plan) dhe me makrot nga vlerat e telefonit.
 */
export async function resolveDraft(store: LocalStore, draft: Draft, box: BoxContext, now: Date): Promise<BoxDraft> {
  const today = box.request.date
  // Pas mesnate, para se të ndërrohet dita e ushqimit (V46), "dje" është ende dita e hapur (V248), edhe kur e lexon AI-ja.
  // Setet ndjekin kalendarin.
  const open = localDate(now) !== today
  const onFoodDay = <T extends { day: 0 | -1 }>(rows: readonly T[]) => rows.map((row): T & { saidDay?: boolean } => (open && row.day === -1 ? { ...row, day: 0, saidDay: true } : row))
  const logged = { foods: onFoodDay(draft.foods), water: onFoodDay(draft.water), supplements: onFoodDay(draft.supplements) }
  const said = ({ saidDay }: { saidDay?: boolean }) => (saidDay ? { saidDay } : {})
  const yesterday = previousDate(today)
  const [todayDay, yesterdayDay] = await Promise.all([
    nutritionDay(store, today, now),
    [...logged.foods, ...logged.water, ...logged.supplements].some((row) => row.day === -1) ? nutritionDay(store, yesterday, now) : null,
  ])
  const nowClock = clockOf(now)
  // Një suplement ka edhe orët e veta jashtë vakteve të ditës (V198).
  const pick = (day: -1 | 0, meal: MealKey | null, time: string | null, preferred: readonly MealKey[] = [], supplementId?: string): MealKey => {
    const asked = day === -1 ? yesterdayDay! : todayDay
    const slots = [...asked.meals, ...asked.supplementHours.filter((hour) => hour.supplements.some((item) => item.id === supplementId))]
    if (meal && slots.some((slot) => slot.meal === meal)) return meal
    // "Kos para gjumit" kur para gjumit merret vetëm një suplement: vakti më afër asaj ore. Një suplement tjetër ("whey dhe
    // kreatinë para gjumit") mbetet te koha e vet, ku e presin rripi dhe rikujtuesi.
    const hour = supplementId ? undefined : asked.supplementHours.find((slot) => slot.meal === meal)
    if (hour) return nearestMeal(asked.meals, hour.time) ?? 'lunch'
    if (time) return nearestMeal(slots, time) ?? 'lunch'
    const own = slots.filter((slot) => preferred.includes(slot.meal))
    if (own.length) return nearestMeal(own, nowClock)!
    if (day === 0 && todayDay.next) return todayDay.next.meal
    return nearestMeal(slots, nowClock) ?? 'lunch'
  }
  const dateOf = (day: -1 | 0) => (day === -1 ? yesterday : today)

  const foods: BoxFood[] = logged.foods.map((row) => {
    const known = row.ref ? box.refs.foods.get(row.ref) : undefined
    return withMacros({
      key: newKey('food'),
      said: row.said,
      name: known?.name ?? row.name,
      target: known?.target ?? { kind: 'new' },
      isNew: !known,
      per100: known?.per100 ?? row.per100 ?? ZERO,
      grams: row.grams,
      portion: row.portion,
      estimated: row.estimated,
      options: row.options,
      meal: pick(row.day, row.meal, row.time),
      date: dateOf(row.day),
      ...said(row),
      ...(isQuickFood(known?.sourceId) ? { quick: true } : {}),
    })
  })
  const water: BoxWater[] = logged.water.map((row) => ({
    key: newKey('water'),
    ml: row.ml,
    date: dateOf(row.day),
    time: row.time,
    ...said(row),
  }))
  const supplements: BoxSupplement[] = logged.supplements.flatMap((row) => {
    const known = box.refs.supplements.get(row.ref)
    if (!known) return []
    return [
      {
        key: newKey('supplement'),
        supplementId: known.id,
        name: known.name,
        amount: row.amount,
        meal: pick(row.day, row.meal, row.time, known.timing, known.id),
        date: dateOf(row.day),
        ...said(row),
      },
    ]
  })
  const { exercises, unmatched } = await resolveSets(store, draft.sets, box.training, localDate(now))
  return {
    foods,
    water,
    supplements,
    exercises,
    answer: draft.answer,
    notUnderstood: [...draft.notUnderstood, ...unmatched],
    training: box.training,
  }
}

/** Fjalët që një vakt i ruajtur nuk i merr me vete kur hiqet nga teksti: "sot" pas një "dje", dhe parafjala e vaktit pas tij. */
const STAYS = /(^|\s)(sot|sonte|today|tonight)(?=\s|$)|\s(në|ne|për|per|at|for|in|on)$/i

/**
 * Teksti pa vaktet e ruajtura, për AI-në: ato i njeh vetëm telefoni, dhe pa fjalët e tyre AI-ja nuk ka çfarë të vlerësojë
 * përsëri. Vakti i ditës, "dje" dhe pjesa tjetër i mbeten ("në darkë 2 sanduiçi im dhe panetone" → "në darkë dhe
 * panetone"). null: teksti s'ka vakt të ruajtur, ai nuk ndahet dot nga pjesa tjetër, ose nuk mbetet asgjë për të lexuar.
 */
function withoutOwnMeals(text: string, context: FreeTextContext, log: TextLog): string | null {
  const own = (context.ownMeals ?? []).filter((meal) => log.ownMeals.some((row) => row.ref === meal.ref))
  if (own.length === 0) return null
  // Vetëm me emrat e vakteve: çdo ushqim tjetër mbetet i palexuar, ndaj copa që e ka nuk hiqet.
  const read = (part: string) => readFreeText(part, { ...context, known: [], catalog: [], supplements: [], ownMeals: own })
  const words = [...text.matchAll(/\S+/g)].map((match) => ({ from: match.index, to: match.index + match[0].length }))
  // Emri, me vend për sasinë dhe foljen ("hëngra 2 porcione …").
  const longest = Math.max(...own.map((meal) => meal.name.split(/\s+/).length)) + 4
  let found = 0
  let rest = ''
  let from = 0
  for (let at = 0; at < words.length; at++) {
    for (let length = Math.min(longest, words.length - at); length > 0; length--) {
      const part = text.slice(words[at].from, words[at + length - 1].to)
      if (STAYS.test(part)) continue
      const { ownMeals, water, notUnderstood } = read(part)
      if (ownMeals.length !== 1 || ownMeals[0].meal !== null || ownMeals[0].day !== 0 || water.length + notUnderstood.length > 0) continue
      found += 1
      rest += text.slice(from, words[at].from)
      from = words[at + length - 1].to
      at += length - 1
      break
    }
  }
  if (found !== log.ownMeals.length) return null
  rest = (rest + text.slice(from)).replace(/\s+/g, ' ').replace(/^(?:[\s,.;+&]|(?:dhe|and|plus)\s)+/i, '').trim()
  const left = read(rest)
  return left.water.length + left.notUnderstood.length > 0 ? rest : null
}

/** ID e Listës nga `foods.source_id`: te kopjet është vetë ai, te Plani i Vrullit ai i ushqimit. */
function catalogIdOf(sourceId: string | null): string | null {
  const key = vrullKey(sourceId)
  return key ? VRULL_FOODS[key].catalogId : sourceId
}

/** Drafti i telefonit, dhe teksti që i mbetet AI-së kur ai ka vakte të ruajtura (`withoutOwnMeals`). */
export type LocalDraft = BoxDraft & { forAi: string | null }

/**
 * Teksti i lexuar në telefon (V177, `nutrition/free-text.ts`) si draft i kutisë, me të njëjtat rregulla të vaktit dhe të
 * ditës si përgjigjja e AI-së. Setet dhe pyetjet mbeten te `notUnderstood`: ato i lexon vetëm AI-ja.
 */
export async function localDraft(store: LocalStore, text: string, box: BoxContext, catalog: readonly CatalogFood[], now: Date, { lang, t }: Pick<I18n, 'lang' | 't'>): Promise<LocalDraft> {
  const last = new Map<string, number>()
  const [recent, own, templates, used, kept] = await Promise.all([recentPortions(store, Number.MAX_SAFE_INTEGER), ownMeals(store), store.all('foods'), recentFoods(store, Number.MAX_SAFE_INTEGER), keptFoods(store)])
  for (const portion of recent) if (portion.grams !== null) last.set(portion.foodId, portion.grams)
  // Një ushqim i planit ka rresht te `foods` vetëm pasi regjistrohet; pa të s'ka histori, dhe leximi nuk e krijon.
  const templateIds = new Map(templates.filter((food) => food.source === 'template').map((food) => [String(food.source_id), food.id]))
  const lastGrams = ({ target, sourceId }: KnownFood) => last.get(target.kind === 'food' ? target.id : (templateIds.get(sourceId ?? '') ?? '')) ?? null
  // Telefoni njeh të gjitha ushqimet e tua, jo vetëm ato që i shkojnë AI-së (V206): të tjerat pas tyre, me të përdorurat
  // më parë se ato pa asnjë regjistrim.
  const foods = new Map(box.refs.foods)
  const seen = new Set([...foods.values()].map((food) => plain(food.name)))
  const older = new Set<string>()
  for (const food of [...used, ...kept]) {
    const known = knownFood(food, t)
    if (food.sourceId?.startsWith('supplement:') || seen.has(plain(known.name))) continue
    seen.add(plain(known.name))
    older.add(`x${foods.size + 1}`)
    foods.set(`x${foods.size + 1}`, known)
  }
  const context: FreeTextContext = {
    language: lang,
    known: [...foods].map(([ref, food]) => ({ ref, name: food.name, per100: food.per100, portion: food.portion, lastGrams: lastGrams(food), catalogId: catalogIdOf(food.sourceId), whole: older.has(ref) })),
    catalog,
    supplements: [...box.refs.supplements].map(([ref, supplement]) => ({ ref, name: supplement.name, doseGrams: supplement.doseGrams, scoopsPerDose: supplement.scoopsPerDose })),
    ownMeals: own.map((meal) => ({ ref: meal.id, name: meal.name })),
    meals: box.request.context.meals.map((meal) => ({ key: meal.key, name: meal.name })),
    supplementHours: box.supplementHours,
    clock: { hour: now.getHours() },
  }
  const log = readFreeText(text, context)
  // Një vakt i ruajtur bëhet rreshtat e ushqimeve të tij (V178), që secili të ndryshohet para regjistrimit.
  const ownRows = log.ownMeals.flatMap(({ ref, count, meal, day }) => {
    const saved = own.find((item) => item.id === ref)!
    return saved.items.map((item, index): Draft['foods'][number] => {
      const key = `${ref}:${index}`
      const name = foodName(t, item)
      foods.set(key, { target: { kind: 'food', id: item.foodId }, name, per100: item.per100, portion: null, sourceId: item.sourceId })
      return { said: saved.name, ref: key, name, grams: Math.round(portionGrams(item) * count), portion: '', estimated: false, per100: null, options: [], meal, time: null, day }
    })
  })
  const draft = await resolveDraft(
    store,
    {
      foods: [...log.foods.map((row) => ({
        said: row.said,
        ref: row.food.kind === 'known' ? row.food.ref : null,
        name: row.name,
        grams: row.grams,
        portion: row.portion,
        estimated: row.estimated,
        per100: row.food.kind === 'known' ? null : row.per100,
        options: row.options,
        meal: row.meal,
        time: null,
        day: row.day,
      })), ...ownRows],
      water: log.water.map((row) => ({ ml: row.ml, time: null, day: row.day })),
      supplements: log.supplements.map((row) => ({ ref: row.ref, amount: row.amount, meal: row.meal, time: null, day: row.day })),
      sets: [],
      answer: null,
      notUnderstood: log.notUnderstood,
    },
    { ...box, refs: { ...box.refs, foods } },
    now,
  )
  return {
    ...draft,
    foods: draft.foods.map((row, index): BoxFood => {
      if (index >= log.foods.length) return { ...row, own: true }
      // Ushqimi i Listës ruhet si ushqim i Listës, me burimin e vet; nuk është "i ri" me vlera të vlerësuara nga AI-ja.
      const { food } = log.foods[index]
      return food.kind === 'catalog' ? { ...row, target: { kind: 'catalog', food: food.food, language: lang }, isNew: false } : row
    }),
    forAi: withoutOwnMeals(text, context, log),
  }
}

/** Drafti ka diçka për të regjistruar ose për të pyetur. */
export const hasRows = (draft: BoxDraft) => draft.foods.length + draft.water.length + draft.supplements.length > 0
/** Çdo pjesë u njoh: nuk ka pse të shkojë te AI-ja. Një sasi që mungon pyetet te ekrani, pa kosto. */
export const isUnderstood = (draft: BoxDraft) => hasRows(draft) && draft.notUnderstood.length === 0

const updateFood = (draft: BoxDraft, key: string, change: (row: BoxFood) => Omit<BoxFood, 'macros'>): BoxDraft => ({
  ...draft,
  foods: draft.foods.map((row) => (row.key === key ? withMacros(change(row)) : row)),
})

/** Një nga zgjedhjet e pyetjes ("1 fetë · 80 g"). */
export const chooseOption = (draft: BoxDraft, key: string, option: { label: string; grams: number }) =>
  updateFood(draft, key, (row) => ({
    ...row,
    grams: option.grams,
    portion: option.label,
    estimated: false,
  }))

/** Gramët e ndryshuar me dorë: porcioni me fjalë nuk vlen më. */
export const setGrams = (draft: BoxDraft, key: string, grams: number) =>
  updateFood(draft, key, (row) => ({
    ...row,
    grams,
    portion: '',
    estimated: false,
  }))

export const setMeal = (draft: BoxDraft, key: string, meal: MealKey): BoxDraft => ({
  ...updateFood(draft, key, (row) => ({ ...row, meal })),
  supplements: draft.supplements.map((row) => (row.key === key ? { ...row, meal } : row)),
})

export const removeRow = (draft: BoxDraft, key: string): BoxDraft => ({
  ...draft,
  foods: draft.foods.filter((row) => row.key !== key),
  water: draft.water.filter((row) => row.key !== key),
  supplements: draft.supplements.filter((row) => row.key !== key),
  exercises: draft.exercises.filter((row) => row.key !== key),
})

/** "Po, si shtesë": ushtrimi jashtë stërvitjes regjistrohet si shtesë; "Mos e shto" e heq. */
export const acceptExtra = (draft: BoxDraft, key: string, accept: boolean): BoxDraft =>
  accept
    ? {
        ...draft,
        exercises: draft.exercises.map((row) => (row.key === key ? { ...row, extra: true } : row)),
      }
    : removeRow(draft, key)

/** Ushtrimi jashtë stërvitjes që pret "Po, si shtesë" ose "Mos e shto". */
export const pendingExtra = (draft: BoxDraft) => draft.exercises.find((row) => !row.slot && !row.extra) ?? null

/** Sa rreshta do të regjistrohen: ushqimet me sasi, setet e pranuara, suplementet dhe uji. */
export const draftRows = (draft: BoxDraft) => draft.foods.filter((row) => row.grams !== null).length + draft.exercises.filter((row) => row.slot || row.extra).reduce((sum, row) => sum + row.sets.length, 0) + draft.supplements.length + draft.water.length

/** Foto nga fleta e vaktit (V2-E2-16): ushqimet shkojnë te vakti dhe dita e fletës, jo te ato që lexoi AI-ja. */
export const placeFoods = (draft: BoxDraft, target: { date: string; meal: MealKey }): BoxDraft => ({
  ...draft,
  foods: draft.foods.map((row) => ({ ...row, date: target.date, meal: target.meal })),
})

/**
 * Kutia e hapur nga një ditë tjetër e Ushqimit (V167a): ushqimet, uji dhe suplementet që do të shkonin te sot (`today`) shkojnë
 * te ajo ditë; "dje" e thënë mbetet, edhe kur pas mesnate ra te dita e hapur, setet nuk preken. Vakti mbetet ai i draftit. AI-ja nuk e dallon "sot" e thënë nga dita e pathënë.
 */
export const moveToday = (draft: BoxDraft, today: string, date: string): BoxDraft => {
  const move = <T extends { date: string; saidDay?: boolean }>(row: T): T => (row.date === today && !row.saidDay ? { ...row, date } : row)
  return { ...draft, foods: draft.foods.map(move), water: draft.water.map(move), supplements: draft.supplements.map(move) }
}

/** Pjesët e paregjistruara pa shenjën e fotos pa ushqim (V2-E2-16), që ekrani e thotë me fjalë. */
export function notLogged(draft: Pick<BoxDraft, 'notUnderstood'>): { parts: string[]; photoWithoutFood: boolean } {
  const isMarker = (part: string) => part.trim().toLowerCase() === NO_FOOD_IN_PHOTO
  return { parts: draft.notUnderstood.filter((part) => !isMarker(part)), photoWithoutFood: draft.notUnderstood.some(isMarker) }
}

/**
 * Përgjigja e lirë te pyetja (MESIMET, "AI-ja"): funksioni kthen vetëm rreshtat e përgjigjur ose të rinj.
 * Një ushqim me të njëjtin emër që priste sasinë merr gramët; të tjerët shtohen.
 */
export function mergeAnswer(draft: BoxDraft, answer: BoxDraft): BoxDraft {
  let foods = [...draft.foods]
  const added: BoxFood[] = []
  for (const row of answer.foods) {
    const index = foods.findIndex((pending) => pending.grams === null && plain(pending.name) === plain(row.name))
    if (index >= 0 && row.grams !== null) {
      const pending = foods[index]
      foods = foods.map((item, at) =>
        at === index
          ? withMacros({
              ...pending,
              grams: row.grams,
              portion: row.portion,
              estimated: row.estimated,
            })
          : item,
      )
    } else added.push(row)
  }
  // Setet e reja shkojnë te seancat e mesazhit të ri, prandaj referencat e tij zënë vendin e të vjetrave.
  const training = {
    workouts: new Map([...draft.training.workouts, ...answer.training.workouts]),
    exercises: new Map([...draft.training.exercises, ...answer.training.exercises]),
  }
  return {
    foods: [...foods, ...added],
    water: [...draft.water, ...answer.water],
    supplements: [...draft.supplements, ...answer.supplements],
    exercises: [...draft.exercises, ...answer.exercises],
    answer: answer.answer ?? draft.answer,
    notUnderstood: [...draft.notUnderstood, ...answer.notUnderstood],
    training,
  }
}

/** Totali i rreshtave me sasi, për përmbledhjen. */
export const draftTotals = (draft: BoxDraft): Macros =>
  draft.foods.reduce(
    (sum, row) => ({
      kcal: sum.kcal + row.macros.kcal,
      proteinG: sum.proteinG + row.macros.proteinG,
      carbsG: sum.carbsG + row.macros.carbsG,
      fatG: sum.fatG + row.macros.fatG,
    }),
    ZERO,
  )

/** Ushqimet që krijon AI-ja: `source_id` "ai:<id>", i veçantë për çdo rresht (serveri: foods_source_unique). */
const AI_SOURCE = 'ai:'
export const isAiFood = (sourceId: unknown) => typeof sourceId === 'string' && sourceId.startsWith(AI_SOURCE)

/** Ushqimi i ri i AI-së ruhet një herë sipas emrit, që herën tjetër të jetë i njohur. */
async function newFoodId(store: LocalStore, row: BoxFood): Promise<string> {
  const existing = (await store.all('foods')).find((food) => food.source === 'custom' && isAiFood(food.source_id) && !isRemovedFood(food.source_id) && plain(String(food.name)) === plain(row.name))
  if (existing) return existing.id
  const id = await createCustomFood(store, { name: row.name, ...row.per100 })
  await store.put('foods', { id, source_id: `${AI_SOURCE}${id}` })
  return id
}

/** Rreshti te `foods` për një rresht të draftit: i planit, i përdoruesit, i Listës (ruhet një herë) ose i ri. */
function targetFoodId(store: LocalStore, row: BoxFood): Promise<string> | string {
  switch (row.target.kind) {
    case 'plan':
      return planFoodId(store, row.target.food)
    case 'food':
      return row.target.id
    case 'catalog':
      return saveCatalogFood(store, row.target.food, row.target.language)
    case 'new':
      return newFoodId(store, row)
  }
}

/** water_logs.ml në server: numër i plotë 50–2 000; një sasi më e madhe ndahet në pjesë të barabarta. */
export function waterPortions(ml: number): number[] {
  const total = Math.round(ml)
  if (total < 50) return []
  const parts = Math.ceil(total / 2000)
  const base = Math.floor(total / parts)
  return Array.from({ length: parts }, (_, index) => base + (index < total - base * parts ? 1 : 0))
}

const atClock = (date: string, clock: string) => new Date(`${date}T${clock}:00`)

/** Çfarë shkroi "Regjistro të gjitha", sipas tabelës: këto i heq "Zhbëj" (V201). */
export interface BoxWritten {
  diary_entries: string[]
  water_logs: string[]
  supplement_logs: string[]
  set_logs: string[]
  workout_sessions: string[]
  /** `program_state` që mori datën e nisjes nga seanca e re. */
  program_state: string[]
  /** Kutia mbylli një stërvitje të ditës së kaluar dhe programi eci përpara: setet e saj nuk zhbëhen. */
  setsKept: boolean
}

/** Store-i që mban shënim çfarë shkruhet. Rreshtat ekzistues nuk ndryshohen nga kutia, veç seancës që ajo mbyll. */
function recording(store: LocalStore): { store: LocalStore; written: BoxWritten } {
  const written: BoxWritten = { diary_entries: [], water_logs: [], supplement_logs: [], set_logs: [], workout_sessions: [], program_state: [], setsKept: false }
  const put: LocalStore['put'] = async (table, values, options) => {
    const row = await store.put(table, values, options)
    if (table === 'diary_entries' || table === 'water_logs' || table === 'supplement_logs' || table === 'set_logs') written[table].push(row.id)
    else if (table === 'workout_sessions') {
      if (values.status === 'completed') written.setsKept = true
      else if (values.id === undefined) written.workout_sessions.push(row.id)
    } else if (table === 'program_state' && values.started_at) written.program_state.push(row.id)
    return row
  }
  return { store: { ...store, put }, written }
}

/** "Zhbëj" pas kutisë: heq çfarë u shkrua; ushqimet e reja mbeten te biblioteka. */
export async function undoBox(store: LocalStore, written: BoxWritten) {
  const tables = ['diary_entries', 'water_logs', 'supplement_logs', ...(written.setsKept ? [] : (['set_logs', 'workout_sessions'] as const))] as const
  await store.setDeleted(tables.flatMap((table) => written[table].map((id) => ({ table, id }))), true)
  if (written.setsKept) return
  for (const id of written.program_state) await store.put('program_state', { id, started_at: null })
}

/** Njoftimi që kutia ia kalon faqes ku kthehet (`location.state.boxed`). */
export interface Boxed {
  written: BoxWritten
  rows: number
  kcal: number
  /** Kur gjithçka është ushqim te një vakt i vetëm: "U shtua te Darka". */
  meal?: MealKey
  plan?: MealKey[]
  /** Ditët e tjera (jo dita e ushqimit e tanishme) ku shkuan rreshtat (V248). */
  dates?: string[]
}

/** null: asgjë që "Zhbëj" mund ta heqë. */
export async function boxedToast(store: LocalStore, draft: BoxDraft, written: BoxWritten): Promise<Boxed | null> {
  const sets = written.setsKept ? 0 : written.set_logs.length
  const foods = draft.foods.filter((row) => row.grams !== null)
  const rows = foods.length + draft.water.length + written.supplement_logs.length + sets
  if (written.diary_entries.length + written.water_logs.length + written.supplement_logs.length + sets === 0) return null
  const oneMeal = rows === foods.length && foods.every((row) => row.meal === foods[0].meal)
  const today = await currentFoodDate(store, store.now())
  const dates = [...new Set([...foods, ...draft.water, ...draft.supplements].map((row) => row.date))].filter((date) => date !== today).sort()
  return {
    ...(dates.length > 0 ? { dates } : {}),
    written,
    rows,
    kcal: Math.round(foods.reduce((sum, row) => sum + row.macros.kcal, 0)),
    ...(oneMeal && foods.length > 0 ? { meal: foods[0].meal, plan: (await nutritionDay(store, foods[0].date, store.now())).meals.map((slot) => slot.meal) } : {}),
  }
}

export function boxedText(t: I18n['t'], boxed: Boxed, fmt: I18n['fmt'] = currentI18n().fmt): string {
  const text = boxed.meal ? t('foodday.added', { meal: mealName(t, boxed.meal, boxed.plan), kcal: boxed.kcal }) : t(boxed.written.setsKept && boxed.written.set_logs.length > 0 ? 'box.logged.setsKept' : 'box.logged', { count: boxed.rows })
  return boxed.dates ? t('box.logged.onDate', { text, dates: boxed.dates.map((date) => fmt.date(new Date(`${date}T12:00:00`), { weekday: false })).join(', ') }) : text
}

/** "Regjistro të gjitha": çdo rresht me sasi shkon te ditari; ai që pret përgjigjen mbetet jashtë. */
export async function logBoxDraft(
  target: LocalStore,
  draft: BoxDraft,
): Promise<{
  foods: number
  water: number
  supplements: number
  sets: number
  skipped: number
  written: BoxWritten
}> {
  const { store, written } = recording(target)
  let foods = 0
  for (const row of draft.foods) {
    if (row.grams === null) continue
    const foodId = await targetFoodId(store, row)
    // Makrot e shpejta janë një porcion pa gramë, edhe kur vijnë nga një vakt i ruajtur.
    if (isQuickFood((await store.get('foods', foodId))?.source_id)) await logServing(store, { date: row.date, meal: row.meal, foodId, servings: row.grams / 100, macros: row.per100 })
    else await logFood(store, { date: row.date, meal: row.meal, foodId, grams: row.grams })
    foods += 1
  }
  for (const row of draft.supplements) await setSupplementTaken(store, { date: row.date, supplementId: row.supplementId, meal: row.meal, amount: row.amount }, true)
  for (const row of draft.water) for (const ml of waterPortions(row.ml)) await addWater(store, row.date, row.time ? atClock(row.date, row.time) : store.now(), ml)
  const sets = await logSets(store, draft.exercises, draft.training)
  return {
    foods,
    water: draft.water.length,
    supplements: draft.supplements.length,
    sets,
    skipped: draft.foods.length - foods,
    written,
  }
}

/** Gabimet e funksionit, plus "pa internet" që e vendos app-i vetë. */
export type BoxError = 'offline' | ParseErrorCode

export type BoxResult = { ok: true; draft: Draft; costEur: number; month: MonthSpend } | { ok: false; error: BoxError; month?: MonthSpend }

/** Thirrja te funksioni log-parse (app-data.ts e lidh me Supabase). */
export interface BoxRemote {
  parse(request: ParseRequest): Promise<BoxResult>
}

const ERRORS = new Set<BoxError>(PARSE_ERRORS)
const isMonth = (value: unknown): value is MonthSpend => typeof value === 'object' && value !== null && typeof (value as MonthSpend).spentEur === 'number' && typeof (value as MonthSpend).limitEur === 'number'
const isDraft = (value: unknown): value is Draft => typeof value === 'object' && value !== null && (['foods', 'water', 'supplements', 'sets', 'notUnderstood'] as const).every((key) => Array.isArray((value as Record<string, unknown>)[key])) && 'answer' in value

/** Përgjigja e funksionit (statusi null: pa lidhje) si rezultat për kutinë. */
export function boxResultFrom(status: number | null, body: unknown): BoxResult {
  if (status === null) return { ok: false, error: 'offline' }
  const value = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  if (status === 200) {
    const usage = value.usage as { costEur?: unknown } | undefined
    if (isDraft(value.draft) && isMonth(value.month))
      return {
        ok: true,
        draft: value.draft,
        costEur: typeof usage?.costEur === 'number' ? usage.costEur : 0,
        month: value.month,
      }
    return { ok: false, error: 'ai_failed' }
  }
  const error = ERRORS.has(value.error as BoxError) ? (value.error as BoxError) : status === 401 ? 'unauthorized' : 'ai_failed'
  return {
    ok: false,
    error,
    ...(isMonth(value.month) ? { month: value.month } : {}),
  }
}
