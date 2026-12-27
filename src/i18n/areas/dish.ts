import type { Messages, TranslationOf } from '../translate'

// Gatimi: faqja, porcionet e mbetura, kërkimi (V240). Çelësat: 'dish.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'dish.title': 'Gatimi',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'dish.title': 'Cooked dish',
}
