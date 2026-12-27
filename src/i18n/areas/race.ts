import type { Messages, TranslationOf } from '../translate'

// Gara e javës (V238). Çelësat: 'race.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'race.title': 'Gara e javës',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'race.title': 'Race of the week',
}
