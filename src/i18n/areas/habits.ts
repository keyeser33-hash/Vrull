import type { Messages, TranslationOf } from '../translate'

// Zakonet (V122, SPEC §0.3m): Progresi › Zakonet, rreshti te Sot dhe fleta. Çelësat: 'habits.*'.

export const sq = {
  'habits.title': 'Zakonet',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'habits.title': 'Habits',
}
