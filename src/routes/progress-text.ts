import { NBSP } from '@/i18n/format'
import { formatWeight, formatWeightNumber, fromKg, roundDisplay, shownChangeKg, weightUnit as phoneUnit } from '@/lib/weight-unit'
import type { I18n } from '@/i18n'
import { METRICS, type Metric } from '@/progress/metrics'

// Numrat dhe datat e Progresit në një vend, që e njëjta vlerë të shkruhet njësoj te çdo pjesë e faqes.

// Një shifër pas presjes: sa mat peshorja dhe centimetri.
export const round1 = (value: number) => Math.round(value * 10) / 10
// Kg te Progresi (pesha, e1RM) shfaqen në njësinë e zgjedhur (V115); centimetrat dhe % mbeten.
export const numberText = ({ fmt }: I18n, value: number) => formatWeightNumber(fmt, value, phoneUnit.get(), { maxDigits: 1 })
export const valueText = (i18n: I18n, metric: Metric, value: number) =>
  metric.unit === 'kg' ? formatWeight(i18n.fmt, value, phoneUnit.get(), { maxDigits: 1 }) : i18n.fmt.unit(round1(value), metric.unit, { maxDigits: 1 })
// Grafikët punojnë me numrat që shfaqen: pesha kalon në njësinë e zgjedhur (V115), etiketa merr njësinë.
export const inUnit = <T extends { value: number }>(points: T[]): T[] => (phoneUnit.get() === 'kg' ? points : points.map((point) => ({ ...point, value: fromKg(point.value, phoneUnit.get()) })))
export const shownText = ({ fmt }: I18n, value: number) => fmt.unit(round1(value), phoneUnit.get(), { maxDigits: 1 })
export const deltaText = (i18n: I18n, metric: Metric, delta: number) => {
  // Kg e një ndryshimi në lb (V221e) mbeten me të gjitha shifrat; rrumbullakimin e bën formatimi.
  const value = metric.unit === 'kg' ? delta : round1(delta)
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${valueText(i18n, metric, Math.abs(value))}`
}
export const metricName = ({ t }: I18n, metric: Metric) => t(`progress.metric.${metric.key}`)
export const WEIGHT = METRICS[0]
export const atNoon = (date: string) => new Date(`${date}T12:00:00`)
/** "1 nëntor" / "1 November". */
export const dayText = ({ fmt }: I18n, date: string) => fmt.date(atNoon(date), { weekday: false })
/** Ndryshimi është diferenca e dy vlerave siç shihen, edhe në funte (V221e). */
export const changeText = (i18n: I18n, metric: Metric, change: { delta: number; from: { date: string; value: number } }) => {
  const { from, delta } = change
  const to = from.value + delta
  const shown = metric.unit === 'kg' ? shownChangeKg(from.value, to, phoneUnit.get()) : roundDisplay(roundDisplay(to) - roundDisplay(from.value))
  // Data rri në një rresht: "23 nëntor" nuk ndahet.
  const date = dayText(i18n, from.date).replaceAll(' ', NBSP)
  const unchanged = metric.unit === 'kg' ? roundDisplay(fromKg(shown, phoneUnit.get())) === 0 : shown === 0
  return unchanged ? i18n.t('progress.noChangeFrom', { date }) : i18n.t('progress.changeFrom', { delta: deltaText(i18n, metric, shown), date })
}
