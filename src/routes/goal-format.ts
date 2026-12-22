import type { I18n } from '@/i18n'
import type { LiftOutlook } from '@/data/exercise-goals'
import { formatWeight, type WeightUnit } from '@/lib/weight-unit'
import type { ExerciseGoal, GoalStatus } from '@/progress/exercise-goal'

// Fjalët e synimit (V186) dhe të ngecjes (V188), të përbashkëta për faqen e ushtrimit, fletën dhe Progresin.

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

/** "1 mars", me vitin kur s'është ky vit. */
export function goalDate({ fmt }: I18n, date: string, today: string): string {
  return fmt.date(atNoon(date), { weekday: false, year: date.slice(0, 4) !== today.slice(0, 4) })
}

/** "80 kg × 5". */
export const goalText = ({ fmt }: I18n, goal: Pick<ExerciseGoal, 'kg' | 'reps'>, unit: WeightUnit) => `${formatWeight(fmt, goal.kg, unit)} × ${fmt.number(goal.reps)}`

export function statusText(i18n: I18n, status: GoalStatus, today: string): string {
  const { t } = i18n
  if (status.kind === 'date') return t(status.late ? 'goal.dateLate' : 'goal.date', { date: goalDate(i18n, status.date, today) })
  if (status.kind === 'reached') return t('goal.reached', { date: goalDate(i18n, status.on, today) })
  return t(`goal.${status.kind}`)
}

/** Rreshti i vogël te Progresi › Forca; null kur ushtrimi nuk ka as synim, as ngecje. */
export function outlookDetail(i18n: I18n, outlook: LiftOutlook | undefined, unit: WeightUnit, today: string): string | null {
  const { t } = i18n
  if (outlook?.goal) {
    const goal = goalText(i18n, outlook.goal, unit)
    if (outlook.status?.kind === 'date') return t('goal.list.date', { goal, date: goalDate(i18n, outlook.status.date, today) })
    return t(outlook.status?.kind === 'reached' ? 'goal.list.reached' : 'goal.list.plain', { goal })
  }
  return outlook?.stall ? t('goal.list.stall', { date: goalDate(i18n, outlook.stall.since, today) }) : null
}
