import type { I18n } from '@/i18n'
import { formatWeight, type WeightUnit } from '@/lib/weight-unit'
import type { GoalWeightView } from '@/nutrition/goal-weight'

// Tekstet e peshës së synuar (V189) për Objektivat dhe Progresin.

/** "31 mars": data është gjithnjë brenda 52 javëve, ndaj viti nuk duhet. */
export const goalDate = ({ fmt }: Pick<I18n, 'fmt'>, date: string) => fmt.date(new Date(`${date}T12:00:00`), { weekday: false })

/** "82 kg" / "180,8 lb". */
export const goalWeightText = ({ fmt }: Pick<I18n, 'fmt'>, kg: number, unit: WeightUnit) => formatWeight(fmt, kg, unit, { maxDigits: 1 })

/** Kur arrihet: "rreth 31 mars", ose pse nuk ka datë. */
export function goalWeightWhen(i18n: I18n, view: GoalWeightView): string {
  const { t } = i18n
  if (view.state === 'reached' || view.state === 'stale' || view.state === 'far') return t(`goalWeight.${view.state}`)
  if (view.remainingKg === 0) return t('goalWeight.confirm')
  return view.date ? t('goalWeight.around', { date: goalDate(i18n, view.date) }) : t('goalWeight.noDate')
}

/** Sa mbeten dhe kur: "edhe 4,3 kg, rreth 31 mars". */
export function goalWeightLeft(i18n: I18n, view: GoalWeightView, unit: WeightUnit): string {
  const when = goalWeightWhen(i18n, view)
  if (view.state === 'stale' || !view.remainingKg) return when
  return i18n.t('goalWeight.left', { weight: goalWeightText(i18n, view.remainingKg, unit), when })
}
