import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { AmountSheet, type LeftToday } from '@/components/food/amount-sheet'
import { BarcodeSheet } from '@/components/food/barcode-sheet'
import { BasketBar } from '@/components/food/basket-bar'
import { BasketSheet } from '@/components/food/basket-sheet'
import { CustomFoodSheet } from '@/components/food/custom-food-sheet'
import { catalogSourceKey, portionLabel, sourceKey } from '@/components/food/food-labels'
import { FoodToastBar } from '@/components/food/food-toast'
import { useFoodToast } from '@/components/food/use-food-toast'
import { PickRow, PickSection } from '@/components/food/food-pick'
import { logWithUndo } from '@/components/food/meal-actions'
import { MealChip, MealPicker } from '@/components/food/meal-chip'
import { OwnMealSheet } from '@/components/food/own-meal-sheets'
import { type BasketApi, useBasket } from '@/components/food/use-basket'
import { useMealPhoto } from '@/components/food/use-meal-photo'
import { Sheet } from '@/components/layout/sheet'
import { BackButton } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icons'
import { catalogNames, sourceLabelOf } from '@/catalog/names'
import { commonPortion, normalize, searchCatalog } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { useCatalog } from '@/catalog/use-catalog'
import { type Boxed, boxedText, undoBox } from '@/data/ai-box'
import { store, useLocalQuery } from '@/data/app-data'
import { type BasketItem, basketItemFromFood, basketItemFromPortion, basketTotals, itemMacros, logBasket } from '@/data/basket'
import { type GroupProduct, saveProductFood, searchProducts } from '@/data/products'
import { isDishFood } from '@/data/dish-source'
import { dishSummaries } from '@/data/dishes'
import { coveredCatalogIds, type Food, foldedName, foodById, foodsById, isEditableFood, removeFood, sameFoodValues, saveCatalogFood, saveExternalFood, searchFoods } from '@/data/foods'
import { currentFoodDate, nutritionDay, planFoodId, type TemplateLine } from '@/data/nutrition'
import { type OwnMeal, ownMeals } from '@/data/own-meals'
import { favoriteFoods, isQuickFood, lastMeal, type Portion, recentPortions } from '@/data/quick-food'
import { mealPowder } from '@/data/supplements'
import { foodName, mealName, portionText } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { macrosFor } from '@/nutrition/jim'
import type { MealKey } from '@/nutrition/meals'
import { dayRemaining } from '@/nutrition/remaining'
import { type ExternalFood, offSearch } from '@/nutrition/off'
import { askedFoodDate, foodDayPath } from '@/nutrition/food-route'
import { QuickMacrosSheet } from './meal-quick'
import { gramsText, kcalText } from './nutrition-format'

// Shto ushqim (V59, SPEC §0.3h, V2-E3-28b; bordet "Ushqimi · Kërko", "Sasia", "Shporta"): kreu me kërkimin, barkodin dhe
// çipin e vaktit; pa shkrim mjetet (Barkodi, Foto, Makrot, Ushqim i ri) dhe Si dje, Plani im, të preferuarat, të fundit,
// secili me "+" te shporta; me shkrim ushqimet e tua (në telefon), Lista e Vrullit (në telefon, pa internet, `src/catalog`) dhe Open Food
// Facts vetëm me prekjen "Kërko te produktet e paketuara" (kufi 10 kërkime në minutë, jo gjatë shkrimit). Fletat hapen me `?ndrysho=` (sasia
// `&ushqimi=`, `&redakto=1` nga rishikimi), që butoni mbrapa i Android-it t'i mbyllë; `?barkod=1` hap barkodin, `?q=` mbush kërkimin.
// Shporta ruhet në telefon; shtimi regjistron çdo artikull dhe kthen te Ushqimi me njoftimin "U shtua te <vakti>" (`location.state`).
// `?data=` është dita e Ushqimit nga e cila u hap (V167a): vaktet, "Sa mbetet", regjistrimi dhe kthimi i përkasin asaj dite.
// Shporta është një: artikujt mbeten dhe regjistrohen te dita që tregon faqja.

type Remote = { state: 'idle' } | { state: 'loading' } | { state: 'done'; foods: ExternalFood[] } | { state: 'offline' } | { state: 'error' }

/** Open Food Facts: një kërkim për çdo prekje; një tekst tjetër e kthen në gjendjen e parë (rezultati mban tekstin e vet). */
function usePackagedSearch(query: string) {
  const [stored, setStored] = useState<{ query: string; remote: Remote }>({ query: '', remote: { state: 'idle' } })
  const controller = useRef<AbortController | null>(null)
  const trimmed = query.trim()
  const search = () => {
    if (trimmed.length < 2) return
    const set = (remote: Remote) => setStored({ query: trimmed, remote })
    if (!navigator.onLine) return set({ state: 'offline' })
    controller.current?.abort()
    const next = new AbortController()
    controller.current = next
    set({ state: 'loading' })
    offSearch(trimmed, next.signal)
      .then((foods) => {
        if (!next.signal.aborted) set({ state: 'done', foods })
      })
      .catch(() => {
        if (!next.signal.aborted) set({ state: navigator.onLine ? 'error' : 'offline' })
      })
  }
  return { remote: stored.query === trimmed ? stored.remote : ({ state: 'idle' } as Remote), search }
}

/** Ushqimi i jashtëm ruhet (një herë sipas burimit dhe kodit) dhe bëhet artikull me porcionin e tij. */
async function externalItem(food: ExternalFood): Promise<BasketItem | null> {
  const saved = await foodById(store, await saveExternalFood(store, food))
  return saved ? basketItemFromFood(saved) : null
}

const amountOf = (item: BasketItem) => item.grams ?? item.servings ?? 0
const sameFood = (foodId: string) => (item: BasketItem) => item.foodId === foodId
const none = () => false
const savedKey = (source: string, sourceId: string | null) => `${source}:${sourceId}`

/** Një vakt tjetër te adresa është hapje e re (shkurtorja "Shto ushqim" mbi një faqe që mbeti e hapur, V193); shporta ruhet në telefon. */
export function AddFoodPage() {
  const { meal = 'lunch' } = useParams() as { meal?: MealKey }
  return <AddFood key={meal} routeMeal={meal} />
}

function AddFood({ routeMeal }: { routeMeal: MealKey }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [pickedMeal, setPickedMeal] = useState<MealKey>(routeMeal)
  // Porcionet e mbetura të gatimeve (V240), nga ditari.
  const dishes = useLocalQuery(() => dishSummaries(store), [])
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [busy, setBusy] = useState(false)
  // Vakti i ruajtur që u hap: mbetet te fleta edhe pasi hiqet, që "Zhbëj" ta kthejë.
  const [ownShown, setOwnShown] = useState<OwnMeal | null>(null)
  const basket = useBasket()
  const { toast, show, clear } = useFoodToast()
  const location = useLocation()
  const field = useRef<HTMLInputElement>(null)
  const searchId = useId()
  const fromTool = params.get('barkod') === '1'
  const sheet = params.get('ndrysho') ?? (fromTool ? 'barkodi' : null)
  const foodId = params.get('ushqimi')
  const asked = params.get('data')
  // Dita mbetet te lidhja sa herë ndërrohen parametrat e fletëve.
  const keep: Record<string, string> = asked ? { data: asked } : {}

  // Dita, vaktet dhe ajo që lexohet nga telefoni; rilexohet pas çdo shkrimi (shtimi te favoritët, regjistrimet).
  const view = useLocalQuery(async () => {
    const now = store.now()
    const date = askedFoodDate(asked, await currentFoodDate(store, now))
    const day = await nutritionDay(store, date, now)
    const meal = (day.meals.find((entry) => entry.meal === pickedMeal) ?? day.next ?? day.meals[0]).meal
    const [last, own, favorites, recent, foods, powder] = await Promise.all([
      lastMeal(store, date, meal),
      ownMeals(store),
      favoriteFoods(store),
      recentPortions(store, 8),
      foodsById(store),
      mealPowder(store, date, meal),
    ])
    return { date, day, meal, last, own, favorites, recent, foods, powderTaken: powder.supplement }
  }, [pickedMeal, asked])
  const meal = view?.meal ?? pickedMeal
  const slot = view?.day.meals.find((entry) => entry.meal === meal)
  const photo = useMealPhoto(view?.date ?? '', meal, view?.day.meals)

  const trimmed = query.trim()
  const searching = trimmed.length > 0
  const local = useLocalQuery(() => searchFoods(store, query, (food) => foodName(t, food)), [query, lang])
  // Ushqimet që u ruajtën nga një rresht i këtij kërkimi (Lista, grupi, të paketuarat): derisa të ndryshojë teksti,
  // rreshti mbetet ku preket dhe kopja s'del te "Të tuat", që "+" të mos ikë nga gishti.
  const [held, setHeld] = useState<{ query: string; keys: string[] }>({ query: '', keys: [] })
  const mine = useMemo(() => local?.filter((food) => held.query !== query || !held.keys.includes(savedKey(food.source, food.sourceId))), [local, held, query])
  /** Para ruajtjes: ushqimi që është tashmë te "Të tuat" mbetet aty. */
  const hold = (source: string, sourceId: string) => {
    const key = savedKey(source, sourceId)
    if (local?.some((food) => savedKey(food.source, food.sourceId) === key)) return
    setHeld((current) => ({ query, keys: [...(current.query === query ? current.keys : []), key] }))
  }
  const group = useLocalQuery(() => searchProducts(store, query), [query])
  const catalog = useCatalog()
  const ownCatalogIds = useMemo(() => coveredCatalogIds(mine ?? []), [mine])
  // Produktet e grupit që i ke tashmë te të tuat (i njëjti barkod) nuk dalin dy herë.
  const ownCodes = useMemo(() => new Set((mine ?? []).map((food) => (food.sourceId ?? '').replace(/^label:/, ''))), [mine])
  const groupShown = useMemo(() => (group ?? []).filter((product) => !ownCodes.has(product.barcode)), [group, ownCodes])
  // I njëjti ushqim nuk del dy herë (V204): as me ID-në e Listës, as me emrin dhe vlerat e një rreshti të planit.
  const listed = useMemo(() => {
    if (!catalog.index || !searching) return []
    const planned = (local ?? []).filter((food) => food.source === 'template').map((food) => ({ name: foldedName(foodName(t, food)), kcal: food.kcal }))
    return searchCatalog(catalog.index, query, { exclude: ownCatalogIds }).filter((food) => {
      const name = foldedName(catalogNames(lang, food).name)
      return !planned.some((own) => own.name === name && sameFoodValues(own.kcal, food.kcal))
    })
  }, [catalog.index, query, searching, ownCatalogIds, local, lang, t])
  const packaged = usePackagedSearch(query)

  useEffect(() => {
    if (!fromTool) field.current?.focus()
    // Vetëm kur hapet ekrani.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Pas "Regjistro të gjitha" te kutia (fotoja nga kjo faqe) vjen `location.state.boxed`: njoftimi me "Zhbëj" (V201).
  useEffect(() => {
    const boxed = (location.state as { boxed?: Boxed } | null)?.boxed
    if (!boxed) return
    show(boxedText(t, boxed), () => undoBox(store, boxed.written))
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate, show, t])

  const open = (name: string, extra: Record<string, string> = {}) => setParams({ ...keep, ndrysho: name, ...extra })
  // Kalim nga një fletë te tjetra pa shtuar hyrje në histori; `barkod=1` mbetet, që mbyllja të kthejë te faqja pa hyrë mbrapa.
  const swap = (name: string, extra: Record<string, string> = {}) => setParams({ ...keep, ...(fromTool ? { barkod: '1' } : {}), ndrysho: name, ...extra }, { replace: true })
  const close = () => (fromTool ? setParams(keep, { replace: true }) : navigate(-1))

  // Pas ruajtjes dhe pa histori: Ushqimi te e njëjta ditë.
  const back = view ? foodDayPath(view.day) : '/ushqimi'
  const otherDay = view !== undefined && !view.day.isToday
  const left: LeftToday | null = view?.day.targets
    ? { otherDay, kcal: view.day.targets.kcal - view.day.totals.kcal, proteinG: view.day.targets.proteinG - view.day.totals.proteinG }
    : null

  // Sa mbetet (V150): objektivat − të shënuarat − shporta; ndryshon sa herë ndryshon shporta.
  const remaining = view ? dayRemaining(view.day.targets, view.day.totals, basketTotals(basket.items)) : null
  const remainingKey = remaining ? (remaining.overKcal !== null ? (remaining.proteinClosed ? 'foodsearch.remaining.overProteinClosed' : 'foodsearch.remaining.over') : remaining.proteinClosed ? 'foodsearch.remaining.proteinClosed' : 'foodsearch.remaining.left') : null

  // Plani im si "Si në plan" (logTemplateMeal): pluhuri i proteinës i shënuar te suplementet nuk numërohet dy herë.
  const plan = slot && slot.status !== 'done' ? slot.template.filter((line) => !(view?.powderTaken && line.food === 'protein')) : []

  async function addPortions(portions: Portion[]) {
    for (const portion of portions) {
      const item = await basketItemFromPortion(store, portion)
      if (item) basket.add(item)
    }
  }

  async function addPlan() {
    for (const line of plan) {
      const item = await planItem(line)
      if (item) basket.add(item)
    }
  }

  async function planItem(line: TemplateLine) {
    const food = await foodById(store, await planFoodId(store, line.food))
    return food ? basketItemFromFood(food, line.grams) : null
  }

  async function submit() {
    if (busy || !view || basket.items.length === 0) return
    setBusy(true)
    const items = basket.items
    try {
      const { kcal, ids } = await logWithUndo(store, view.date, meal, () => logBasket(store, view.date, meal, items))
      basket.clear()
      navigate(back, { replace: true, state: { added: { meal, plan: view.day.meals.map((slot) => slot.meal), kcal: Math.round(kcal), ids } } })
    } finally {
      setBusy(false)
    }
  }

  const rowDetail = (portion: string, kcal: number, proteinG: number) => t('foodsearch.detail', { portion, kcal: kcalText(i18n, kcal), protein: fmt.number(Math.round(proteinG)) })

  const leftNote = (foodId: string) => {
    const dish = dishes?.get(foodId)
    return dish ? t('dish.left', { left: fmt.number(dish.left, { maxDigits: 1 }), servings: fmt.number(dish.servings, { maxDigits: 2 }) }) : undefined
  }
  // "Gatim i ri" (V240): faqja kthehet këtu me sasinë e gatimit të ruajtur.
  const newDish = () => navigate('/ushqimi/gatimi/i-ri', { state: { from: `${location.pathname}${location.search}` } })
  const newDishRow = (
    <button type="button" onClick={newDish} className="flex min-h-14 items-center gap-3 rounded-md border border-dashed border-subtle px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
      <Icon name="shto" size={20} className="shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="type-body-strong">{t('dish.new')}</span>
        <span className="text-[13px] text-muted-foreground">{t('dish.newDetail')}</span>
      </span>
    </button>
  )

  /** Një rresht nga një porcion i fundit ose i preferuar. */
  const portionRow = (portion: Portion) => {
    const food = view?.foods.get(portion.foodId)
    const text = portionLabel(i18n, { grams: portion.grams, servings: portion.servings, servingG: food?.servingG ?? null, servingLabel: food?.servingLabel ?? null, sourceId: portion.sourceId })
    return (
      <PickRow
        key={portion.foodId}
        name={foodName(t, portion)}
        tag={t(sourceKey({ source: food?.source ?? null, sourceId: portion.sourceId }))}
        detail={rowDetail(text, portion.kcal, portion.proteinG)}
        note={leftNote(portion.foodId)}
        basket={basket}
        match={sameFood(portion.foodId)}
        unit={portion.grams ?? portion.servings ?? 1}
        resolve={() => basketItemFromPortion(store, portion)}
        onOpen={(id) => open('sasia', { ushqimi: id })}
      />
    )
  }

  /** Një vakt i ruajtur me emër (V178): "+" i shton të gjitha ushqimet e tij, prekja e emrit hap fletën. */
  const ownRow = (own: OwnMeal) => (
    <PickRow
      key={own.id}
      name={own.name}
      detail={t('ownmeal.row', { count: own.items.length, kcal: kcalText(i18n, own.kcal), protein: fmt.number(Math.round(own.proteinG)) })}
      basket={basket}
      match={none}
      unit={0}
      resolve={async () => null}
      onOpen={() => undefined}
      onAdd={() => void addPortions(own.items)}
      addLabel={t('ownmeal.add', { name: own.name })}
      onTap={() => {
        setOwnShown(own)
        open('vakti-im')
      }}
    />
  )
  const ownFound = searching ? (view?.own ?? []).filter((own) => normalize(trimmed).split(' ').every((word) => normalize(own.name).includes(word))) : []

  /** Një rresht nga ushqimet e tua (në telefon). */
  const foodRow = (food: Food) => {
    const item = basketItemFromFood(food)
    const macros = itemMacros(item)
    return (
      <PickRow
        key={food.id}
        name={foodName(t, food)}
        tag={t(sourceKey(food))}
        detail={rowDetail(portionLabel(i18n, item), macros.kcal, macros.proteinG)}
        note={leftNote(food.id)}
        size="lg"
        basket={basket}
        match={sameFood(food.id)}
        unit={amountOf(item)}
        resolve={async () => item}
        onOpen={(id) => open('sasia', { ushqimi: id })}
      />
    )
  }

  /** Një rresht nga një burim i jashtëm (USDA, Open Food Facts): ruhet kur shtohet ose hapet. */
  const externalRow = (food: ExternalFood) => {
    const grams = food.servingG ?? 100
    const macros = macrosFor(food, grams)
    return (
      <PickRow
        key={`${food.source}-${food.sourceId}`}
        name={food.name}
        tag={food.brand ?? undefined}
        detail={rowDetail(portionLabel(i18n, { grams, servings: null, servingG: food.servingG, servingLabel: food.servingLabel }), macros.kcal, macros.proteinG)}
        size="lg"
        basket={basket}
        match={(item) => item.source === food.source && item.sourceId === food.sourceId}
        unit={grams}
        resolve={() => {
          hold(food.source, food.sourceId)
          return externalItem(food)
        }}
        onOpen={(id) => open('sasia', { ushqimi: id })}
      />
    )
  }

  /** Një rresht i Listës së Vrullit: porcioni i zakonshëm i burimit; ruhet te ushqimet e tua kur shtohet ose hapet. */
  const catalogRow = (food: CatalogFood) => {
    const portion = commonPortion(food, lang)
    const macros = macrosFor({ kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG }, portion.grams)
    const names = catalogNames(lang, food)
    // Pjatat shqiptare (V65): "vlerësim" dhe "recetë e lexuesve" poshtë porcionit.
    const marks = food.dish ? [food.dish.readers ? t('foodsearch.dish.readers') : null, food.dish.estimate ? t('foodsearch.dish.estimate') : null].filter(Boolean).join(' · ') : ''
    return (
      <PickRow
        key={food.id}
        name={names.name}
        aside={names.aside ?? undefined}
        asideLang={names.asideLang}
        note={marks || undefined}
        photo={food.photo?.path}
        icon={food.icon}
        tag={t(catalogSourceKey(sourceLabelOf(food.source)))}
        detail={rowDetail(portion.label ?? gramsText(i18n, portion.grams), macros.kcal, macros.proteinG)}
        size="lg"
        basket={basket}
        match={(item) => item.source === 'catalog' && item.sourceId === food.id}
        unit={portion.grams}
        resolve={async () => {
          hold('catalog', food.id)
          const saved = await foodById(store, await saveCatalogFood(store, food, lang))
          return saved ? basketItemFromFood(saved) : null
        }}
        onOpen={(id) => open('sasia', { ushqimi: id })}
      />
    )
  }

  /** Një produkt i grupit (skanuar nga dikush): ruhet te ushqimet e tua kur shtohet ose hapet; emri i kujt e shtoi nuk dihet. */
  const groupRow = (product: GroupProduct) => {
    const grams = product.servingG ?? 100
    const macros = macrosFor({ kcal: product.kcal, proteinG: product.proteinG, carbsG: product.carbsG, fatG: product.fatG }, grams)
    return (
      <PickRow
        key={product.id}
        name={product.name}
        tag={product.brand ?? undefined}
        detail={rowDetail(portionLabel(i18n, { grams, servings: null, servingG: product.servingG, servingLabel: product.servingLabel }), macros.kcal, macros.proteinG)}
        size="lg"
        basket={basket}
        match={(item) => item.sourceId === (product.source === 'open_food_facts' ? product.barcode : `label:${product.barcode}`)}
        unit={grams}
        resolve={async () => {
          if (product.source === 'open_food_facts') hold('off', product.barcode)
          else hold('custom', `label:${product.barcode}`)
          const saved = await foodById(store, await saveProductFood(store, product))
          return saved ? basketItemFromFood(saved) : null
        }}
        onOpen={(id) => open('sasia', { ushqimi: id })}
      />
    )
  }

  const mealLabel = mealName(t, meal, view?.day.meals)
  // "Si dje", ose hera e fundit me datën e saj kur dje ky vakt ishte bosh (V179).
  const lastDate = view?.last && view.last.date !== shiftDate(view.date, -1) ? fmt.date(new Date(`${view.last.date}T12:00:00`), { weekday: false }) : null
  const lastText = lastDate
    ? { title: t('ownmeal.lastSection', { meal: mealLabel, date: lastDate }), add: t('ownmeal.addLast', { meal: mealLabel, date: lastDate }) }
    : { title: t('foodsearch.yesterday', { meal: mealLabel }), add: t('foodsearch.addYesterday', { meal: mealLabel }) }
  const tools: { key: string; icon: IconName; text: string; disabled?: boolean; onClick: () => void }[] = [
    { key: 'barcode', icon: 'barkodi-vija', text: t('foodsearch.tool.barcode'), onClick: () => open('barkodi') },
    { key: 'photo', icon: 'kamera', text: t('foodsearch.tool.photo'), disabled: !view || photo.disabled, onClick: photo.open },
    { key: 'macros', icon: 'laps', text: t('foodsearch.tool.macros'), disabled: !slot, onClick: () => open('makrot') },
    { key: 'new', icon: 'shto', text: t('foodsearch.tool.newFood'), onClick: () => open('i-ri') },
  ]

  return (
    <div className={cn('flex flex-col gap-3.5', basket.items.length > 0 && 'pb-36')}>
      <h1 className="sr-only">{t('foodsearch.title', { meal: mealLabel })}</h1>
      <header className="flex items-center gap-1">
        <BackButton label={t('foodsearch.back')} fallback={back} />
        <span className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-md border border-foreground bg-surface pr-1 pl-3">
          <Icon name="kerko" size={18} className="shrink-0 text-muted-foreground" />
          <label htmlFor={searchId} className="sr-only">
            {t('foodsearch.field')}
          </label>
          {/* Pa "×"-in blu të shfletuesit (ngjyrë jashtë tokenave); kërkimi fshihet me butonin e vet. */}
          <input
            id={searchId}
            ref={field}
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder={t('foodsearch.field')}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value)
              setHeld({ query: '', keys: [] })
            }}
            className="h-11 min-w-0 flex-1 appearance-none bg-transparent text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query ? (
            <button
              type="button"
              aria-label={t('foodsearch.clear')}
              onClick={() => {
                setQuery('')
                setHeld({ query: '', keys: [] })
                field.current?.focus()
              }}
              className="flex size-11 shrink-0 items-center justify-center text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
            >
              <Icon name="mbyll-vrull" size={18} />
            </button>
          ) : null}
        </span>
        <Button variant="outline" size="icon" className="size-12 shrink-0 rounded-md" aria-label={t('foodsearch.barcode')} onClick={() => open('barkodi')}>
          <Icon name="barkodi-vija" size={20} />
        </Button>
      </header>

      <div className="flex items-center justify-between gap-2">
        {slot ? <MealChip meal={meal} plan={view?.day.meals.map((entry) => entry.meal)} time={slot.time} onClick={() => open('vakti')} /> : <span aria-hidden className="h-11" />}
        {searching ? <span className="text-[13px] text-muted-foreground">{t('foodsearch.worksOffline')}</span> : null}
      </div>

      {/* Data me fjalë kur ushqimi nuk shkon te sot (V167a). */}
      {otherDay ? <p className="-mt-1.5 text-[13px] text-muted-foreground">{t('foodsearch.otherDay', { date: fmt.date(new Date(`${view.date}T12:00:00`)) })}</p> : null}

      {remaining && remainingKey ? (
        <p className="-mt-1.5 text-[13px] text-muted-foreground tabular-nums">
          {t(remainingKey, { kcal: fmt.unit(Math.round(remaining.overKcal ?? remaining.kcal), 'kcal'), protein: fmt.unit(remaining.proteinG, 'g') })}
        </p>
      ) : null}

      {searching ? (
        <div className="flex flex-col gap-3.5">
          {ownFound.length > 0 ? <PickSection title={t('ownmeal.title')}>{ownFound.map(ownRow)}</PickSection> : null}
          {mine === undefined ? null : mine.length > 0 ? (
            <PickSection title={t('foodsearch.mine')}>{mine.map(foodRow)}</PickSection>
          ) : (
            <p className="type-caption text-muted-foreground">{t('foodsearch.noMine', { query: trimmed })}</p>
          )}
          {listed.length > 0 ? <PickSection title={t('foodsearch.catalog')}>{listed.map(catalogRow)}</PickSection> : null}
          {listed.length === 0 && catalog.complete ? <p className="type-caption text-muted-foreground">{t('foodsearch.noCatalog', { query: trimmed })}</p> : null}
          {!catalog.complete && !catalog.failed ? (
            <p role="status" className="type-caption text-muted-foreground">
              {t('foodsearch.catalogLoading')}
            </p>
          ) : null}
          {catalog.failed ? <p className="type-caption text-muted-foreground">{t('foodsearch.catalogFailed')}</p> : null}
          {groupShown.length > 0 ? <PickSection title={t('foodsearch.group')}>{groupShown.map(groupRow)}</PickSection> : null}
          {packaged.remote.state === 'done' && packaged.remote.foods.length > 0 ? (
            <PickSection title={t('foodsearch.packaged.results')}>{packaged.remote.foods.map(externalRow)}</PickSection>
          ) : (
            <PackagedRow query={trimmed} state={packaged.remote.state} onSearch={packaged.search} />
          )}
          {/* Kur kërkimi s'e gjen, ushqimi krijohet me emrin e shkruar (Vala 13, V154). */}
          <button
            type="button"
            onClick={() => open('i-ri')}
            className="flex min-h-14 items-center gap-3 rounded-md border border-dashed border-subtle px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <Icon name="shto" size={20} className="shrink-0 text-muted-foreground" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="type-body-strong">{t('foodsearch.createNamed', { query: trimmed })}</span>
              <span className="text-[13px] text-muted-foreground">{t('foodsearch.createNamedDetail')}</span>
            </span>
          </button>
          {newDishRow}
        </div>
      ) : view === undefined ? (
        <div aria-hidden className="h-72 rounded-lg bg-surface" />
      ) : (
        <>
          <div role="group" aria-label={t('foodsearch.tools')} className="grid grid-cols-4 gap-2">
            {tools.map((tool) => (
              <button
                key={tool.key}
                type="button"
                disabled={tool.disabled}
                onClick={tool.onClick}
                className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface px-1 text-[13px] leading-none font-semibold text-foreground disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              >
                <Icon name={tool.icon} size={22} className="text-muted-foreground" />
                {tool.text}
              </button>
            ))}
          </div>
          {photo.note ? <p className="-mt-1 type-caption text-muted-foreground">{photo.note}</p> : null}
          {photo.input}
          {newDishRow}
          {view.last ? (
            <PickSection title={lastText.title} onAddAll={() => void addPortions(view.last!.items)} addAllLabel={t('foodsearch.addAllLabel', { section: lastText.title })}>
              <PickRow
                name={view.last.items.map((item) => foodName(t, item)).join(', ')}
                detail={t('foodsearch.yesterdayRow', { count: view.last.items.length, kcal: kcalText(i18n, view.last.kcal), protein: fmt.number(Math.round(view.last.items.reduce((sum, item) => sum + item.proteinG, 0))) })}
                basket={basket}
                match={none}
                unit={0}
                resolve={async () => null}
                onOpen={() => undefined}
                onAdd={() => void addPortions(view.last!.items)}
                addLabel={lastText.add}
              />
            </PickSection>
          ) : null}
          {plan.length > 0 ? (
            <PickSection title={t('foodsearch.plan', { meal: mealLabel })} onAddAll={() => void addPlan()} addAllLabel={t('foodsearch.addAllLabel', { section: t('foodsearch.plan', { meal: mealLabel }) })}>
              {plan.map((line, index) => (
                <PickRow
                  key={`${line.food}-${index}`}
                  name={foodName(t, { name: line.name, sourceId: line.sourceId })}
                  detail={rowDetail(portionText(t, fmt, line.portion), line.kcal, line.proteinG)}
                  basket={basket}
                  match={(item) => (line.food.startsWith('food:') ? item.foodId === line.food.slice('food:'.length) : item.sourceId === line.sourceId)}
                  unit={line.grams}
                  resolve={() => planItem(line)}
                  onOpen={(id) => open('sasia', { ushqimi: id })}
                />
              ))}
            </PickSection>
          ) : null}
          {view.own.length > 0 ? <PickSection title={t('ownmeal.title')}>{view.own.map(ownRow)}</PickSection> : null}
          {view.favorites.length > 0 ? <PickSection title={t('foodsearch.favorites')}>{view.favorites.map(portionRow)}</PickSection> : null}
          {view.recent.length > 0 ? <PickSection title={t('foodsearch.recent')}>{view.recent.map(portionRow)}</PickSection> : null}
        </>
      )}

      {basket.items.length > 0 ? (
        <BasketBar items={basket.items} meal={meal} plan={view?.day.meals} busy={busy} onOpen={() => open('shporta')} onRemove={basket.remove} onSubmit={() => void submit()} />
      ) : null}

      {sheet === 'sasia' && foodId ? (
        <AmountEntry
          key={foodId}
          foodId={foodId}
          edit={params.get('redakto') === '1'}
          basket={basket}
          left={left}
          leftNote={leftNote(foodId)}
          onOpenDish={() => navigate(`/ushqimi/gatimi/${foodId}`)}
          onClose={close}
          onChangeFood={() => swap('ndrysho-ushqimin', { ushqimi: foodId })}
          onRemoveFood={async (name) => {
            const item = basket.items.find((entry) => entry.foodId === foodId)
            const undo = await removeFood(store, foodId)
            basket.remove(foodId)
            show(t('food.remove.toast', { food: name }), async () => {
              await undo()
              if (item) basket.add(item)
            })
            close()
          }}
        />
      ) : null}
      {sheet === 'ndrysho-ushqimin' && foodId ? (
        <EditFood
          key={foodId}
          foodId={foodId}
          onClose={() => swap('sasia', { ushqimi: foodId })}
          onSaved={async (id) => {
            // Artikulli i shportës mban vlerat e vjetra: merr të rejat me sasinë e tij.
            const current = basket.items.find((entry) => entry.foodId === id)
            const saved = await foodById(store, id)
            if (current && saved) {
              basket.remove(id)
              basket.add(basketItemFromFood(saved, current.grams ?? undefined))
            }
            swap('sasia', { ushqimi: id })
          }}
        />
      ) : null}
      {toast ? (
        <div className={cn('fixed inset-x-0 z-20 px-4', basket.items.length > 0 ? 'bottom-[calc(9rem+var(--safe-bottom))]' : 'bottom-[calc(1rem+var(--safe-bottom))]')}>
          <FoodToastBar toast={toast} onClear={clear} />
        </div>
      ) : null}
      {sheet === 'shporta' && view ? (
        <BasketSheet
          items={basket.items}
          day={view.day}
          meal={meal}
          time={slot?.time ?? ''}
          busy={busy}
          onClose={close}
          onChangeMeal={() => open('vakti')}
          onEdit={(id) => open('sasia', { ushqimi: id, redakto: '1' })}
          onRemove={(id) => {
            basket.remove(id)
            if (basket.items.length <= 1) close()
          }}
          onSubmit={() => void submit()}
          onClear={() => {
            basket.clear()
            close()
          }}
        />
      ) : null}
      {sheet === 'vakti' && view ? (
        <MealPicker
          meals={view.day.meals.map((entry) => ({ meal: entry.meal, time: entry.time }))}
          selected={meal}
          onPick={(next) => {
            setPickedMeal(next)
            close()
          }}
          onClose={close}
        />
      ) : null}
      {sheet === 'i-ri' ? <CustomFoodSheet initialName={trimmed} onClose={close} onCreated={(id) => swap('sasia', { ushqimi: id })} /> : null}
      {sheet === 'barkodi' ? <BarcodeSheet onClose={close} onFound={(id) => swap('sasia', { ushqimi: id })} onMissing={() => swap('i-ri')} /> : null}
      {sheet === 'vakti-im' && ownShown ? <OwnMealSheet key={ownShown.id} meal={ownShown} onClose={close} /> : null}
      {sheet === 'makrot' && view && slot ? <QuickMacrosSheet date={view.date} meal={slot} plan={view.day.meals} onClose={close} onSaved={(saved) => navigate(back, { replace: true, state: { added: { ...saved, plan: view.day.meals.map((entry) => entry.meal) } } })} /> : null}
    </div>
  )
}

/** "Kërko “…” te produktet e paketuara" me gjendjet e Open Food Facts: kërkon vetëm kur preket. */
function PackagedRow({ query, state, onSearch }: { query: string; state: Remote['state']; onSearch: () => void }) {
  const { t } = useI18n()
  const note = state === 'loading' ? 'foodsearch.packaged.loading' : state === 'offline' ? 'foodsearch.packaged.offline' : state === 'error' ? 'foodsearch.packaged.error' : state === 'done' ? 'foodsearch.packaged.empty' : null
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={state === 'loading'}
        onClick={onSearch}
        className="flex min-h-14 items-center gap-3 rounded-md border border-dashed border-subtle px-3 text-left disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        <Icon name="kerko" size={20} className="shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="type-body-strong">{t('foodsearch.packaged', { query })}</span>
          <span className="text-[13px] text-muted-foreground">{t('foodsearch.packagedDetail')}</span>
        </span>
      </button>
      {note ? (
        <p role="status" className="type-caption text-muted-foreground">
          {t(note, { query })}
        </p>
      ) : null}
    </div>
  )
}

/** Fleta e sasisë: ushqimi nga baza (shtim) ose artikulli i shportës (ndryshim nga rishikimi). */
function AmountEntry({ foodId, edit, basket, left, leftNote, onOpenDish, onClose, onChangeFood, onRemoveFood }: { foodId: string; edit: boolean; basket: BasketApi; left: LeftToday | null; leftNote?: string; onOpenDish: () => void; onClose: () => void; onChangeFood: () => void; onRemoveFood: (name: string) => void }) {
  const { t } = useI18n()
  const food = useLocalQuery(() => foodById(store, foodId), [foodId])
  const existing = basket.items.find((item) => item.foodId === foodId)
  const item = useMemo(() => (edit ? existing : food ? basketItemFromFood(food) : null), [edit, existing, food])
  // Sa mbetet te "Sasia" e zbret shportën, si rreshti i faqes (V252); artikulli që ndryshohet nuk numërohet dy herë.
  const inBasket = basketTotals(edit ? basket.items.filter((entry) => entry.foodId !== foodId) : basket.items)
  // Pjata shqiptare (V65): receta del nga Lista në telefon (pjatat janë te të zakonshmet, ndaj gjenden sa hapet kërkimi).
  const catalog = useCatalog()
  const catalogId = item?.source === 'catalog' ? (item.sourceId ?? null) : null
  const listed = useMemo(() => (catalogId ? (catalog.index?.foods.find((entry) => entry.id === catalogId) ?? null) : null), [catalog.index, catalogId])
  const dish = listed?.dish ?? null
  if (edit ? !existing : food === undefined) return null
  if (!item) {
    return (
      <Sheet title={t('foodsearch.amount.title')} onClose={onClose}>
        <p className="type-caption text-muted-foreground">{t('foodsearch.amount.missing')}</p>
      </Sheet>
    )
  }
  return (
    <AmountSheet
      item={item}
      mode={edit ? 'edit' : 'add'}
      left={left && { ...left, kcal: left.kcal - inBasket.kcal, proteinG: left.proteinG - inBasket.proteinG }}
      dish={dish}
      photo={listed?.photo ?? null}
      actions={
        !edit && food && isDishFood(food.sourceId) ? (
          <div className="flex shrink-0 flex-col gap-2">
            {leftNote ? <p className="type-body-strong tabular-nums">{leftNote}</p> : null}
            <Button variant="ghost" className="self-start" onClick={onOpenDish}>
              <Icon name="laps" size={18} />
              {t('dish.open')}
            </Button>
          </div>
        ) : !edit && food && isEditableFood(food) ? (
          <div className="flex shrink-0 gap-2">
            {/* Makrot e shpejta janë për porcion, jo për 100 g: vetëm hiqen. */}
            {isQuickFood(food.sourceId) ? null : (
              <Button variant="ghost" onClick={onChangeFood}>
                <Icon name="laps" size={18} />
                {t('food.edit.action')}
              </Button>
            )}
            <Button variant="ghost" onClick={() => onRemoveFood(food.name)}>
              <Icon name="mbyll-vrull" size={18} />
              {t('food.remove.action')}
            </Button>
          </div>
        ) : null
      }
      onClose={onClose}
      onSubmit={(result) => {
        if (edit) basket.setAmount(foodId, result.grams !== null ? { grams: result.grams } : { servings: result.servings ?? 1 })
        else basket.add(result)
        onClose()
      }}
    />
  )
}

/** "Ndrysho" te një ushqim i përdoruesit (V204). */
function EditFood({ foodId, onClose, onSaved }: { foodId: string; onClose: () => void; onSaved: (id: string) => void }) {
  const food = useLocalQuery(() => foodById(store, foodId), [foodId])
  return food ? <CustomFoodSheet initialName={food.name} food={food} onClose={onClose} onCreated={onSaved} /> : null
}
