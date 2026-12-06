import type { Messages, TranslationOf } from '../translate'

// Cikli menstrual (V124, SPEC §0.3m): Cilësimet › Cikli, rreshti te Sot dhe shënimi te gatishmëria. Privat. Çelësat: 'cycle.*'.

export const sq = {
  'cycle.title': 'Cikli',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'cycle.title': 'Cycle',
}
