import type { Messages, TranslationOf } from '../translate'

// Muskujt e seancës, karta e rekordit dhe medaljet 3D (V232). Çelësat: 'closing.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'closing.record.title': 'Ndaj rekordin',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'closing.record.title': 'Share the record',
}
