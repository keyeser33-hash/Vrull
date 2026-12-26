// Fokusi brenda një dialogu (V225c): fleta dhe shikuesi i story-ve ndajnë të njëjtin cikël të Tab-it.

const FOCUSABLE = 'button:not([disabled]), a[href], video[controls], audio[controls], iframe, summary, input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Ndalesat e Tab-it sipas radhës: një grup radiosh është një ndalesë (e zgjedhura; pa zgjedhje, sipas drejtimit). */
function tabStops(root: HTMLElement, backwards: boolean): HTMLElement[] {
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => !item.closest('[hidden], .hidden'))
  const radio = (item: HTMLElement) => (item instanceof HTMLInputElement && item.type === 'radio' && item.name ? item.name : null)
  return items.filter((item) => {
    const name = radio(item)
    if (!name) return true
    const group = items.filter((other) => radio(other) === name)
    const chosen = group.find((other) => (other as HTMLInputElement).checked)
    return item === (chosen ?? group[backwards ? group.length - 1 : 0])
  })
}

/** Për `keydown`: nga skaji (ose nga jashtë `root`) Tab-i kalon te skaji tjetër; brenda e bën shfletuesi vetë. */
export function keepTabInside(event: { key: string; shiftKey: boolean; preventDefault(): void }, root: HTMLElement) {
  if (event.key !== 'Tab') return
  const items = tabStops(root, event.shiftKey)
  if (items.length === 0) return event.preventDefault()
  const active = document.activeElement
  const edge = event.shiftKey ? items[0] : items[items.length - 1]
  if (active !== edge && active !== root && root.contains(active)) return
  // Nga vetë dialogu përpara, shfletuesi shkon te ndalesa e parë.
  if (active === root && !event.shiftKey) return
  event.preventDefault()
  ;(event.shiftKey ? items[items.length - 1] : items[0]).focus()
}
