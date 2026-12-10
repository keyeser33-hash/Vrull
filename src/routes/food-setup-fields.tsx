import { InsightCard } from '@/components/ui/insight-card'
import { type FoodLogging, MEAL_SETS } from '@/data/schedule-settings'
import { mealName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Dy pyetjet e "Si ha ti" (V68, V69): sa vakte ha përdoruesi (3, 4 ose 5) dhe kur i shënon. Të njëjtat fusha te
// Ushqimi (`food-setup.tsx`) dhe te hapat e parë (`onboarding.tsx`, V94).

export type MealCount = 3 | 4 | 5

const COUNTS: readonly MealCount[] = [3, 4, 5]
const MODES: readonly FoodLogging[] = ['day', 'evening']
const option = 'min-h-12 rounded-md border px-3 py-2 text-center text-[15px] leading-5 font-semibold transition-transform duration-100 ease-out motion-safe:active:scale-[0.97]'
const picked = (on: boolean) => (on ? 'border-foreground bg-foreground text-background' : 'border-border bg-surface text-foreground')

export function FoodSetupFields({
  meals,
  logging,
  onMeals,
  onLogging,
}: {
  /** `null`: pyetja e vakteve nuk shfaqet (hapat e parë me "Plani i Jimit", ku vaktet mbeten ato të planit). */
  meals: MealCount | null
  logging: FoodLogging
  onMeals: (meals: MealCount) => void
  onLogging: (logging: FoodLogging) => void
}) {
  const { t } = useI18n()
  return (
    <>
      {meals === null ? null : (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="mb-2 type-label text-muted-foreground">{t('foodday.setup.meals')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {COUNTS.map((value) => (
              <button key={value} type="button" aria-pressed={meals === value} onClick={() => onMeals(value)} className={cn(option, picked(meals === value))}>
                {t('foodday.setup.mealsOption', { count: value })}
              </button>
            ))}
          </div>
          <p className="text-sm leading-5 text-muted-foreground">{t('foodday.setup.mealsList', { meals: MEAL_SETS[meals].map((meal) => mealName(t, meal, MEAL_SETS[meals])).join(', ') })}</p>
        </fieldset>
      )}
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-2 type-label text-muted-foreground">{t('foodday.setup.logging')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((value) => (
            <button key={value} type="button" aria-pressed={logging === value} onClick={() => onLogging(value)} className={cn(option, 'min-h-16', picked(logging === value))}>
              {t(`foodday.setup.logging.${value}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <InsightCard icon={null}>
        <b className="font-semibold">{t('foodday.setup.effect')}</b>
        <br />
        {t(`foodday.setup.effect.${logging}`)}
      </InsightCard>
    </>
  )
}
