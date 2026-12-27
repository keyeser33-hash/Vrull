import type { Messages, TranslationOf } from '../translate'

// Gara e javës (V238). Çelësat: 'race.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'race.title': 'Gara e javës · {unit}',
  'race.goal': 'Fundi i korsisë: {target} {unit}.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'race.title': 'Race of the week · {unit}',
  'race.goal': 'End of the lane: {target} {unit}.',
}
