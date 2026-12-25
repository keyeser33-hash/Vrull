import type { I18n } from '@/i18n'

/** Mililitrat si litra me 1–2 shifra: "3,25" (pa njësinë). */
export const litres = (fmt: I18n['fmt'], ml: number) => fmt.number(ml / 1000, { minDigits: 1, maxDigits: 2 })
