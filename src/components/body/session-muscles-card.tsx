import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { facingAt, litKeys, type MuscleStep, STEP_MS } from '@/body/session-muscles'
import type { Tone } from '@/body/model-math'
import { BodyFigure } from '@/components/body/body-figure'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { sessionMuscleSteps } from '@/data/closing'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { webglAvailable } from '@/lib/webgl'

// Muskujt e seancës te mbyllja (V232a): trupi i ndez grupet një nga një sipas radhës që u punuan,
// kthehet kur muskujt janë mbrapa dhe mbetet me të gjithë të ndezur. Një herë për hapje; prekja hap
// Trupin. Trupi montohet pas vizatimit të parë, që mbyllja të mos presë three.js.

const BodyModel = lazy(() => import('@/components/body/body-model'))

const LIT: Tone = { token: '--ember', alpha: 1, glow: 0.7 }
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function SessionMusclesCard({ sessionId }: { sessionId: string }) {
  const steps = useLocalQuery(() => sessionMuscleSteps(store, sessionId), [sessionId])
  return steps?.length ? <Muscles steps={steps} /> : null
}

function Muscles({ steps }: { steps: MuscleStep[] }) {
  const { t } = useI18n()
  const [webgl] = useState(webglAvailable)
  // Modeli që nuk niset (pa kontekst, body.glb) bie te figura 2D, si pa WebGL.
  const [failed, setFailed] = useState(false)
  const three = webgl && !failed
  const [mounted, setMounted] = useState(false)
  const [loaded, setReady] = useState(false)
  const ready = loaded || !three
  const [lit, setLit] = useState(() => (reducedMotion() ? steps.length : 0))
  // Ndezja nis kur karta duket (në ditë rekordi ajo rri poshtë palosjes).
  const section = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (seen || !section.current) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold: 0.6 })
    observer.observe(section.current)
    return () => observer.disconnect()
  }, [seen])
  const names = steps.map((step) => muscleName(t, step.id)).join(' · ')

  useEffect(() => {
    let timer = 0
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setMounted(true), 0)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!ready || !seen || lit >= steps.length) return
    const timer = window.setTimeout(() => setLit((value) => value + 1), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [ready, seen, lit, steps.length])

  const paint = useCallback((key: string) => (litKeys(steps, lit).has(key) ? LIT : null), [steps, lit])
  const onReady = useCallback(() => setReady(true), [])
  const onError = useCallback(() => setFailed(true), [])

  return (
    <section ref={section} aria-labelledby="session-muscles" data-lit={lit} className={cn(surfaceClass, 'relative flex flex-col gap-1 overflow-hidden rounded-xl p-3.5')}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="session-muscles" className="type-title">
          {t('closing.muscles.title')}
        </h2>
        <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
      </div>
      <p className="type-caption text-muted-foreground">{names}</p>
      <div className="pointer-events-none h-[280px]">
        {!mounted ? null : three ? (
          <Suspense fallback={null}>
            <BodyModel className="h-full" paint={paint} onPick={() => undefined} back={facingAt(steps, lit)} onReady={onReady} onError={onError} label={t('closing.muscles.spoken', { names })} />
          </Suspense>
        ) : (
          <BodyFigure primary={[]} scale={1.7} className="h-full justify-center" paint={(keys) => (keys.some((key) => litKeys(steps, lit).has(key)) ? 'fill-ember' : null)} />
        )}
      </div>
      <Link to="/progresi/trupi" aria-label={t('closing.muscles.open', { names })} className="absolute inset-0 rounded-xl outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground" />
    </section>
  )
}
