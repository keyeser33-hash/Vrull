import type { Messages, TranslationOf } from '../translate'

// Njësia e peshës (V115, SPEC §0.3l): kg ose lb te Cilësimet › Pamja dhe hapat e parë. Çelësat: 'units.*'.

export const sq = {
  'units.weight': 'Njësia e peshës',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'units.weight': 'Weight unit',
}
