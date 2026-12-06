import type { Messages, TranslationOf } from '../translate'

// Raporti mujor (V120, SPEC §0.3m): Progresi › Muaji, faqet e PDF-së dhe njoftimi i datës 1. Çelësat: 'report.*'.

export const sq = {
  'report.title': 'Muaji',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'report.title': 'Month',
}
