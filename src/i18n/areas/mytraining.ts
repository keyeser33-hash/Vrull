import type { Messages, TranslationOf } from '../translate'

// Pas nisjes (V104; bordet "Sot, dita e parë" dhe "Cilësimet › Stërvitja ime"): karta "Mirë se erdhe"
// te Sot dhe seksioni "Stërvitja ime" te Cilësimet. Çelësat: 'mytraining.*'.

export const sq = {
  'mytraining.title': 'Stërvitja ime',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'mytraining.title': 'My training',
}
