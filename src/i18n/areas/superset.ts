import type { Messages, TranslationOf } from '../translate'

// Superset-et dhe qarqet (V110, SPEC §0.3k): emri i grupit dhe vendi te seanca, lista, Programi, editori dhe
// faqja e programit. Çelësat: 'superset.*'.

export const sq = {
  'superset.name.superset': 'Superset {letter}',
  'superset.name.circuit': 'Qark {letter}',
  // "Superset A · 1 nga 2" mbi emrin e ushtrimit te seanca.
  'superset.place': '{name} · {index} nga {size}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'superset.name.superset': 'Superset {letter}',
  'superset.name.circuit': 'Circuit {letter}',
  'superset.place': '{name} · {index} of {size}',
}
