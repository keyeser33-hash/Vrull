import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { GATE_LIMIT_MS } from './page-gate'

// Vendi i çdo faqeje të kornizës (V225d): "mbrapa" kthen te rreshti i prekur. Shfletuesi e rikthen vendin kur
// ekrani i ri është ende bosh ose ekrani i vjetër është ende aty, ndaj e merr përsipër korniza. Një faqe e re
// nis nga kreu; një fletë (vetëm ?parametrat) nuk e lëviz faqen. Seanca, jashtë kornizës, ka rregullat e veta.

/** Sa pritet që faqja pa portë të bëhet mjaft e lartë. */
export const RESTORE_LIMIT_MS = 1000

/** `location.key` → vendi i fundit; jeton përtej kornizës, që edhe kthimi nga seanca ta gjejë. */
const positions = new Map<string, number>()
/** Faqja që tregon korniza; `null` kur korniza s'është në ekran. */
let shown: string | null = null

/** Njeriu që prek ose rrëshqet vetë e ndal rikthimin. */
const OWN_MOVES = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const

export function usePageScroll() {
  const { key, pathname } = useLocation()
  const kind = useNavigationType()
  useLayoutEffect(() => () => void (shown = null), [])
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual'
    const changed = shown !== pathname
    shown = pathname
    const target = changed && kind === 'POP' ? positions.get(key) : undefined
    let pending = false
    let stop = () => {}
    if (changed && kind !== 'REPLACE') window.scrollTo(0, 0)
    if (target) {
      pending = true
      stop = restore(target, () => void (pending = false))
    } else positions.set(key, window.scrollY)
    // Sa pritet rikthimi, faqja e shkurtër nuk e mbishkruan vendin e ruajtur.
    const save = () => void (pending || positions.set(key, window.scrollY))
    window.addEventListener('scroll', save, { passive: true })
    return () => {
      window.removeEventListener('scroll', save)
      stop()
    }
    // Vetëm një hyrje e re e historisë: `pathname` dhe `kind` ndryshojnë bashkë me `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

/** Lëviz te `target` sapo porta e faqes (`PageGate`) është mbushur dhe dokumenti e nxë; pas kufirit, sa mundet. */
function restore(target: number, done: () => void): () => void {
  const start = performance.now()
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    OWN_MOVES.forEach((type) => window.removeEventListener(type, stop, true))
    done()
  }
  const attempt = () => {
    const waiting = document.querySelector('[data-gate-waiting]') !== null
    const late = performance.now() - start >= RESTORE_LIMIT_MS + (waiting ? GATE_LIMIT_MS : 0)
    if (late || (!waiting && document.documentElement.scrollHeight - window.innerHeight >= target)) {
      stop()
      window.scrollTo(0, target)
    } else frame = requestAnimationFrame(attempt)
  }
  OWN_MOVES.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: true }))
  attempt()
  return stop
}
