import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { store, useLocalQuery } from '@/data/app-data'
import { currentFoodDate } from '@/data/nutrition'
import { type FoodLogging, mealPlanOn, readSchedule, saveFoodSetup } from '@/data/schedule-settings'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { FoodSetupFields, type MealCount } from './food-setup-fields'

// Nisja e Ushqimit (V68, V69; bordet "1 · Plani im" dhe "13 · Hapat e parë" te kanavaca "Vrull - Propozimi UX"): sa
// vakte ha përdoruesi (3, 4 ose 5) dhe kur i shënon (gjatë ditës ose në mbrëmje). "Ruaj" heq vaktet e tepërta nga
// plani (nga nesër), ruan mënyrën e regjistrimit dhe hap Planin tim, ku përdoruesi shkruan çfarë ha zakonisht.

export function FoodSetupPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const saved = useLocalQuery(async () => {
    const today = await currentFoodDate(store, store.now())
    const schedule = await readSchedule(store)
    // Numri i tanishëm i vakteve (pa ato rreth stërvitjes), i afruar te 3–5.
    const kept = 7 - mealPlanOn(schedule.plan, shiftDate(today, 1)).removed.filter((meal) => meal !== 'pre_workout' && meal !== 'post_workout').length
    return { today, meals: (kept <= 3 ? 3 : kept >= 5 && kept < 7 ? 5 : 4) as MealCount, logging: schedule.plan.logging }
  }, [])
  const [meals, setMeals] = useState<MealCount | null>(null)
  const [logging, setLogging] = useState<FoodLogging | null>(null)
  const [busy, setBusy] = useState(false)

  if (!saved) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('foodday.setup.title')} fallback="/ushqimi" back={t('foodday.setup.back')} />
        <div aria-hidden className="h-40 rounded-lg bg-surface" />
      </div>
    )
  }
  const count = meals ?? saved.meals
  const mode = logging ?? saved.logging ?? 'evening'
  return (
    <div className="flex min-h-full flex-col gap-5">
      <BackHeader title={t('foodday.setup.title')} subtitle={t('foodday.setup.intro')} fallback="/ushqimi" back={t('foodday.setup.back')} />
      <FoodSetupFields meals={count} logging={mode} onMeals={setMeals} onLogging={setLogging} />
      <div className="mt-auto flex flex-col gap-3 pt-2">
        <p className="text-center type-caption text-muted-foreground">{t('foodday.setup.fromTomorrow')}</p>
        <Button
          variant="primary"
          size="xl"
          className="w-full"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void saveFoodSetup(store, { meals: count, logging: mode }, saved.today).then(() => navigate('/ushqimi/plani', { replace: true }))
          }}
        >
          {t('foodday.setup.save')}
        </Button>
      </div>
    </div>
  )
}
