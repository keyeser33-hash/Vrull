import type { Messages, TranslationOf } from '../translate'

// Ritmi i setit (V228). Çelësat: 'rhythm.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'rhythm.title': 'Ritmi',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'rhythm.title': 'Rhythm',
}
