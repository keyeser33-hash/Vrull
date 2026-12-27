import { useCallback, useEffect, useRef, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { onAppVisibility } from '@/lib/app-visibility'
import { useKeepAwake } from '@/lib/keep-awake'
import { advance, type ClockPlan, pause, restartOrBack, resume, skip, startClock, type StretchClock } from '@/program/stretch-clock'
import { stretchPulse } from './session-motion'

// Numërimi në gjithë ekranin, i përbashkët për shtrirjen (V191) dhe ngrohjen me hapa (V229): ora (`stretch-clock.ts`),
// ekrani i ndezur, ndalimi kur app-i kalon në sfond, butoni mbrapa dhe butonat. Vizatimin e bën secili.

const TICK_MS = 200

export interface CountdownOptions {
  /** I njëjti objekt sa zgjat numërimi (`useMemo` kur është varg). */
  plan: ClockPlan
  /** Adresa e numërimit është e hapur; false pas butonit mbrapa. */
  open: boolean
  /** Numërimi u mbyll: mbetet lista. */
  onEnd: () => void
  /** Thirret kur mbaron, kur app-i kalon në sfond dhe kur ekrani mbyllet: shtrirja ruan atë që u mbajt. */
  keep?: (clock: StretchClock) => void
}

export function useCountdown({ plan, open, onEnd, keep }: CountdownOptions) {
  const [clock, setClock] = useState(() => startClock(Date.now(), plan))
  const latest = useRef(clock)
  // Numërimi vizatohet para se adresa e tij të hapet; vetëm pas saj një adresë pa të do të thotë "mbrapa".
  const [entered, setEntered] = useState(open)
  if (open && !entered) setEntered(true)

  const set = useCallback(
    (next: StretchClock) => {
      latest.current = next
      setClock(next)
      if (next.done) keep?.(next)
    },
    [keep],
  )

  const running = clock.since !== null
  useKeepAwake(running)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const next = advance(latest.current, plan, Date.now())
      if (next.index !== latest.current.index) void stretchPulse()
      set(next)
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [running, plan, set])

  const hold = useCallback(() => set(pause(latest.current, plan, Date.now())), [plan, set])
  useEffect(
    () =>
      onAppVisibility((visible) => {
        if (visible) return
        hold()
        keep?.(latest.current)
      }),
    [hold, keep],
  )
  // Çdo dalje tjetër nga ekrani (edhe një njoftim që hap një faqe) ruan atë që u mbajt.
  useEffect(() => () => keep?.(pause(latest.current, plan, Date.now())), [plan, keep])

  // Mbrapa: me diçka të mbajtur pyetet, përndryshe mbyllet menjëherë.
  const left = entered && !open
  const asking = left && !clock.done && clock.heldMs > 0
  const leaving = left && !asking
  const end = useRef(onEnd)
  useEffect(() => {
    end.current = onEnd
  })
  useEffect(() => {
    if (asking) hold()
    else if (leaving) end.current()
  }, [asking, leaving, hold])

  return {
    clock,
    running,
    asking,
    hold,
    resume: () => set(resume(latest.current, Date.now())),
    previous: () => set(restartOrBack(latest.current, plan, Date.now())),
    skip: () => set(skip(latest.current, plan, Date.now())),
  }
}

export type Countdown = ReturnType<typeof useCountdown>

/** "Mbrapa", "Ndalo" / "Vazhdo" dhe "Kaloje". */
export function CountdownControls({ countdown, labels }: { countdown: Countdown; labels: Record<'previous' | 'pause' | 'resume' | 'skip', string> }) {
  const { running } = countdown
  return (
    <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-2">
      <Button variant="secondary" ground="page" size="lg" className="px-2 text-xl" onClick={countdown.previous}>
        {labels.previous}
      </Button>
      <Button variant={running ? 'secondary' : 'primary'} ground="page" size="lg" className="px-2" onClick={() => (running ? countdown.hold() : countdown.resume())}>
        <Icon name={running ? 'pauze' : 'luaj'} size={20} />
        {running ? labels.pause : labels.resume}
      </Button>
      <Button variant="secondary" ground="page" size="lg" className="px-2 text-xl" onClick={countdown.skip}>
        {labels.skip}
      </Button>
    </div>
  )
}

export function LeaveSheet({ title, text, stay, leave, onLeave, onStay }: { title: string; text: string; stay: string; leave: string; onLeave: () => void; onStay: () => void }) {
  return (
    <Sheet
      title={title}
      onClose={onStay}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" className="w-full" onClick={onStay}>
            {stay}
          </Button>
          <Button variant="secondary" size="lg" className="w-full" onClick={onLeave}>
            {leave}
          </Button>
        </div>
      }
    >
      <p className="type-body">{text}</p>
    </Sheet>
  )
}
