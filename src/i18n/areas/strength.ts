import type { Messages, TranslationOf } from '../translate'

// Forca kundrejt garuesve (V121) dhe fotot krah për krah (V123), SPEC §0.3m. Çelësat: 'strength.*', 'compare.*'.

export const sq = {
  'strength.title': 'Forca kundrejt garuesve',
  'compare.title': 'Krahaso fotot',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'strength.title': 'Strength against lifters',
  'compare.title': 'Compare photos',
}
