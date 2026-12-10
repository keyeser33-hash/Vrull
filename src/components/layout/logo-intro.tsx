import { useEffect, useRef, useState } from 'react'
import { MARK_PATH } from '@/components/ui/logo'
import { onAppResume } from '@/lib/app-visibility'
import { localDate } from '@/lib/calendar'
import { safeStorage } from '@/lib/safe-storage'

// Logoja në hapje (V141, vala 2 e animacioneve; intervista P5 dhe P7): në hapjen e parë të ditës shenja e
// Vrullit vizatohet e plotë mbi sfond, si vazhdim i nisjes së Android-it: katrori i prushit, V-ja (360 ms)
// dhe dy vijat e shpejtësisë, deri në 0,6 s; pastaj zbehet 150 ms. Hapjet e tjera të ditës, dhe hapja me
// një stërvitje të nisur (njoftimi i seancës), hyjnë direkt. Me lëvizje të reduktuar nuk luan. Nuk e
// mban prekjen: shtresa është `pointer-events-none` dhe app-i poshtë saj është gati. Deri sa të dihet
// nëse ka stërvitje të nisur (deri në 250 ms) shtresa tregon vetëm katrorin, si nisja e Android-it;
// leximi i vonuar ose i dështuar e heq pa logo, dhe pas 1,2 s shtresa ikën patjetër.

export const INTRO_KEY = 'th:logo-day'

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Vija e fshehur krejt jashtë rrugës, që skaji i rrumbullakët të mos lërë pikë në fillim. */
const HIDDEN = 1.05

/** V-ja dhe dy vijat, secila me vonesën dhe kohën e vet (ms). */
const STROKES = MARK_PATH.split(/(?=M)/).map((d, index) => ({ d, ...[{ delay: 60, duration: 360 }, { delay: 340, duration: 200 }, { delay: 400, duration: 200 }][index] }))

/** Sa pritet leximi i stërvitjes së nisur; më gjatë, logoja nuk luan (në dyshim app-i hyn direkt). */
export const DECIDE_MS = 250
/** Shtresa ikën patjetër pas kësaj kohe, edhe kur WebView-ja e ndal animacionin. */
export const GIVE_UP_MS = 1200

/** A luan logoja tani: dita e parë që hapet app-i, pa lëvizje të reduktuar. */
function due(now: Date): boolean {
  return safeStorage.getItem(INTRO_KEY) !== localDate(now) && !reducedMotion()
}

export function LogoIntro({ now = () => new Date(), sessionOpen }: { now?: () => Date; sessionOpen: () => Promise<boolean> }) {
  const [run, setRun] = useState(() => (due(now()) ? 1 : 0))
  const overlay = useRef<HTMLDivElement>(null)
  const strokes = useRef<(SVGPathElement | null)[]>([])
  const latest = useRef({ now, sessionOpen })
  useEffect(() => {
    latest.current = { now, sessionOpen }
  })

  // Kthimi në app në një ditë të re e luan përsëri.
  useEffect(() => onAppResume(() => setRun((current) => (current === 0 && due(latest.current.now()) ? 1 : current))), [])

  useEffect(() => {
    if (run === 0) return
    let cancelled = false
    safeStorage.setItem(INTRO_KEY, localDate(latest.current.now()))
    const giveUp = window.setTimeout(() => setRun(0), GIVE_UP_MS)
    const play = async () => {
      const late = new Promise<boolean>((resolve) => window.setTimeout(() => resolve(true), DECIDE_MS))
      const open = await Promise.race([latest.current.sessionOpen().catch(() => true), late])
      if (cancelled) return
      const element = overlay.current
      if (open || !element || typeof element.animate !== 'function') {
        setRun(0)
        return
      }
      strokes.current.forEach((path, index) => {
        const { delay, duration } = STROKES[index]
        path?.animate([{ strokeDashoffset: HIDDEN }, { strokeDashoffset: 0 }], { delay, duration, easing: 'ease-out', fill: 'both' })
      })
      const fade = element.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 600, duration: 150, easing: 'ease-out', fill: 'forwards' })
      fade.onfinish = () => setRun(0)
      fade.oncancel = () => setRun(0)
    }
    void play()
    return () => {
      cancelled = true
      window.clearTimeout(giveUp)
    }
  }, [run])

  if (run === 0) return null
  return (
    <div ref={overlay} data-logo-intro aria-hidden className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-background">
      <svg viewBox="0 0 64 64" width={96} height={96}>
        <rect width="64" height="64" rx="14" className="fill-ember" />
        {STROKES.map((stroke, index) => (
          <path
            key={stroke.d}
            ref={(path) => {
              strokes.current[index] = path
            }}
            d={stroke.d}
            pathLength={1}
            strokeDasharray={`1 ${HIDDEN}`}
            strokeDashoffset={HIDDEN}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-on-ember"
          />
        ))}
      </svg>
    </div>
  )
}
