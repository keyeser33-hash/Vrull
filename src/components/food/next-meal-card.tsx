import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { store } from '@/data/app-data'
import { type MealSlot, type NutritionDay, logTemplateMeal } from '@/data/nutrition'
import { mealName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { kcalText, relativeTime } from '@/routes/nutrition-format'
import { minutesInFoodDay } from '@/nutrition/food-day'
import type { MealKey } from '@/nutrition/meals'
import { logWithUndo } from './meal-actions'
import type { ShowToast } from './meal-sheet'
import { planNames } from './plan-names'

// Vakti i radhës në krye të Ushqimit (V149): karta e ngjeshur pas DayHero, vetëm te dita e sotme. "Si në plan" është
// prushi i vetëm i ekranit. Te "Dita" i njëjti vakt del si rresht i thjeshtë (`hoistedNext`, plan-names.ts).

export function NextMealCard({ day, meal, now, onOpen, onToast }: { day: NutritionDay; meal: MealSlot; now: Date; onOpen: (meal: MealKey) => void; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, lang } = i18n
  const [busy, setBusy] = useState(false)
  const name = mealName(t, meal.meal, day.meals)
  const hasPlan = meal.template.length > 0
  return (
    <section aria-labelledby="next-meal" className={cn(surfaceClass, 'flex min-w-0 flex-col gap-2 rounded-xl p-3.5')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] leading-[1.35] font-semibold text-ember-text">{t('foodday.nextIn', { span: relativeTime(i18n, meal.minutes, minutesInFoodDay(now, day.date)) })}</span>
        {hasPlan ? <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{t('foodday.nextTotals', { kcal: kcalText(i18n, meal.templateTotals.kcal), protein: Math.round(meal.templateTotals.proteinG) })}</span> : null}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="next-meal" className="type-display-s">
          {name}
        </h2>
        <span className="text-[15px] leading-5 font-semibold text-muted-foreground tabular-nums">{meal.time}</span>
      </div>
      {hasPlan ? <p className="m-0 line-clamp-2 text-[15px] leading-5">{planNames(t, lang, meal)}</p> : <p className="m-0 type-caption text-muted-foreground">{t('food.noTemplate')}</p>}
      <div className="flex gap-2">
        <Button
          variant="primary"
          size="lg"
          className="min-w-0 flex-1 px-3"
          disabled={busy || !hasPlan}
          onClick={() => {
            setBusy(true)
            void (async () => {
              const { kcal, undo } = await logWithUndo(store, day.date, meal.meal, () => logTemplateMeal(store, day.date, meal.meal))
              onToast(t('foodday.added', { meal: name, kcal: Math.round(kcal) }), undo)
            })().finally(() => setBusy(false))
          }}
        >
          {t('food.quick.plan')}
        </Button>
        <Button variant="outline" size="lg" className="px-4" onClick={() => onOpen(meal.meal)}>
          {t('food.edit')}
        </Button>
      </div>
    </section>
  )
}
