import type { Messages, TranslationOf } from '../translate'

// Rrëshqitësi i kohës te Trupi dhe Makina e kohës (V230). Çelësat: 'bodytime.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'bodytime.title': 'Makina e kohës',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'bodytime.title': 'Time machine',
}
