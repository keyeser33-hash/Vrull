import type { I18n } from '@/i18n'
import type { LiftOutlook } from '@/data/exercise-goals'
import { shiftDate } from '@/lib/calendar'
import { formatWeight, type WeightUnit } from '@/lib/weight-unit'
import type { ExerciseGoal, GoalStatus } from '@/progress/exercise-goal'

// Fjalët e synimit (V186) dhe të ngecjes (V188), të përbashkëta për faqen e ushtrimit, fletën dhe Progresin.

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

/** Më larg se kaq ditë, "1 mars" mund të lexohet si ai i vitit tjetër. */
const YEAR_DAYS = 300

/** "1 mars"; me vitin vetëm kur është larg. */
export function goalDate({ fmt }: Pick<I18n, 'fmt'>, date: string, today: string): string {
  const far = date > shiftDate(today, YEAR_DAYS) || date < shiftDate(today, -YEAR_DAYS)
  return fmt.date(atNoon(date), { weekday: false, year: far })
}

/** "80 kg × 5". */
export const goalText = ({ fmt }: I18n, goal: Pick<ExerciseGoal, 'kg' | 'reps'>, unit: WeightUnit) => `${formatWeight(fmt, goal.kg, unit)} × ${fmt.number(goal.reps)}`

export function statusText(i18n: I18n, status: GoalStatus, today: string): string {
  const { t } = i18n
  if (status.kind === 'date') return t(status.late ? 'goal.dateLate' : 'goal.date', { date: goalDate(i18n, status.date, today) })
  if (status.kind === 'reached') return t('goal.reached', { date: goalDate(i18n, status.on, today) })
  return t(`goal.${status.kind}`)
}

/**
 * Rreshti i vogël te Progresi › Forca; null kur ushtrimi nuk ka as synim, as ngecje. Me `after` vazhdon pas ndryshimit
 * ("+4,7 kg · synimi …", V218d), pa shkronjë të madhe.
 */
export function outlookDetail(i18n: I18n, outlook: LiftOutlook | undefined, unit: WeightUnit, today: string, { after = false } = {}): string | null {
  const text = detailText(i18n, outlook, unit, today)
  return after && text ? text.charAt(0).toLocaleLowerCase(i18n.fmt.locale) + text.slice(1) : text
}

function detailText(i18n: I18n, outlook: LiftOutlook | undefined, unit: WeightUnit, today: string): string | null {
  const { t } = i18n
  if (outlook?.goal) {
    const goal = goalText(i18n, outlook.goal, unit)
    if (outlook.status?.kind === 'date') return t('goal.list.date', { goal, date: goalDate(i18n, outlook.status.date, today) })
    if (outlook.status?.kind === 'reached') return t('goal.list.reached', { goal })
    return t(outlook.stall ? 'goal.list.stalled' : 'goal.list.plain', { goal })
  }
  return outlook?.stall ? t('goal.list.stall', { date: goalDate(i18n, outlook.stall.since, today) }) : null
}
