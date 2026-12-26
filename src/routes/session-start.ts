import type { I18n } from '@/i18n'
import { formatWeight, type WeightUnit } from '@/lib/weight-unit'
import type { Adjusted, StartWeight } from '@/program/start-weight'

/**
 * Rreshti i një peshe që është vlerësim (V212): nga vjen pesha e nisjes, ose pse seti i dytë ka tjetër peshë. Null kur
 * pesha te numri s'është më ajo e propozuara.
 */
export function startNote({ t, fmt }: I18n, unit: WeightUnit, at: { start: StartWeight | null; adjusted: Adjusted | null; weightKg: number }): string | null {
  const { start, adjusted, weightKg } = at
  if (adjusted?.weightKg === weightKg) {
    return t(adjusted.was === 'light' ? 'session.start.light' : 'session.start.heavy', { weight: formatWeight(fmt, weightKg, unit) })
  }
  if (start?.weightKg !== weightKg) return null
  return start.from.kind === 'body' ? t('session.start.body') : t('session.start.exercise', { exercise: start.from.name })
}
