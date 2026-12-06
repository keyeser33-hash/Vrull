import type { Messages, TranslationOf } from '../translate'

// Superset-et dhe qarqet (V110, SPEC §0.3k): emri i grupit dhe vendi te seanca, lista, Programi, editori dhe
// faqja e programit. Çelësat: 'superset.*'.

export const sq = {
  'superset.name.superset': 'Superset {letter}',
  'superset.name.circuit': 'Qark {letter}',
  // "Superset A · 1 nga 2" mbi emrin e ushtrimit te seanca.
  'superset.place': '{name} · {index} nga {size}',
  // Rreshti i qetë te seti: raundi vazhdon pa pushim, ose mbyllet me pushimin e slotit.
  'superset.session.then': 'Pastaj: {exercise}, pa pushim',
  'superset.session.afterRound': 'Pas raundit: pushim {seconds} s',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'superset.name.superset': 'Superset {letter}',
  'superset.name.circuit': 'Circuit {letter}',
  'superset.place': '{name} · {index} of {size}',
  'superset.session.then': 'Next: {exercise}, no rest',
  'superset.session.afterRound': 'After the round: rest {seconds} s',
}
