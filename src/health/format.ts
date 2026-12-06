import type { I18n } from '@/i18n'

/** "7 orë 15 min" / "7 hours 15 min"; minutat e plota. */
export function sleepText({ t }: I18n, minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes - hours * 60)
  if (hours === 0) return t('health.sleep.m', { minutes: rest })
  return rest === 0 ? t('health.sleep.h', { hours }) : t('health.sleep.hm', { hours, minutes: rest })
}

/** Shënimi i zemrës në qetësi te gatishmëria. */
export function heartNoteText({ t }: I18n, note: { bpm: number; diff: number }): string {
  if (note.diff === 0) return t('health.heart.same', { bpm: note.bpm })
  return t(note.diff > 0 ? 'health.heart.more' : 'health.heart.less', { bpm: note.bpm, diff: Math.abs(note.diff) })
}
