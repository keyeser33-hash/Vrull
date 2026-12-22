import type { I18n } from '@/i18n'
import type { AdaptOptions } from '@/program/adapt'

/** Përshtatja e sotme me pak fjalë (V181): "30 min · Në shtëpi · Supi"; null kur stërvitja është si në plan. */
export function adaptState({ t }: Pick<I18n, 't'>, options: AdaptOptions | null): string | null {
  if (!options) return null
  const parts = [
    options.minutes === null ? null : t('adapt.time.minutes', { minutes: options.minutes }),
    options.place === 'plan' ? null : t(`adapt.place.${options.place}`),
    ...options.avoid.map((joint) => t(`adapt.joint.${joint}`)),
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}
