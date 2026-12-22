import type { Messages, TranslationOf } from '../translate'

// Pesha e synuar (V189). Çelësat: 'goalWeight.*'.

export const sq = {
  'goalWeight.title': 'Pesha e synuar',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'goalWeight.title': 'Goal weight',
}
