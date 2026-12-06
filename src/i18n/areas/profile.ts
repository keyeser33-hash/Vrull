import type { Messages, TranslationOf } from '../translate'

// Profili, ndihma dhe privatësia (V116–V118, SPEC §0.3l): fotoja dhe emri, "Ndihmë dhe sugjerime", "Privatësia"
// dhe sugjerimet te Admini. Çelësat: 'profile.*', 'help.*', 'privacy.*'.

export const sq = {
  'profile.title': 'Profili',
  'help.title': 'Ndihmë dhe sugjerime',
  'privacy.title': 'Privatësia',
  'help.admin.title': 'Sugjerimet',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'profile.title': 'Profile',
  'help.title': 'Help and feedback',
  'privacy.title': 'Privacy',
  'help.admin.title': 'Feedback',
}
