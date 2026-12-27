import type { Messages, TranslationOf } from '../translate'

// Intervalet e kardios (V235). Çelësat: 'intervals.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'intervals.title': 'Intervale',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'intervals.title': 'Intervals',
}
