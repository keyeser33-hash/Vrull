import type { Messages, TranslationOf } from '../translate'

// Ndërrimi i ushtrimit te seanca (V111, SPEC §0.3k): "Vetëm sot" ose "Për gjithë fazën", me alternativat për
// të njëjtin muskul. Çelësat: 'swap.*'.

export const sq = {
  'swap.today': 'Vetëm sot',
  'swap.block': 'Për gjithë fazën',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'swap.today': 'Just today',
  'swap.block': 'For the whole phase',
}
