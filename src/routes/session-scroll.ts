import { useLayoutEffect } from 'react'

/**
 * Çdo pamje e re e seancës (set, pushim, segment, ushtrim tjetër, "Kontrollo setet") hapet nga kreu, me kohën
 * në ekran (V217). `view` ndryshon vetëm me pamjen: një vlerë ose një fletë nuk e lëviz faqen.
 */
export function useScrollTop(view: string) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [view])
}
