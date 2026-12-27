import type { Messages, TranslationOf } from '../translate'

// Pauza e programit (V233). Çelësat: 'pause.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'pause.title': 'Pauzë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'pause.title': 'Pause',
}
