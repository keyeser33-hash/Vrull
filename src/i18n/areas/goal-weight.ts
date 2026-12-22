import type { Messages, TranslationOf } from '../translate'

// Pesha e synuar (V189) dhe dyshemeja e kalorive (V190). Çelësat: 'goalWeight.*'.

export const sq = {
  'goalWeight.title': 'Pesha e synuar',
  // Kontrolli javor te dyshemeja (V190).
  'goalWeight.check.floor': 'Kaloritë janë te kufiri i sigurt dhe nuk ulen më. Objektivat mbeten si janë.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'goalWeight.title': 'Goal weight',
  'goalWeight.check.floor': 'Your calories are already at the safe minimum. Your targets stay as they are.',
}
