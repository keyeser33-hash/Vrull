import type { Messages, TranslationOf } from '../translate'

// Health Connect (V125, V126, SPEC §0.3n): Cilësimet › Health Connect, hapat te Sot dhe Progresi, gjumi te check-in-i, zemra te gatishmëria. Çelësat: 'health.*'.

export const sq = {
  'health.title': 'Health Connect',
  'health.group': 'Lidhjet',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'health.title': 'Health Connect',
  'health.group': 'Connections',
}
