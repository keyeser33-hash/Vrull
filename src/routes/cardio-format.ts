import type { CardioEntry } from '@/data/cardio'
import type { I18n } from '@/i18n'

/** "Ecje · 30 min · 2,4 km". */
export function cardioLine({ t, fmt }: I18n, entry: Pick<CardioEntry, 'kind' | 'minutes' | 'distanceKm'>): string {
  const kind = t(`cardio.kind.${entry.kind}`)
  return entry.distanceKm === null
    ? t('cardio.line', { kind, minutes: entry.minutes })
    : t('cardio.lineDistance', { kind, minutes: entry.minutes, distance: fmt.unit(entry.distanceKm, 'km', { maxDigits: 2 }) })
}
