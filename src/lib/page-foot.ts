// Rripi i ngjitur poshtë një faqeje (butoni i saj): lartësia e tij shkruhet te `--page-foot`, që njoftimi me "Zhbëj"
// (`UndoNotice`) të dalë mbi të e jo mbi butonin (V222d). Përdoret si `ref={pageFoot}`.

const heights = new Map<HTMLElement, number>()

function write() {
  const style = document.documentElement.style
  if (heights.size === 0) style.removeProperty('--page-foot')
  else style.setProperty('--page-foot', `${Math.max(...heights.values())}px`)
}

export function pageFoot(element: HTMLElement | null) {
  if (!element) return
  const measure = () => {
    heights.set(element, element.offsetHeight)
    write()
  }
  measure()
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
  observer?.observe(element)
  return () => {
    observer?.disconnect()
    heights.delete(element)
    write()
  }
}
