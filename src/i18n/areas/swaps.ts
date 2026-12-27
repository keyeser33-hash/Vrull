import type { Messages, TranslationOf } from '../translate'

// Ndërrimi që mbahet mend dhe "Mos e propozo" (V243). Çelësat: 'swaps.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'swaps.hide': 'Mos e propozo',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'swaps.hide': "Don't suggest",
}
