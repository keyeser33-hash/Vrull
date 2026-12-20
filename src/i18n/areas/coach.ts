import type { Messages, TranslationOf } from '../translate'

// Shënimi i trajnerit pas mbylljes (Vala 14, V158), nga rregullat e programit. Çelësat: 'coach.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'coach.title': 'Shënimi i trajnerit',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'coach.title': 'Coach note',
}
