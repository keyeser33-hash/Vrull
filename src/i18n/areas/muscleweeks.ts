import type { Messages, TranslationOf } from '../translate'

// Setet për muskul ndër javë (V244). Çelësat: 'muscleweeks.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'muscleweeks.title': '12 javët e fundit',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'muscleweeks.title': 'Last 12 weeks',
}
