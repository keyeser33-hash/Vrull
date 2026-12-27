import type { Messages, TranslationOf } from '../translate'

// Fibra (V246). Çelësat: 'fibre.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'fibre.label': 'Fibra',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'fibre.label': 'Fibre',
}
