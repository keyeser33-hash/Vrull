import type { createBrowserRouter, NavigationType, RouterState, To } from 'react-router'
import { activeTab, NAV_PLACES, type TabId } from '@/components/layout/nav-places'
import { acceptTap } from '@/lib/double-tap'

// Kalimet mes faqeve (vala 1 e animacioneve, 10.12.2026; DESIGN.md › Lëvizja). React Router i nis me
// View Transitions (`viewTransition` te çdo navigim që ndryshon faqen); drejtimi vendoset te <html>
// (`data-nav`) para se shfletuesi të fotografojë faqen e vjetër, dhe CSS-i te `globals.css` zgjedh
// lëvizjen: tab-et zbehen 150 ms, detaji hyn nga e djathta dhe kthehet nga e majta 250 ms, rreshti i
// prekur rritet në faqen e vet. Asnjë prekje nuk pret: veprimi ndodh menjëherë, lëvizja vjen pas.
// WebView pa View Transitions (para Chrome 111) e ndërron faqen menjëherë, si më parë.

type Router = ReturnType<typeof createBrowserRouter>

export type PageMotion = 'tab' | 'forward' | 'back' | 'none' | 'morph'

/** Një faqe: adresa dhe tab-i i saj (`null` pa tab-bar, edhe seanca jashtë kornizës). */
export interface Place {
  pathname: string
  tab: TabId | null
}

const TAB_ROOTS = new Map(NAV_PLACES.map((place) => [place.to, place.id]))

/**
 * Lëvizja nga një faqe te tjetra. Drejtimi vjen nga historia (PUSH përpara, POP mbrapa), jo nga
 * thellësia e adresës: `/ushtrimi/x` hapet më thellë se `/programi/a/1/d` edhe pse ka më pak pjesë.
 */
export function pageMotion(from: Place, to: Place, action: NavigationType): Exclude<PageMotion, 'morph'> {
  if (from.pathname === to.pathname) return 'none'
  if (action === 'REPLACE') return 'tab'
  const root = TAB_ROOTS.get(to.pathname)
  if (root) {
    if (root === from.tab) return 'back'
    // Mbrapa nga një detaj (cilësimet, seanca, ushtrimi) te rrënja nga u hap: rrëshqet mbrapa.
    // Mes dy rrënjëve (tab-et, edhe me butonin mbrapa) zbehet.
    if (action === 'POP' && !TAB_ROOTS.has(from.pathname)) return 'back'
    return 'tab'
  }
  return action === 'POP' ? 'back' : 'forward'
}

const MORPH = 'vrull-morph'
let morphed: HTMLElement | null = null
/** Rreshti u prek dhe navigimi i radhës ende nuk ka ndodhur. */
let morphPending = false
let morphTimer: number | undefined

const supported = () => typeof document !== 'undefined' && typeof document.startViewTransition === 'function'

/**
 * Rreshti ose karta që sapo u prek rritet në faqen që hap (`onClick` te lidhja). Emri i kalimit rri
 * vetëm te një element njëherësh: dy emra të njëjtë do ta prishnin kalimin.
 */
export function morphFrom(element: Element | null) {
  if (!supported() || !(element instanceof HTMLElement)) return
  clearMorph()
  element.style.viewTransitionName = MORPH
  morphed = element
  morphPending = true
  // Kur navigimi nuk ndodh (prekja u anulua), emri hiqet vetë.
  morphTimer = window.setTimeout(clearMorph, 1000)
}

function clearMorph() {
  window.clearTimeout(morphTimer)
  if (morphed) morphed.style.viewTransitionName = ''
  morphed = null
  morphPending = false
}

const placeOf = (state: RouterState): Place => ({
  pathname: state.location.pathname,
  tab: activeTab(state.matches.map((match) => match.route)),
})

/** Kalimi që po luan; `document.activeViewTransition` mungon në WebView para Chrome 133. */
let running: ViewTransition | null = null

/**
 * Kalimi që ndalet nuk është gabim. Chromium e refuzon `ready` me AbortError kur kalimi kapërcehet
 * (prekja) dhe me InvalidStateError kur ndryshon madhësia e ekranit para se kalimi të nisë (tastiera,
 * kyçja e ekranit, dialogu i sistemit), me faqen ende `visible`. React Router-i e lë vetëm AbortError-in
 * ose refuzimin me faqen të fshehur, dhe InvalidStateError-in e hedh sërish si gabim pa trajtuar (prova
 * e Android-it e 0.46.0 dhe 0.48.0). Këtu ndërprerja bëhet AbortError për këdo që e lexon `ready`;
 * çdo gabim tjetër mbetet ashtu siç është.
 */
function quietAborts(transition: ViewTransition) {
  const ready = transition.ready.catch((reason: unknown) => {
    throw reason instanceof DOMException && reason.name === 'InvalidStateError' ? new DOMException(reason.message, 'AbortError') : reason
  })
  ready.catch(() => {})
  Object.defineProperty(transition, 'ready', { value: ready, configurable: true })
}

function trackTransitions() {
  const start = document.startViewTransition.bind(document)
  document.startViewTransition = ((...args: Parameters<typeof start>) => {
    const transition = start(...args)
    quietAborts(transition)
    running = transition
    const done = () => {
      if (running === transition) running = null
    }
    transition.finished.then(done, done)
    return transition
  }) as typeof document.startViewTransition
}

const FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

/**
 * Asnjë prekje nuk pret: gjatë kalimit shfletuesi nuk e jep prekjen te faqja (çdo goditje bie te <html>),
 * ndaj prekja e ndal kalimin dhe, kur gishti ngrihet në të njëjtin vend, klikon elementin poshtë tij.
 */
let tapsKept = false

function keepTaps() {
  if (tapsKept) return
  tapsKept = true
  document.addEventListener(
    'pointerdown',
    (down) => {
      const transition = running ?? document.activeViewTransition ?? null
      if (!transition) return
      transition.skipTransition()
      const replay = (up: PointerEvent) => {
        if (up.pointerId !== down.pointerId) return
        window.removeEventListener('pointerup', replay, true)
        // Lëvizja e gishtit është rrëshqitje, jo prekje.
        if (Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY) > 10) return
        const click = () =>
          requestAnimationFrame(() => {
            // Klikimi te vetë elementi, si prekja e vërtetë: ngjitet te lidhja, butoni ose karta që e mban.
            // Ikonat (SVG) nuk kanë `click()`: elementi HTML më i afërt që i mban.
            let target = document.elementFromPoint(up.clientX, up.clientY)
            while (target && !(target instanceof HTMLElement)) target = target.parentElement
            // E dyta e një prekjeje të dyfishtë s'kalon as nga kjo rrugë (klikimi me kod s'e sheh roja).
            if (!target || !acceptTap(target, up.clientX, up.clientY, up.timeStamp)) return
            const field = target.closest(FIELD)
            if (field instanceof HTMLElement) field.focus()
            target.click()
          })
        transition.finished.then(click, click)
      }
      window.addEventListener('pointerup', replay, true)
    },
    true,
  )
}

/** Adresa ku çon navigimi; `undefined` kur mbetet te kjo faqe (vetëm kërkimi ose hash-i). */
function targetPath(to: To): string | undefined {
  if (typeof to !== 'string') return to.pathname
  if (to === '' || to.startsWith('?') || to.startsWith('#')) return undefined
  return to.split(/[?#]/, 1)[0]
}

/** Lidh kalimet me router-in e app-it, një herë, para `RouterProvider` (dëgjuesi ynë thirret i pari). */
export function installPageMotion(router: Router) {
  if (!supported()) return
  trackTransitions()
  keepTaps()
  const navigate = router.navigate.bind(router)
  router.navigate = ((to, options) => {
    if (typeof to === 'number') return navigate(to)
    if (to === null) return navigate(null, options)
    // E njëjta faqe me kërkim ose hash tjetër (fletët `?ndrysho=`, filtrat, `replace` te Ushqimi): pa kalim.
    const path = targetPath(to)
    const samePage = path === undefined || path === router.state.location.pathname
    // Faqja e fshehur (ekrani i fikur, njoftimi, leja e sistemit) nuk ka çfarë të tregojë: pa kalim.
    if (samePage || options?.viewTransition !== undefined || document.visibilityState !== 'visible') return navigate(to, options)
    return navigate(to, { ...options, viewTransition: true })
  }) as Router['navigate']

  const html = document.documentElement
  let previous = router.state
  router.subscribe((state) => {
    if (state.location === previous.location) return
    const from = placeOf(previous)
    const to = placeOf(state)
    const motion = pageMotion(from, to, state.historyAction)
    html.dataset.nav = motion === 'forward' && morphPending ? 'morph' : motion
    // Tab-bar-i rri në vend kur e kanë të dyja faqet; përndryshe lëviz me faqen.
    html.toggleAttribute('data-nav-bar', (from.tab === null) !== (to.tab === null))
    // Emri mbetet te rreshti deri sa shfletuesi ta fotografojë (kuadri i radhës); pastaj e heq kohëmatësi.
    if (motion === 'forward') morphPending = false
    else clearMorph()
    previous = state
  })
}
