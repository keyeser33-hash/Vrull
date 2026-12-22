import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { FoodToastBar } from '@/components/food/food-toast'
import { logWithUndo } from '@/components/food/meal-actions'
import { useFoodToast } from '@/components/food/use-food-toast'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { dayClosed } from '@/data/day-closed'
import { currentFoodDate, logTemplateMeal, type MealSlot, type NutritionDay, nutritionDay } from '@/data/nutrition'
import { copyYesterdayMeal, yesterdayMeal } from '@/data/quick-food'
import { setMealSkipped } from '@/data/schedule-settings'
import { foodName, mealName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { minutesInFoodDay } from '@/nutrition/food-day'
import { addFoodPath, askedFoodDate, foodDayPath } from '@/nutrition/food-route'
import type { MealKey } from '@/nutrition/meals'
import { dueMeals, isClosedMeal, plannedDueMeals } from '@/nutrition/open-meals'
import { kcalText } from './nutrition-format'

// "Mbyll ditën" (V70, V71; bordi "3 · Mbyll ditën" te kanavaca "Vrull - Propozimi UX"): të gjitha vaktet e ditës së
// ushqimit në një ekran, për kë e shënon ushqimin një herë në mbrëmje. Çdo vakt i hapur ka katër veprime me një
// prekje: Si në plan, Si dje, Tjetër (hap Shto ushqim) dhe E kapërceva. Vakti i mbyllur tregon çfarë u shënua dhe
// hapet sërish. Poshtë: proteina e ditës kundrejt objektivit dhe sa vakte janë mbyllur. Vlen për ditën e ushqimit të
// sotme (V46) dhe, me `?data=`, për të djeshmen (edhe aty "Si dje" kopjon ditën para saj, dhe "Tjetër" shton te ajo ditë, V167a).
// Mbi listën, "Krejt si në plan" (V172a) regjistron me një prekje vaktet e hapura që u ka ardhur ora dhe kanë plan.

export function CloseDayPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [finishing, setFinishing] = useState(false)
  const [params] = useSearchParams()
  const asked = params.get('data')
  const view = useLocalQuery(async () => {
    const now = store.now()
    const today = await currentFoodDate(store, now)
    // Vetëm sot ose dje: ditët më të vjetra ndryshohen vakt pas vakti te Ushqimi.
    const date = askedFoodDate(asked, today) === shiftDate(today, -1) ? shiftDate(today, -1) : today
    const day = await nutritionDay(store, date, now)
    const yesterday: Partial<Record<MealKey, boolean>> = {}
    for (const meal of day.meals) yesterday[meal.meal] = (await yesterdayMeal(store, date, meal.meal)) !== null
    // Një orë e vetme për kartën, butonin poshtë dhe veprimet e tyre: ajo që thotë butoni është ajo që bën.
    const nowMinutes = day.isToday ? minutesInFoodDay(now, date) : Infinity
    return { day, yesterday, nowMinutes }
  }, [asked])
  const { toast, show, clear } = useFoodToast()
  // Një prekje e dyfishtë vjen para rivizatimit: kyçi është ref, jo gjendje.
  const logging = useRef(false)
  const [busy, setBusy] = useState(false)
  const back = view ? foodDayPath(view.day) : '/ushqimi'

  if (!view) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('foodday.close.title')} fallback={back} back={t('foodday.close.back')} />
        <div aria-hidden className="h-36 rounded-lg bg-surface" />
        <div aria-hidden className="h-36 rounded-lg bg-surface" />
      </div>
    )
  }
  const { day, yesterday, nowMinutes } = view
  const done = day.meals.filter(isClosedMeal).length
  const left = day.meals.length - done
  const due = dueMeals(day.meals, nowMinutes).map((meal) => meal.meal)
  const planned = plannedDueMeals(day.meals, nowMinutes)
  const asYesterday = planned.filter((meal) => yesterday[meal.meal] === true)
  const protein = Math.round(day.totals.proteinG)
  const target = day.targets ? Math.round(day.targets.proteinG) : null

  // "U krye" (V96a): vaktet pa shënuar që u ka ardhur ora kapërcehen (V71), me "Zhbëj" te Ushqimi; ato që vijnë më
  // vonë sot (para gjumit) mbeten të hapura, si te rikujtuesi i mbrëmjes (V96b). Pa të tilla kthen mbrapa.
  const finish = () => {
    if (finishing) return
    dayClosed()
    if (due.length === 0) return void navigate(back)
    setFinishing(true)
    void (async () => {
      for (const meal of due) await setMealSkipped(store, day.date, meal, true)
      void navigate(back, { state: { skippedAll: { date: day.date, meals: due } } })
    })()
  }

  // Vaktet me radhë; secili lexohet sërish para se të shënohet, që ai i shënuar ndërkohë të mos dyfishohet.
  // "Zhbëj" heq vetëm rreshtat e krijuar nga kjo prekje; suplementet nuk preken.
  const logAll = (meals: readonly MealSlot[], source: typeof logTemplateMeal | typeof copyYesterdayMeal) => {
    if (logging.current) return
    logging.current = true
    setBusy(true)
    clear()
    void (async () => {
      const undos: (() => Promise<void>)[] = []
      try {
        for (const { meal } of meals) {
          const current = (await nutritionDay(store, day.date, store.now())).meals.find((entry) => entry.meal === meal)
          if (!current || isClosedMeal(current)) continue
          const result = await logWithUndo(store, day.date, meal, () => source(store, day.date, meal))
          if (result.ids.length > 0) undos.push(result.undo)
        }
      } finally {
        // Edhe kur një vakt dështon, ato që u shënuan kanë "Zhbëj".
        if (undos.length > 0) {
          show(t('closeday.logged', { count: undos.length }), async () => {
            for (const undo of undos) await undo()
          })
        }
        logging.current = false
        setBusy(false)
      }
    })()
  }

  return (
    <div className="flex min-h-full flex-col gap-4">
      <BackHeader title={day.isToday ? t('foodday.close.title') : t('foodday.close.titleYesterday')} subtitle={t('foodday.close.intro')} fallback={back} back={t('foodday.close.back')} />
      {planned.length > 0 ? <AllCard day={day} meals={planned} asYesterday={asYesterday} busy={busy} onPlan={() => logAll(planned, logTemplateMeal)} onYesterday={() => logAll(asYesterday, copyYesterdayMeal)} /> : null}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {day.meals.map((meal) => (
          <MealCard key={meal.meal} day={day} meal={meal} hasYesterday={yesterday[meal.meal] === true} />
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-3 pt-2">
        <div className={cn(surfaceClass, 'flex items-center justify-between gap-3 rounded-lg p-3.5')}>
          <div className="flex flex-col gap-1">
            <span className="type-caption text-muted-foreground">{t('foodday.close.protein')}</span>
            <span className="flex items-baseline gap-1.5">
              <span className="type-display-l tabular-nums">{protein}</span>
              <span className="type-caption text-muted-foreground tabular-nums">{target === null ? t('foodday.close.proteinUnit') : t('foodday.close.proteinOf', { target })}</span>
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="type-caption text-muted-foreground">{t('foodday.close.meals')}</span>
            <span className="type-display-s tabular-nums">{t('foodday.close.mealsOf', { done, total: day.meals.length })}</span>
          </div>
        </div>
        {/* Numrin e vakteve që do të kapërcehen e thotë butoni; këtu vetëm ato që vijnë më vonë. */}
        {left === 0 || left > due.length ? (
          <p className="text-center type-caption text-muted-foreground">{left === 0 ? t('foodday.close.done') : t('closeday.later', { count: left - due.length })}</p>
        ) : null}
        <Button variant={left === 0 ? 'primary' : 'outline'} size="xl" className="w-full" disabled={busy} onClick={() => finish()}>
          {due.length === 0 ? t('foodday.close.finish') : t('closeday.finishSkipping', { count: due.length })}
        </Button>
      </div>
      {/* Njoftimi mbetet në pamje edhe kur përdoruesi është në krye, te butoni që sapo preku. */}
      <div className="sticky bottom-2 z-10">
        <FoodToastBar toast={toast} onClear={clear} />
      </div>
    </div>
  )
}

function AllCard({ day, meals, asYesterday, busy, onPlan, onYesterday }: { day: NutritionDay; meals: MealSlot[]; asYesterday: MealSlot[]; busy: boolean; onPlan: () => void; onYesterday: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const names = (list: MealSlot[]) => list.map((meal) => mealName(t, meal.meal, day.meals)).join(', ')
  const kcal = meals.reduce((sum, meal) => sum + meal.templateTotals.kcal, 0)
  return (
    <section aria-label={t('closeday.all')} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-3.5')}>
      <p className="text-[15px] leading-[1.45] tabular-nums">{t('closeday.allText', { meals: names(meals), kcal: kcalText(i18n, kcal) })}</p>
      <div className={cn('grid gap-2', asYesterday.length > 0 && 'grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]')}>
        <Button variant="primary" size="lg" className="px-3" disabled={busy} onClick={onPlan}>
          {t('closeday.all')}
        </Button>
        {asYesterday.length > 0 ? (
          <Button variant="secondary" ground="card" size="lg" className="px-3 text-lg" disabled={busy} onClick={onYesterday}>
            {t('closeday.allYesterday')}
          </Button>
        ) : null}
      </div>
      {asYesterday.length > 0 && asYesterday.length < meals.length ? <p className="type-caption text-muted-foreground">{t('closeday.yesterdayOnly', { meals: names(asYesterday) })}</p> : null}
    </section>
  )
}

function MealCard({ day, meal, hasYesterday }: { day: NutritionDay; meal: MealSlot; hasYesterday: boolean }) {
  const i18n = useI18n()
  const { t } = i18n
  const [busy, setBusy] = useState(false)
  const name = mealName(t, meal.meal, day.meals)
  const plan = meal.template.map((line) => foodName(t, { name: line.name, sourceId: line.sourceId })).join(', ')
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    void action().finally(() => setBusy(false))
  }
  const state =
    meal.status === 'done'
      ? t('foodday.close.logged', { kcal: kcalText(i18n, meal.totals.kcal), protein: Math.round(meal.totals.proteinG) })
      : meal.status === 'skipped'
        ? t('foodday.skipped')
        : t('foodday.close.unlogged')
  const action = 'h-11 min-w-0 px-3 font-text text-[13px] leading-none font-semibold normal-case tracking-normal'
  return (
    <li className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-lg p-3.5')}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="type-title">{name}</h2>
        <span className={cn('shrink-0 text-sm leading-5 font-semibold tabular-nums', isClosedMeal(meal) ? 'text-foreground' : 'text-muted-foreground')}>{state}</span>
      </div>
      <p className="truncate text-sm leading-5 text-muted-foreground">
        {meal.status === 'done' ? meal.entries.map((entry) => foodName(t, entry)).join(', ') : plan || t('foodday.close.noPlan')}
      </p>
      {meal.status === 'done' ? (
        <Link to={`/ushqimi?${day.isToday ? '' : `data=${day.date}&`}vakti=${meal.meal}`} aria-label={t('foodday.close.editFor', { meal: name })} className={cn(buttonVariants({ variant: 'secondary' }), action, 'self-start px-4')}>
          {t('food.edit')}
        </Link>
      ) : meal.status === 'skipped' ? (
        <Button variant="secondary" aria-label={t('foodday.unskipFor', { meal: name })} disabled={busy} className={cn(action, 'self-start px-4')} onClick={() => run(() => setMealSkipped(store, day.date, meal.meal, false))}>
          {t('foodday.unskip')}
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" aria-label={t('foodday.asPlanFor', { meal: name })} disabled={busy || meal.template.length === 0} className={action} onClick={() => run(() => logWithUndo(store, day.date, meal.meal, () => logTemplateMeal(store, day.date, meal.meal)))}>
            {t('food.quick.plan')}
          </Button>
          <Button variant="secondary" aria-label={t('foodday.close.yesterdayFor', { meal: name })} disabled={busy || !hasYesterday} className={action} onClick={() => run(() => copyYesterdayMeal(store, day.date, meal.meal))}>
            {t('food.quick.yesterday')}
          </Button>
          <Link to={addFoodPath(meal.meal, day)} aria-label={t('foodday.close.otherFor', { meal: name })} className={cn(buttonVariants({ variant: 'secondary' }), action)}>
            {t('foodday.close.other')}
          </Link>
          <Button variant="secondary" aria-label={t('foodday.skipFor', { meal: name })} disabled={busy} className={action} onClick={() => run(() => setMealSkipped(store, day.date, meal.meal, true))}>
            {t('foodday.skip')}
          </Button>
        </div>
      )}
    </li>
  )
}
