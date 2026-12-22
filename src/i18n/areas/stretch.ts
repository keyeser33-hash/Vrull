import type { Messages, TranslationOf } from '../translate'

// Shtrirja pas stërvitjes (V191). Çelësat: 'stretch.*'.

export const sq = {
  'stretch.title': 'Shtrirje',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'stretch.title': 'Stretching',
}
