import type { I18n } from '@/i18n'
import type { AdaptedSlot, AdaptOptions, AdaptResult } from '@/program/adapt'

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

/** Çfarë ndryshon, sipas llojit: të ndërruarat dhe të shkurtuarat, "Sot jo", të mbyllurat me setet e bëra. */
export function splitChanges(source: { slots: { slotId: string; done: number }[] }, result: Pick<AdaptResult, 'slots'>) {
  const done = new Map(source.slots.map((slot) => [slot.slotId, slot.done]))
  const gone = (slot: AdaptedSlot) => slot.sets < slot.planSets && slot.sets <= (done.get(slot.slotId) ?? 0)
  const changed = result.slots.filter((slot) => !gone(slot) && (slot.swap !== null || slot.sets !== slot.planSets))
  const dropped = result.slots.filter((slot) => gone(slot) && slot.sets === 0)
  const stopped = result.slots.filter((slot) => gone(slot) && slot.sets > 0)
  return { changed, dropped, stopped, kept: result.slots.length - changed.length - dropped.length - stopped.length }
}

/** Sa shkronja emrash hyjnë te rreshti pranë butonit; më shumë dalin si numër. */
const SUMMARY_NAMES_MAX = 44

/**
 * Ndryshimet me pak fjalë, pranë butonit (V217): "2 të ndërruara · Sot jo: Front Squat, Leg Extension". Kur emrat
 * nuk nxënë, sa ushtrime; null kur asgjë nuk ndryshon.
 */
export function adaptSummary(
  { t }: Pick<I18n, 't'>,
  source: { slots: { slotId: string; done: number }[] },
  result: Pick<AdaptResult, 'slots'>,
  name: (slot: AdaptedSlot) => string,
): string | null {
  const { changed, dropped, stopped } = splitChanges(source, result)
  const swapped = changed.filter((slot) => slot.swap !== null).length
  const fewer = changed.filter((slot) => slot.swap === null && slot.sets < slot.planSets).length + stopped.length
  const names = dropped.map(name).join(', ')
  const parts = [
    swapped ? t('adapt.summary.swapped', { count: swapped }) : null,
    fewer ? t('adapt.summary.fewer', { count: fewer }) : null,
    dropped.length ? `${t('adapt.dropped')}: ${names.length > SUMMARY_NAMES_MAX ? t('adapt.exercises', { count: dropped.length }) : names}` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}
