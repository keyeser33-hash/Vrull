import type { Messages, TranslationOf } from '../translate'

// Ngrohja me hapa (V229). Çelësat: 'warmflow.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'warmflow.title': 'Ngrohja me hapa',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'warmflow.title': 'Guided warm-up',
}
