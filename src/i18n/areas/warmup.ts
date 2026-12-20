import type { Messages, TranslationOf } from '../translate'

// Ngrohja para setit të parë të rëndë (Vala 14, V156). Çelësat: 'warmup.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'warmup.title': 'Ngrohja',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'warmup.title': 'Warm-up',
}
