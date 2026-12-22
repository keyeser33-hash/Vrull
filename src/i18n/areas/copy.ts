import type { Messages, TranslationOf } from '../translate'

// Kopja automatike dhe rikthimi nga hyrja (Vala 15, V165, V166). Çelësat: 'copy.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'copy.auto': 'Kopja automatike',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'copy.auto': 'Automatic copy',
}
