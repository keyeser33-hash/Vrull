import type { Messages, TranslationOf } from '../translate'

// Yndyra me shirit dhe krahasimi me xhiron e kaluar (V239). Çelësat: 'tape.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'tape.title': 'Yndyra me shirit',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'tape.title': 'Body fat by tape',
}
