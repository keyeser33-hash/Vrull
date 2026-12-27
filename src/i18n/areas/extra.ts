import type { Messages, TranslationOf } from '../translate'

// Shto te stërvitja e sotme dhe "Bëje sot këtë" (V241, V242). Çelësat: 'extra.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'extra.addExercise': 'Shto ushtrim',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'extra.addExercise': 'Add exercise',
}
