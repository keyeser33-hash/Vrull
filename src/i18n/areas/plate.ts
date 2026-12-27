import type { Messages, TranslationOf } from '../translate'

// Pjata e vaktit, kopjimi i një dite, plani sipas ditës së javës (V237). Çelësat: 'plate.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'plate.title': 'Pjata',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'plate.title': 'The plate',
}
