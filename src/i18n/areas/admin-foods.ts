import type { Messages, TranslationOf } from '../translate'

// Cilësimet › Admini › Lista e ushqimeve (V135, V136, SPEC §0.3p): lista e drafteve, redaktori, pjata, USDA,
// fotografimi i pjatës dhe publikimi; edhe fotoja te sasia dhe kërkimi (8a-1). Çelësat: 'adminFoods.*'.

export const sq = {
  'adminFoods.title': 'Lista e ushqimeve',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'adminFoods.title': 'Food list',
}
