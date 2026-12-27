import { type MouseEvent, type ReactNode, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon, type IconName } from '@/components/ui/icons'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { store, useLocalQuery } from '@/data/app-data'
import { saveMealAsUsual } from '@/data/meal-move'
import type { BasketItem } from '@/data/basket'
import { foodById } from '@/data/foods'
import { type MyPlanItem, myPlanTotals, savePlanMeal } from '@/data/my-plan'
import { logPlanList, type MealSlot, type NutritionDay, removeDiaryEntry, takeOffDiaryEntry, updateDiaryAmount } from '@/data/nutrition'
import { mealPortions, type OwnMealItem, ownMeals } from '@/data/own-meals'
import { lastMeal, logPortions } from '@/data/quick-food'
import { setMealSkipped } from '@/data/schedule-settings'
import { setSupplementTaken } from '@/data/supplements'
import { foodName, mealName, nameInSentence, portionText } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { addFoodPath } from '@/nutrition/food-route'
import { macrosOf } from '@/nutrition/my-plan'
import { StepButton } from '@/routes/builder-parts'
import { kcalText } from '@/routes/nutrition-format'
import { QuickMacrosSheet } from '@/routes/meal-quick'
import { AmountSheet } from './amount-sheet'
import { isDishFood } from '@/data/dish-source'
import { amountText } from './food-labels'
import { Plate } from './plate'
import { FoodTile } from './food-tile'
import { FoodToastBar } from './food-toast'
import { logWithUndo } from './meal-actions'
import { MoveMealSheet } from './move-meal-sheet'
import { SupplementChip } from './supplement-chip'
import { SaveMealSheet } from './own-meal-sheets'
import { SwapSheet } from './swap-sheet'
import type { FoodToast } from './use-food-toast'
import { useMealPhoto } from './use-meal-photo'

// Fleta e vaktit (bordi "Ushqimi · Fleta e vaktit"; SPEC §0.3h): regjistrimet me sasinë dhe heqjen, të dyja me "Zhbëj"
// (V201); artikujt e planit me sasinë dhe "Ndërro" në vend, vetëm për sot, dhe "Ruaje te Plani im" (V202); "Shto ushqim", Si dje ose Si më parë (V179) · Foto · Makrot · Barkodi, "Vaktet e mia"
// (V178), suplementet e vaktit si çipa, dhe "Si në plan" (prushi, i vetmi i fletës). Pas "Si në plan", "Si dje" ose një
// vakti të ruajtur fleta mbyllet dhe njoftimi jep "Zhbëj".

/** Sa vakte të ruajtura dalin te fleta; të tjerat janë te kërkimi. */
const OWN_MEALS_SHOWN = 4
/** Sa kohë pas kthimit nga një fletë e sipërme prekjet numërohen ende si pjesë e asaj që e mbylli (si te V199). */
const DOUBLE_TAP_MS = 500

export type ShowToast = (text: string, undo: () => Promise<unknown> | void) => void

const sameList = (a: readonly MyPlanItem[], b: readonly MyPlanItem[]) => a.length === b.length && a.every((item, index) => item.food === b[index].food && item.count === b[index].count)

export function MealSheet({ day, meal, onClose, onToast, toast, onClearToast }: { day: NutritionDay; meal: MealSlot; onClose: () => void; onToast: ShowToast; toast: FoodToast | null; onClearToast: () => void }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const [busy, setBusy] = useState(false)
  // "Makrot", "Zhvendos" dhe "Ruaje me emër" zënë vendin e fletës dhe rrinë te adresa (`nen`): "mbrapa" kthen te fleta e vaktit.
  const [sub, openSub, closeSub] = useSheetParam('nen')
  const photo = useMealPhoto(day.date, meal.meal, day.meals)
  const [naming, setNaming] = useState<OwnMealItem[] | null>(null)
  // Lista e ndryshuar për sot (V202); null derisa ndryshohet diçka, që fleta të ndjekë planin.
  const [edited, setEdited] = useState<MyPlanItem[] | null>(null)
  const [expanded, setExpanded] = useState(-1)
  // "Ndërro" dhe "Sasia" rrinë te adresa (`zevendeso`, `sasia`): butoni mbrapa mbyll vetëm fletën e sipërme dhe lista e
  // ndryshuar mbetet. Një vlerë e vjetër ose e pavlefshme lë fletën e vaktit.
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const openSheet = (name: 'zevendeso' | 'sasia', value: string) => setParams({ ...Object.fromEntries(params), [name]: value })
  const returnedAt = useRef(-DOUBLE_TAP_MS)
  // Prekja e dytë e një prekjeje të dyfishtë bie mbi butonin që doli në të njëjtin vend ("Regjistro listën", "Zhbëj").
  const ignoreDoubleTap = (event: MouseEvent) => {
    if (performance.now() - returnedAt.current >= DOUBLE_TAP_MS) return
    event.preventDefault()
    event.stopPropagation()
  }
  const opening = useRef(false)
  // Regjistrimi i hapur te "Sasia" (V201).
  const [amount, setAmount] = useState<{ id: string; item: BasketItem } | null>(null)
  const last = useLocalQuery(() => lastMeal(store, day.date, meal.meal), [day.date, meal.meal])
  const own = useLocalQuery(() => ownMeals(store), [])
  // Dje ky vakt ishte bosh: "Si më parë" merr herën e fundit dhe emri i butonit thotë datën.
  const earlier = !!last && last.date !== shiftDate(day.date, -1)
  // Pas një veprimi mbyllen bashkë: fleta e sipërme dhe ajo e vaktit.
  if (sub === 'zhvendos') return <MoveMealSheet day={day} meal={meal} onClose={() => void closeSub()} onMoved={() => void closeSub(1)} onToast={onToast} />
  if (sub === 'emri' && naming)
    return (
      <SaveMealSheet
        items={naming}
        onClose={() => void closeSub()}
        onSaved={(name, undo) => {
          void closeSub(1)
          onToast(t('ownmeal.saved', { name }), undo)
        }}
      />
    )
  if (sub === 'makrot') return <QuickMacrosSheet date={day.date} meal={meal} plan={day.meals} onClose={() => void closeSub()} onSaved={({ kcal, ids }) => {
    // Fleta mbetet hapur: e hapur nga Sot ose nga njoftimi, mbyllja do ta humbte njoftimin me "Zhbëj" (V201).
    returnedAt.current = performance.now()
    void closeSub()
    onToast(t('foodday.added', { meal: mealName(t, meal.meal, day.meals), kcal }), async () => {
      for (const id of ids) await removeDiaryEntry(store, id)
    })
  }} />

  const original = meal.template.map((line) => line.item)
  const items = edited ?? original
  const changed = edited !== null && !sameList(edited, original)
  const totals = myPlanTotals([{ meal: meal.meal, items }])
  const label = mealName(t, meal.meal, day.meals)
  const planned = meal.status !== 'done' && meal.template.length > 0
  const swapParam = params.get('zevendeso') ?? ''
  const swapping = planned && /^\d+$/.test(swapParam) ? Number(swapParam) : null
  const closeSheet = () => void navigate(-1)
  // Vetëm një kthim: një prekje e dytë para se adresa të ndërrohet do të mbyllte edhe fletën e vaktit.
  const returnToMeal = () => {
    if (performance.now() - returnedAt.current < DOUBLE_TAP_MS) return false
    returnedAt.current = performance.now()
    closeSheet()
    return true
  }
  if (amount && params.get('sasia') === amount.id && meal.entries.some((entry) => entry.id === amount.id))
    return (
      <AmountSheet
        item={amount.item}
        mode="edit"
        left={null}
        onClose={closeSheet}
        onSubmit={(result) => {
          if (!returnToMeal()) return
          const next = result.servings !== null ? { servings: result.servings } : { grams: result.grams! }
          void updateDiaryAmount(store, amount.id, next).then((undo) => {
            if (undo) onToast(t('foodday.entry.changed', { food: foodName(t, result) }), undo)
          })
        }}
      />
    )
  if (swapping !== null && items[swapping])
    return (
      <SwapSheet
        item={items[swapping]}
        onClose={closeSheet}
        onPick={(option) => {
          setEdited(items.map((entry, position) => (position === swapping ? option : entry)))
          returnToMeal()
        }}
      />
    )
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    void (async () => {
      const { kcal, undo } = await logWithUndo(store, day.date, meal.meal, action)
      onClose()
      onToast(t('foodday.added', { meal: label, kcal: Math.round(kcal) }), undo)
    })().finally(() => setBusy(false))
  }
  const description =
    meal.entries.length > 0
      ? t('plate.sheet.logged', { kcal: kcalText(i18n, meal.totals.kcal) })
      : planned
        ? t('plate.sheet.planned', { kcal: kcalText(i18n, totals.kcal) })
        : t('food.quick.empty')
  // Pjata (V237a): ajo që është ngrënë, ose lista që do të regjistrohet.
  const plate = meal.entries.length > 0 ? meal.totals : planned ? totals : null
  // Tre veprimet e vaktit të ngrënë në një rresht; në 390 px hyjnë në të dyja gjuhët, dhe kalojnë poshtë me shkrim të madh.
  const doneAction = 'px-2 font-text text-sm font-semibold normal-case tracking-normal'
  const action = 'h-16 min-w-0 flex-col gap-1 px-1 text-center font-text text-[13px] leading-[1.1] font-semibold whitespace-normal normal-case tracking-normal'
  // Makrot e shfaqura te "Sasia" janë ato të regjistrimit, jo të ushqimit të tanishëm (V201); porcioni vjen nga ushqimi.
  const openAmount = async (id: string) => {
    const row = await store.get('diary_entries', id)
    const food = row ? await foodById(store, String(row.food_id)) : null
    if (!row) return
    const entry = meal.entries.find((line) => line.id === id)!
    const byServings = row.grams === null || row.grams === undefined
    const old = Number((byServings ? row.servings : row.grams) ?? 0)
    const factor = old > 0 ? (byServings ? 1 : 100) / old : 0
    const own = food ? { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG } : { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }
    const per100 = factor > 0 ? { kcal: entry.kcal * factor, proteinG: entry.proteinG * factor, carbsG: entry.carbsG * factor, fatG: entry.fatG * factor } : own
    openSheet('sasia', id)
    setAmount({
      id,
      item: {
        foodId: String(row.food_id),
        name: entry.name ?? '',
        source: food?.source ?? 'custom',
        sourceId: entry.sourceId,
        per100,
        grams: byServings ? null : old,
        servings: byServings ? old || 1 : null,
        // Te një gatim vlen porcioni i asaj dite (V259f), jo ai i sotëm.
        servingG: byServings ? null : isDishFood(entry.sourceId) ? (entry.servings ? old / entry.servings : null) : (food?.servingG ?? null),
        servingLabel: byServings ? null : (food?.servingLabel ?? null),
      },
    })
  }
  const remove = (id: string, name: string) => void takeOffDiaryEntry(store, id).then((undo) => {
    if (undo) onToast(t('foodday.entry.removed', { food: name }), undo)
  })
  const changeCount = (index: number, direction: -1 | 1) => {
    const item = items[index]
    const count = Math.round((item.count + direction * item.step) * 100) / 100
    if (count < item.step) {
      setEdited(items.filter((_, position) => position !== index))
      setExpanded(-1)
      return
    }
    setEdited(items.map((entry, position) => (position === index ? { ...entry, count, grams: Math.round(count * entry.unitGrams * 100) / 100 } : entry)))
  }
  const saveToPlan = () => {
    setBusy(true)
    void savePlanMeal(store, day.date, day.dayType, meal.meal, items)
      .then((undo) => onToast(t('foodday.usual.toast', { meal: label }), undo))
      .finally(() => setBusy(false))
  }
  const logLast = () => run(() => logPortions(store, day.date, meal.meal, last!.items))
  const lastDate = earlier ? new Date(`${last.date}T12:00:00`) : null
  const grid: { key: string; icon: IconName; text: string; disabled?: boolean; onClick?: () => void; to?: string }[] = [
    ...(earlier ? [] : [{ key: 'last', icon: 'rrotullo' as const, text: t('foodday.sheet.yesterday'), disabled: busy || !last, onClick: logLast }]),
    { key: 'photo', icon: 'kamera', text: t('food.quick.photo'), disabled: photo.disabled, onClick: photo.open },
    { key: 'macros', icon: 'laps', text: t('food.quick.macros'), onClick: () => openSub('makrot') },
    { key: 'barcode', icon: 'barkodi-vija', text: t('foodday.sheet.barcode'), to: addFoodPath(meal.meal, day, { barkod: '1' }) },
  ]
  return (
    <div className="contents" onClickCapture={ignoreDoubleTap}>
      <Sheet
        title={`${label} · ${meal.time}`}
        description={description}
        onClose={onClose}
        footer={
          planned || toast ? (
            <div className="flex flex-col gap-2.5">
              <FoodToastBar toast={toast} onClear={onClearToast} />
              {planned && changed ? (
                <Button variant="secondary" className="w-full" disabled={busy} onClick={saveToPlan}>
                  {t('foodday.usual.action')}
                </Button>
              ) : null}
              {planned ? (
                <Button
                  variant="primary"
                  className="h-auto min-h-16 w-full justify-between gap-3 rounded-md px-4 py-2.5 text-left normal-case"
                  disabled={busy || items.length === 0}
                  onClick={() => run(() => logPlanList(store, day.date, meal.meal, changed ? items : undefined))}
                >
                  <span className="text-2xl leading-none">{t(changed ? 'foodday.sheet.logChanged' : 'food.quick.plan')}</span>
                  <span className="shrink-0 font-text text-sm font-medium tracking-normal tabular-nums">{t('foodday.sheet.planDetail', { count: items.length, kcal: Math.round(totals.kcal) })}</span>
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {plate ? <Plate macros={plate} /> : null}
        {meal.entries.length > 0 ? (
          <ul className="flex shrink-0 flex-col tabular-nums">
            {meal.entries.map((entry) => {
              const name = foodName(t, entry)
              const detail = `${entry.grams === null ? '' : `${amountText(i18n, entry.grams, entry)} · `}${kcalText(i18n, entry.kcal)} kcal`
              return (
                <li key={entry.id} className="flex min-h-14 items-center gap-3 border-t border-border first:border-t-0">
                  <button
                    type="button"
                    aria-label={t('foodday.entry.edit', { food: name, detail })}
                    onClick={() => {
                      // Leximi është asinkron: një prekje e dytë do të shtonte një hyrje tjetër në histori.
                      if (opening.current) return
                      opening.current = true
                      void openAmount(entry.id).finally(() => (opening.current = false))
                    }}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    <FoodTile size="md" names={[entry.name, name]} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 text-base leading-6">{name}</span>
                      <span className="text-xs leading-4 text-muted-foreground">{detail}</span>
                    </span>
                  </button>
                  <Button variant="ghost" size="icon" aria-label={t('food.remove', { food: name })} onClick={() => remove(entry.id, name)}>
                    <Icon name="fshi" size={20} />
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : null}
        {planned ? (
          <ul className="flex shrink-0 flex-col border-b border-border tabular-nums">
            {items.map((item, index) => {
              const name = foodName(t, item)
              const inSentence = nameInSentence(name, lang)
              const portion = portionText(t, fmt, { count: item.count, unit: item.unit })
              const macros = macrosOf(item)
              const open = index === expanded
              return (
                <li key={`${item.food}-${index}`} className="flex flex-col border-t border-border">
                  <div className="flex min-h-16 items-center gap-3">
                    <FoodTile size="md" names={[item.name, name]} />
                    <button
                      type="button"
                      aria-label={t('foodday.sheet.quantity', { food: name, portion })}
                      aria-expanded={open}
                      onClick={() => setExpanded(open ? -1 : index)}
                      className="flex min-h-[60px] min-w-0 flex-1 flex-col justify-center gap-0.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                    >
                      <span className="line-clamp-2 text-base leading-6 font-semibold">{name}</span>
                      <span className="text-sm leading-5">
                        <span className="underline decoration-muted-foreground underline-offset-[3px]">{portion}</span>
                        <span className="text-muted-foreground">{` · ${t('foodday.sheet.lineMacros', { kcal: kcalText(i18n, macros.kcal), protein: Math.round(macros.proteinG) })}`}</span>
                      </span>
                    </button>
                    <Button variant="secondary" size="icon" aria-label={t('foodday.sheet.swap', { food: name })} className="shrink-0" onClick={() => openSheet('zevendeso', String(index))}>
                      <Icon name="nderro" size={20} />
                    </Button>
                  </div>
                  {open ? (
                    <div role="group" aria-label={t('food.plan.portion', { food: inSentence })} className="flex items-center gap-1.5 pb-2.5">
                      <StepButton label={t(item.count - item.step < item.step - 1e-9 ? 'food.plan.remove' : 'food.plan.less', { food: inSentence })} sign="−" onClick={() => changeCount(index, -1)} />
                      <span aria-live="polite" className="flex-1 text-center font-display text-[22px] font-extrabold tabular-nums">
                        {portion}
                      </span>
                      <StepButton label={t('food.plan.more', { food: inSentence })} sign="+" onClick={() => changeCount(index, 1)} />
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : null}
        <Link to={addFoodPath(meal.meal, day)} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full shrink-0 gap-2')}>
          <Icon name="plus" size={20} />
          {t('foodday.sheet.add')}
        </Link>
        {/* "Si më parë" (V179) zë një rresht të vetin: data dhe kaloritë nuk hyjnë te një katërt e rreshtit në 390 px. */}
        {earlier && lastDate ? (
          <Button
            variant="secondary"
            aria-label={t('ownmeal.lastLabel', { date: fmt.date(lastDate), kcal: kcalText(i18n, last.kcal) })}
            disabled={busy}
            onClick={logLast}
            className="h-auto min-h-button w-full flex-wrap justify-between gap-x-3 gap-y-0.5 px-4 py-2 font-text text-sm tracking-normal normal-case"
          >
            <span className="flex items-center gap-2 font-semibold">
              <Icon name="rrotullo" size={20} />
              {t('ownmeal.last')}
            </span>
            <span className="font-normal text-muted-foreground tabular-nums">{t('ownmeal.lastDetail', { date: fmt.date(lastDate, { weekday: false }), kcal: kcalText(i18n, last.kcal) })}</span>
          </Button>
        ) : null}
        <div className={cn('grid shrink-0 gap-2', earlier ? 'grid-cols-3' : 'grid-cols-4')}>
          {grid.map((entry) => {
            const content: ReactNode = (
              <>
                <Icon name={entry.icon} size={22} />
                {entry.text}
              </>
            )
            return entry.to ? (
              <Link key={entry.key} to={entry.to} className={cn(buttonVariants({ variant: 'secondary' }), action)}>
                {content}
              </Link>
            ) : (
              <Button key={entry.key} variant="secondary" disabled={entry.disabled} onClick={entry.onClick} className={action}>
                {content}
              </Button>
            )
          })}
        </div>
        {photo.note ? <p className="shrink-0 text-sm text-muted-foreground">{photo.note}</p> : null}
        {/* Vaktet e ruajtura me emër (V178): një prekje i regjistron të tërë te ky vakt, edhe kur ai ka tashmë ushqime. */}
        {own && own.length > 0 ? (
          <section aria-label={t('ownmeal.title')} className="flex shrink-0 flex-col gap-2">
            <span className="flex min-h-touch items-center justify-between gap-3">
              <span className="type-label text-muted-foreground">{t('ownmeal.title')}</span>
              {own.length > OWN_MEALS_SHOWN ? (
                <Link to={addFoodPath(meal.meal, day)} className="flex min-h-touch items-center px-0.5 type-body-strong text-ember-text">
                  {t('ownmeal.all')}
                </Link>
              ) : null}
            </span>
            <div className="flex flex-wrap gap-2">
              {own.slice(0, OWN_MEALS_SHOWN).map((saved) => (
                <Button
                  key={saved.id}
                  variant="secondary"
                  className="max-w-full rounded-pill px-4 font-text text-sm font-semibold tracking-normal normal-case tabular-nums"
                  aria-label={t('ownmeal.log', { name: saved.name, kcal: kcalText(i18n, saved.kcal) })}
                  disabled={busy}
                  onClick={() => run(() => logPortions(store, day.date, meal.meal, saved.items))}
                >
                  <span className="truncate">{t('ownmeal.chip', { name: saved.name, kcal: kcalText(i18n, saved.kcal) })}</span>
                </Button>
              ))}
            </div>
          </section>
        ) : null}
        {/* "E kapërceva" (V71): vakti mbyllet pa ushqim; njoftimi e hap sërish me "Zhbëj". */}
        {meal.status !== 'done' ? (
          <Button
            variant="ghost"
            className="w-full shrink-0"
            disabled={busy}
            onClick={() => {
              const skip = meal.status !== 'skipped'
              void setMealSkipped(store, day.date, meal.meal, skip)
              onClose()
              if (skip) onToast(t('foodday.skippedToast', { meal: label }), () => setMealSkipped(store, day.date, meal.meal, false))
            }}
          >
            {meal.status === 'skipped' ? t('foodday.unskip') : t('foodday.skip')}
          </Button>
        ) : null}
        {/* Vakti i ngrënë (V73): shkon te një vakt ose ditë tjetër, ose bëhet plani i këtij vakti. */}
        {meal.status === 'done' ? (
          <div className="-mx-2 flex shrink-0 flex-wrap justify-between">
            <Button variant="ghost" className={doneAction} disabled={busy} onClick={() => openSub('zhvendos')}>
              {t('foodday.move.action')}
            </Button>
            {/* Pa pluhurat e suplementeve, që kanë çipat e tyre: një vakt vetëm me to nuk ka çfarë të ruajë. */}
            <Button variant="ghost" className={doneAction} disabled={busy} onClick={() => void mealPortions(store, day.date, meal.meal).then((items) => {
              if (items.length === 0) return
              setNaming(items)
              openSub('emri')
            })}>
              {t('ownmeal.save')}
            </Button>
            <Button
              variant="ghost"
              className={doneAction}
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void (async () => {
                  const { count, undo } = await saveMealAsUsual(store, day, meal)
                  onClose()
                  onToast(count > 0 ? t('foodday.usual.toast', { meal: label }) : t('foodday.usual.empty'), undo)
                })().finally(() => setBusy(false))
              }}
            >
              {t('foodday.usual.action')}
            </Button>
          </div>
        ) : null}
        {photo.input}
        {meal.supplements.length > 0 ? (
          <div className="flex shrink-0 flex-col gap-2">
            <span className="type-label text-muted-foreground">{t('food.supplements')}</span>
            <div className="flex flex-wrap gap-2">
              {meal.supplements.map((item) => (
                <SupplementChip key={item.id} item={item} onToggle={() => void setSupplementTaken(store, { date: day.date, supplementId: item.id, meal: meal.meal }, !item.taken)} />
              ))}
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
