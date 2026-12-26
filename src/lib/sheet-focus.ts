// Kthimi i fokusit pas mbylljes së një flete (V225c).

export interface Opener {
  element: HTMLElement | null
  /** Kur hapja erdhi nga një fletë tjetër që po mbyllet: vendi nga u hap ajo. */
  before: Opener | null
}

const openers = new WeakMap<Element, Opener>()
const NOT_TEXT = ['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'image', 'color']

export function openerOf(): Opener {
  const element = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  const sheet = element?.closest('[role="dialog"]')
  return { element, before: sheet ? (openers.get(sheet) ?? null) : null }
}

export const rememberOpener = (sheet: Element, opener: Opener) => void openers.set(sheet, opener)

/** Një fushë teksti nuk merr fokus vetë: në telefon do të hapte tastierën. */
const opensKeyboard = (element: HTMLElement) =>
  element.isContentEditable || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement || (element instanceof HTMLInputElement && !NOT_TEXT.includes(element.type))

/** Vetëm kur fokusi ka mbetur pa vend (ose te fleta që mbyllet) dhe elementi është ende te faqja, pa e lëvizur atë. */
export function focusOpener(sheet: Element, opener: Opener) {
  const active = document.activeElement
  if (active && active !== document.body && active.isConnected && !sheet.contains(active)) return
  let at: Opener | null = opener
  while (at && !at.element?.isConnected) at = at.before
  if (at?.element && !opensKeyboard(at.element)) at.element.focus({ preventScroll: true })
}
