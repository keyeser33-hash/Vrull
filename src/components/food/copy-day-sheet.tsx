import { useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { copyDay, type CopyMeal, copyMeals, copySources, copyTargetDate } from '@/data/copy-day'
import { foodName, mealName, nameInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import type { MealKey } from '@/nutrition/meals'
import { kcalText } from '@/routes/nutrition-format'
import { capitalize } from '@/routes/week-format'
import type { ShowToast } from './meal-sheet'

// Kopjo një ditë (V237b): pa `from`, zgjidhet dita; me të, vaktet (të zgjedhura, përveç atyre që sot kanë ushqime). Prushi vetëm te butoni i
// kopjimit. Pas tij njoftimi ka "Zhbëj", si te vaktet.

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

export function CopyDaySheet({ today, from, onPick, onClose, onCopied, onToast }: { today: string; from: string | null; onPick: (date: string) => void; onClose: () => void; onCopied: () => void; onToast: ShowToast }) {
  return from === null ? <SourceSheet today={today} onPick={onPick} onClose={onClose} /> : <MealsSheet key={from} today={today} from={from} onClose={onClose} onCopied={onCopied} onToast={onToast} />
}

function SourceSheet({ today, onPick, onClose }: { today: string; onPick: (date: string) => void; onClose: () => void }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const sources = useLocalQuery(() => copySources(store, today), [today])
  return (
    <Sheet title={t('plate.copy.day')} description={t('plate.copy.pick')} onClose={onClose}>
      <ul className="m-0 flex shrink-0 list-none flex-col p-0">
        {sources?.map((source) => (
          <li key={source.date} className="border-t border-border first:border-t-0">
            <button type="button" onClick={() => onPick(source.date)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="type-body-strong">{capitalize(fmt.date(atNoon(source.date)))}</span>
                <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{t('plate.copy.dayDetail', { count: source.meals, kcal: kcalText(i18n, source.kcal) })}</span>
              </span>
              <Icon name="poshte" size={18} className="-rotate-90 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

function MealsSheet({ today, from, onClose, onCopied, onToast }: { today: string; from: string; onClose: () => void; onCopied: () => void; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const data = useLocalQuery(() => copyMeals(store, from, today), [from, today])
  const [picked, setPicked] = useState<Partial<Record<MealKey, boolean>>>({})
  const [busy, setBusy] = useState(false)
  const date = copyTargetDate(store, today)
  const target = date && fmt.date(atNoon(date), { weekday: false })
  const checked = (meal: CopyMeal) => picked[meal.meal] ?? !meal.loggedToday
  const chosen = data?.meals.filter(checked) ?? []
  async function copy() {
    setBusy(true)
    try {
      const result = await copyDay(store, from, today, chosen.map((meal) => meal.meal))
      onCopied()
      const done = { count: result.meals, kcal: kcalText(i18n, result.kcal) }
      if (result.meals > 0) onToast(target ? t('plate.copy.doneDate', { ...done, date: target }) : t('plate.copy.done', done), result.undo)
    } catch {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={target ? t('plate.copy.toDate', { date: target }) : t('plate.copy.toToday')}
      description={target ? t('plate.copy.fromDate', { date: fmt.date(atNoon(from)), target }) : t('plate.copy.from', { date: fmt.date(atNoon(from)) })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" className="w-full" disabled={busy || chosen.length === 0} onClick={() => void copy()}>
          {target ? t('plate.copy.confirmDate', { count: chosen.length, date: target }) : t('plate.copy.confirm', { count: chosen.length })}
        </Button>
      }
    >
      {data && data.meals.length === 0 ? <p className="text-sm text-muted-foreground">{t('plate.copy.empty')}</p> : null}
      <ul className="m-0 flex shrink-0 list-none flex-col p-0 tabular-nums">
        {data?.meals.map((meal) => {
          const name = mealName(t, meal.meal, data.day.meals)
          const foods = meal.foods.map((food, index) => (index === 0 ? foodName(t, food) : nameInSentence(foodName(t, food), lang))).join(', ')
          return (
            <li key={meal.meal} className="border-t border-border first:border-t-0">
              <label className="flex min-h-16 cursor-pointer items-center gap-3 py-2">
                <input type="checkbox" checked={checked(meal)} onChange={() => setPicked({ ...picked, [meal.meal]: !checked(meal) })} className="size-5 shrink-0 accent-current" />
                <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5', !checked(meal) && 'text-muted-foreground')}>
                  <span className="type-body-strong">{name}</span>
                  {meal.loggedToday ? <span className="text-[13px] leading-[1.35] text-muted-foreground">{target ? t('plate.copy.loggedDate', { date: target }) : t('plate.copy.logged')}</span> : null}
                  <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{foods}</span>
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">{`${kcalText(i18n, meal.kcal)} kcal`}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
