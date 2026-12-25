import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon, type IconName } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { saveMealAsUsual } from '@/data/meal-move'
import { type MealSlot, type NutritionDay, removeDiaryEntry, logTemplateMeal } from '@/data/nutrition'
import { mealPortions, type OwnMealItem, ownMeals } from '@/data/own-meals'
import { lastMeal, logPortions } from '@/data/quick-food'
import { setMealSkipped } from '@/data/schedule-settings'
import { setSupplementTaken } from '@/data/supplements'
import { foodName, mealName, portionText } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { addFoodPath } from '@/nutrition/food-route'
import { gramsText, kcalText, macrosLine } from '@/routes/nutrition-format'
import { QuickMacrosSheet } from '@/routes/meal-quick'
import { FoodTile } from './food-tile'
import { logWithUndo } from './meal-actions'
import { MoveMealSheet } from './move-meal-sheet'
import { SupplementChip } from './supplement-chip'
import { SaveMealSheet } from './own-meal-sheets'
import { useMealPhoto } from './use-meal-photo'

// Fleta e vaktit (bordi "Ushqimi · Fleta e vaktit"; SPEC §0.3h): regjistrimet me heqjen, artikujt e planit me sasinë
// që hap Planin tim dhe "Ndërro", "Shto ushqim", Si dje ose Si më parë (V179) · Foto · Makrot · Barkodi, "Vaktet e mia"
// (V178), suplementet e vaktit si çipa, dhe "Si në plan" (prushi, i vetmi i fletës). Pas "Si në plan", "Si dje" ose një
// vakti të ruajtur fleta mbyllet dhe njoftimi jep "Zhbëj".

/** Sa vakte të ruajtura dalin te fleta; të tjerat janë te kërkimi. */
const OWN_MEALS_SHOWN = 4

export type ShowToast = (text: string, undo: () => Promise<unknown> | void) => void

export function MealSheet({ day, meal, onClose, onToast }: { day: NutritionDay; meal: MealSlot; onClose: () => void; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const [macros, setMacros] = useState(false)
  const [busy, setBusy] = useState(false)
  const [moving, setMoving] = useState(false)
  const photo = useMealPhoto(day.date, meal.meal, day.meals)
  const [naming, setNaming] = useState<OwnMealItem[] | null>(null)
  const last = useLocalQuery(() => lastMeal(store, day.date, meal.meal), [day.date, meal.meal])
  const own = useLocalQuery(() => ownMeals(store), [])
  // Dje ky vakt ishte bosh: "Si më parë" merr herën e fundit dhe emri i butonit thotë datën.
  const earlier = !!last && last.date !== shiftDate(day.date, -1)
  if (moving) return <MoveMealSheet day={day} meal={meal} onClose={() => setMoving(false)} onMoved={onClose} onToast={onToast} />
  if (naming)
    return (
      <SaveMealSheet
        items={naming}
        onClose={() => setNaming(null)}
        onSaved={(name, undo) => {
          onClose()
          onToast(t('ownmeal.saved', { name }), undo)
        }}
      />
    )
  if (macros) return <QuickMacrosSheet date={day.date} meal={meal} plan={day.meals} onClose={() => setMacros(false)} onSaved={({ kcal, ids }) => {
    onClose()
    onToast(t('foodday.added', { meal: mealName(t, meal.meal, day.meals), kcal }), async () => {
      for (const id of ids) await removeDiaryEntry(store, id)
    })
  }} />

  const label = mealName(t, meal.meal, day.meals)
  const planLink = (extra = '') => `/ushqimi/plani?vakti=${meal.meal}${day.dayType === 'rest' ? '&dita=pushimi' : ''}${extra}`
  const planned = meal.status !== 'done' && meal.template.length > 0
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
      ? t('food.totals', { kcal: kcalText(i18n, meal.totals.kcal), macros: macrosLine(i18n, meal.totals) })
      : planned
        ? t('foodday.sheet.plan', { kcal: kcalText(i18n, meal.templateTotals.kcal), macros: macrosLine(i18n, meal.templateTotals) })
        : t('food.quick.empty')
  // Tre veprimet e vaktit të ngrënë në një rresht; në 390 px hyjnë në të dyja gjuhët, dhe kalojnë poshtë me shkrim të madh.
  const doneAction = 'px-2 font-text text-sm font-semibold normal-case tracking-normal'
  const action = 'h-16 min-w-0 flex-col gap-1 px-1 text-center font-text text-[13px] leading-[1.1] font-semibold whitespace-normal normal-case tracking-normal'
  const logLast = () => run(() => logPortions(store, day.date, meal.meal, last!.items))
  const lastDate = earlier ? new Date(`${last.date}T12:00:00`) : null
  const grid: { key: string; icon: IconName; text: string; disabled?: boolean; onClick?: () => void; to?: string }[] = [
    ...(earlier ? [] : [{ key: 'last', icon: 'rrotullo' as const, text: t('foodday.sheet.yesterday'), disabled: busy || !last, onClick: logLast }]),
    { key: 'photo', icon: 'kamera', text: t('food.quick.photo'), disabled: photo.disabled, onClick: photo.open },
    { key: 'macros', icon: 'laps', text: t('food.quick.macros'), onClick: () => setMacros(true) },
    { key: 'barcode', icon: 'barkodi-vija', text: t('foodday.sheet.barcode'), to: addFoodPath(meal.meal, day, { barkod: '1' }) },
  ]
  return (
    <Sheet
      title={`${label} · ${meal.time}`}
      description={description}
      onClose={onClose}
      footer={
        planned ? (
          <Button variant="primary" className="h-auto min-h-16 w-full justify-between gap-3 rounded-md px-4 py-2.5 text-left normal-case" disabled={busy} onClick={() => run(() => logTemplateMeal(store, day.date, meal.meal))}>
            <span className="text-2xl leading-none">{t('food.quick.plan')}</span>
            <span className="shrink-0 font-text text-sm font-medium tracking-normal tabular-nums">{t('foodday.sheet.planDetail', { count: meal.template.length, kcal: Math.round(meal.templateTotals.kcal) })}</span>
          </Button>
        ) : undefined
      }
    >
      {meal.entries.length > 0 ? (
        <ul className="flex shrink-0 flex-col tabular-nums">
          {meal.entries.map((entry) => {
            const name = foodName(t, entry)
            return (
              <li key={entry.id} className="flex min-h-14 items-center gap-3 border-t border-border first:border-t-0">
                <FoodTile size="md" names={[entry.name, name]} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base leading-6">{name}</span>
                  <span className="text-xs leading-4 text-muted-foreground">
                    {entry.grams === null ? '' : `${gramsText(i18n, entry.grams)} · `}
                    {kcalText(i18n, entry.kcal)} kcal
                  </span>
                </span>
                <Button variant="ghost" size="icon" aria-label={t('food.remove', { food: name })} onClick={() => void removeDiaryEntry(store, entry.id)}>
                  <Icon name="fshi" size={20} />
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
      {planned ? (
        <ul className="flex shrink-0 flex-col border-b border-border tabular-nums">
          {meal.template.map((line, index) => {
            const name = foodName(t, { name: line.name, sourceId: line.sourceId })
            const portion = portionText(t, fmt, line.portion)
            return (
              <li key={`${line.food}-${index}`} className="flex min-h-16 items-center gap-3 border-t border-border">
                <FoodTile size="md" names={[line.name, name]} />
                <Link to={planLink()} aria-label={t('foodday.sheet.quantity', { food: name, portion })} className="flex min-h-[60px] min-w-0 flex-1 flex-col justify-center gap-0.5 text-left">
                  <span className="truncate text-base leading-6 font-semibold">{name}</span>
                  <span className="text-sm leading-5">
                    <span className="underline decoration-muted-foreground underline-offset-[3px]">{portion}</span>
                    <span className="text-muted-foreground">{` · ${t('foodday.sheet.lineMacros', { kcal: kcalText(i18n, line.kcal), protein: Math.round(line.proteinG) })}`}</span>
                  </span>
                </Link>
                <Link to={planLink(`&nderro=${index}`)} aria-label={t('foodday.sheet.swap', { food: name })} className={cn(buttonVariants({ variant: 'secondary', size: 'icon' }), 'shrink-0')}>
                  <Icon name="nderro" size={20} />
                </Link>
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
          <Button variant="ghost" className={doneAction} disabled={busy} onClick={() => setMoving(true)}>
            {t('foodday.move.action')}
          </Button>
          {/* Pa pluhurat e suplementeve, që kanë çipat e tyre: një vakt vetëm me to nuk ka çfarë të ruajë. */}
          <Button variant="ghost" className={doneAction} disabled={busy} onClick={() => void mealPortions(store, day.date, meal.meal).then((items) => (items.length > 0 ? setNaming(items) : undefined))}>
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
  )
}
