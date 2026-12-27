import type { Messages, TranslationOf } from '../translate'

// Fibra (V246). Çelësat: 'fibre.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'fibre.day': 'Fibra: {grams}',
  'fibre.dayNone': 'Fibra: pa vlerë',
  'fibre.missing': { one: '{count} shënim pa vlerë fibre: {names}', other: '{count} shënime pa vlerë fibre: {names}' },
  'fibre.more': '{names} e të tjera',
  'fibre.amount': 'Fibra: {grams}',
  'fibre.field': 'Fibra, g (me dëshirë)',
  'fibre.fieldEmpty': 'Pa vlerë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'fibre.day': 'Fibre: {grams}',
  'fibre.dayNone': 'Fibre: no value',
  'fibre.missing': { one: '{count} entry without a fibre value: {names}', other: '{count} entries without a fibre value: {names}' },
  'fibre.more': '{names} and others',
  'fibre.amount': 'Fibre: {grams}',
  'fibre.field': 'Fibre, g (optional)',
  'fibre.fieldEmpty': 'No value',
}
