import type { LocalRow } from './tables'

/**
 * `programs.template` i rreshtit: emrat e një programi përkthehen vetëm kur vjen nga një shabllon (V224f,
 * `@/i18n/domain`). Null për programet e ndërtuara vetë ose nga PDF-ja, dhe kur programi mungon.
 */
export const templateOf = (row: LocalRow | null | undefined): string | null => (typeof row?.template === 'string' ? row.template : null)
