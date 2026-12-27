import type { Messages, TranslationOf } from '../translate'

// CSV, importi nga Hevy dhe Strong, programi si skedar (V236). Çelësat: 'files.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'files.import.title': 'Importo stërvitjet',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'files.import.title': 'Import workouts',
}
