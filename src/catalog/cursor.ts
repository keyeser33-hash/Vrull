// Faqosja e përditësimeve të Listës me kursor `(list_version, id)` (V134): logjikë e pastër, pa rrjet.

export interface CatalogCursor {
  version: number
  id: string
}

/** Kushti `or(...)` i faqes pas kursorit; ID-ja në thonjëza, që presja ose kllapa të mos e prishin filtrin. */
export const catalogCursorFilter = ({ version, id }: CatalogCursor): string =>
  `list_version.gt.${version},and(list_version.eq.${version},id.gt."${id.replace(/["\\]/g, '\\$&')}")`
