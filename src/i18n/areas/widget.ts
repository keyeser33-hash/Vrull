import type { Messages, TranslationOf } from '../translate'

// Widget-i në ekranin kryesor të Android-it (Vala 14, V155). Çelësat: 'widget.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'widget.title': 'Vrull sot',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'widget.title': 'Vrull today',
}
