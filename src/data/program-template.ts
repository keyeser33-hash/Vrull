import type { LocalRow } from './tables'

/**
 * `programs.template` i rreshtit: emrat e një programi përkthehen vetëm kur vjen nga një shabllon (V224f,
 * `@/i18n/domain`). Programi i parë Shortcut to Size s'ka `template`, por ka `source`. Null për programet
 * e ndërtuara vetë ose nga PDF-ja, dhe kur programi mungon.
 */
export const templateOf = (row: LocalRow | null | undefined): string | null => {
  if (typeof row?.template === 'string') return row.template
  return row?.source === 'shortcut_to_size' ? 'shortcut_to_size' : null
}
