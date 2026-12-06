import type { Messages, TranslationOf } from '../translate'

// Uji sipas motit (V127, SPEC §0.3n): Cilësimet › Uji dhe moti, shtesa te Sot. Çelësat: 'weather.*'.

export const sq = {
  'weather.title': 'Uji dhe moti',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'weather.title': 'Water and weather',
}
