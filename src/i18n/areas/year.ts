import type { Messages, TranslationOf } from '../translate'

// Viti yt në Vrull (Vala 14, V157): story-ja e vitit dhe karta për ndarje. Çelësat: 'year.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'year.title': 'Viti yt në Vrull',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'year.title': 'Your year in Vrull',
}
