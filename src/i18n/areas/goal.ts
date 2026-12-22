import type { Messages, TranslationOf } from '../translate'

// Synimi për një ushtrim (V186), data nga ritmi (V187) dhe ngecja (V188). Çelësat: 'goal.*'.

export const sq = {
  'goal.title': 'Synimi',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'goal.title': 'Target',
}
