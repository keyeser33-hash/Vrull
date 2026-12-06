import type { Messages, TranslationOf } from '../translate'

// Ndërrimi i ushtrimit te seanca (V111, SPEC §0.3k): "Vetëm sot" ose "Për gjithë fazën", me alternativat për
// të njëjtin muskul. Çelësat: 'swap.*'.

export const sq = {
  'swap.today': 'Vetëm sot',
  'swap.block': 'Për gjithë fazën',
  'swap.scope': 'Sa vlen ndërrimi',
  'swap.todayText': 'Zëvendëson {exercise} vetëm në këtë seancë. Programi nuk ndryshon.',
  'swap.alternatives': 'Alternativa për të njëjtin muskul',
  'swap.loading': 'Po ngarkohen alternativat',
  'swap.revert': 'Kthe ushtrimin e programit: {exercise}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'swap.today': 'Just today',
  'swap.block': 'For the whole phase',
  'swap.scope': 'How long the change lasts',
  'swap.todayText': 'Replaces {exercise} in this session only. The programme stays the same.',
  'swap.alternatives': 'Alternatives for the same muscle',
  'swap.loading': 'Loading alternatives',
  'swap.revert': 'Back to the programme exercise: {exercise}',
}
