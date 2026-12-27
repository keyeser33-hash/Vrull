import type { Messages, TranslationOf } from '../translate'

// Pajisjet e palestrës dhe disqet mbi shufër (V227). Çelësat: 'gym.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'gym.title': 'Pajisjet e palestrës',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'gym.title': 'Gym equipment',
}
