import type { Messages, TranslationOf } from '../translate'

// Llogaria (V113, V114, SPEC §0.3l): faqja Cilësimet › Llogaria, fshirja e llogarisë dhe rikthimi nga eksporti.
// Çelësat: 'account.*'.

export const sq = {
  'account.title': 'Llogaria',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'account.title': 'Account',
}
