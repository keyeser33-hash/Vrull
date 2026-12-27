import type { Messages, TranslationOf } from '../translate'

// Java e lehtë (V234). Çelësat: 'lightweek.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'lightweek.title': 'Java e lehtë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'lightweek.title': 'Light week',
}
