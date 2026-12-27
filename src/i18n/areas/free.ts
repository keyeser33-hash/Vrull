import type { Messages, TranslationOf } from '../translate'

// Stërvitja e lirë (V231). Çelësat: 'free.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'free.title': 'Stërvitje e lirë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'free.title': 'Free workout',
}
