import type { Messages, TranslationOf } from '../translate'

// Muskujt e seancës, karta e rekordit dhe medaljet 3D (V232). Çelësat: 'closing.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'closing.muscles.title': 'Muskujt e seancës',
  'closing.muscles.spoken': 'Trupi me muskujt që punuan: {names}',
  'closing.muscles.open': 'Muskujt e seancës: {names}. Hap Trupin',
  'closing.record.title': 'Ndaj rekordin',
  'closing.record.size': 'Karta · 1080 × 1350',
  'closing.record.oneRm': '1RM e vlerësuar',
  'closing.record.set': 'Seti',
  'closing.record.gain': '+{gain} mbi rekordin e mëparshëm',
  'closing.record.preview': 'Parapamja e kartës: {text}',
  'closing.record.showName': 'Shfaq emrin tim',
  'closing.record.privacy': 'Karta ka vetëm këtë rekord dhe muskujt e ushtrimit, pa peshën e trupit dhe pa ushqimin.',
  'closing.record.none': 'Ky ushtrim s\'ka ende rekord për kartë.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'closing.muscles.title': 'Muscles of this session',
  'closing.muscles.spoken': 'The body with the muscles you worked: {names}',
  'closing.muscles.open': 'Muscles of this session: {names}. Open Body',
  'closing.record.title': 'Share the record',
  'closing.record.size': 'Card · 1080 × 1350',
  'closing.record.oneRm': 'Estimated 1RM',
  'closing.record.set': 'Set',
  'closing.record.gain': '+{gain} over your previous record',
  'closing.record.preview': 'Card preview: {text}',
  'closing.record.showName': 'Show my name',
  'closing.record.privacy': 'The card holds only this record and the muscles of the exercise, not your body weight or food.',
  'closing.record.none': 'This exercise has no record to share yet.',
}
