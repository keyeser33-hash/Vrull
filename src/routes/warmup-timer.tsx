import { useEffect, useId, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { Ring } from '@/components/ui/ring'
import { useI18n } from '@/i18n/use-i18n'
import { secondsLeft, type StretchClock } from '@/program/stretch-clock'
import { warmupHolds, type WarmupStep } from '@/program/warmup-moves'
import { CountdownControls, LeaveSheet, useCountdown } from './countdown'
import { AlternatingPhoto } from './warmup-photo'

// Numërimi i ngrohjes (V229), i njëjtë si i shtrirjes (V191): 5 sekonda për t'u vendosur, "Kaloje" dhe ndalim. Nuk ruan asgjë.

export interface WarmupTimerProps {
  steps: WarmupStep[]
  /** Plani është i seancës së hapur: vetëm atëherë ka sete që presin. */
  session: boolean
  open: boolean
  onReopen: () => void
  onClose: () => void
  onEnd: () => void
  onDone: () => void
}

export function WarmupTimer({ steps, session, open, onReopen, onClose, onEnd, onDone }: WarmupTimerProps) {
  const { t } = useI18n()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const holds = useMemo(() => warmupHolds(steps), [steps])
  const countdown = useCountdown({ plan: holds, open, onEnd })
  const { clock, asking } = countdown

  useEffect(() => {
    panel.current?.focus()
  }, [])

  const step = clock.index < steps.length ? steps[clock.index] : undefined
  const name = (item: WarmupStep) => (item ? item.name : t('warmflow.easy.name'))
  const phase = (value: StretchClock) => (secondsLeft(value).phase === 'settle' ? t('warmflow.settle') : t('warmflow.move'))
  // Një tekst për hap dhe për pjesën e tij: lexuesi i ekranit e thotë ndërrimin një herë, jo çdo sekondë.
  const spoken = step === undefined ? t('warmflow.done.title') : `${name(step)}, ${phase(clock)}`

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground outline-none"
    >
      <p role="status" className="sr-only">
        {spoken}
      </p>
      <div className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col">
        {step !== undefined ? (
          <Counting clock={clock} steps={steps} step={step} titleId={titleId} name={name} phase={phase(clock)} holdMs={holds[clock.index]} onClose={onClose} />
        ) : (
          <main className="flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto px-4">
            <h1 id={titleId} className="type-display-l">
              {t('warmflow.done.title')}
            </h1>
            {session ? <p className="type-body-l">{t('warmflow.done.text')}</p> : null}
          </main>
        )}
        <div className="shrink-0 px-4 pt-2.5 pb-5">
          {step !== undefined ? (
            <CountdownControls
              countdown={countdown}
              labels={{ previous: t('warmflow.previous'), pause: t('warmflow.pause'), resume: t('warmflow.resume'), skip: t('warmflow.skip') }}
            />
          ) : (
            <Button variant="primary" size="xl" onClick={onDone}>
              {t('warmflow.done.action')}
            </Button>
          )}
        </div>
      </div>
      {asking ? (
        <LeaveSheet
          title={t('warmflow.leave.title')}
          text={t('warmflow.leave.text')}
          stay={t('warmflow.resume')}
          leave={t('warmflow.leave.confirm')}
          onLeave={onEnd}
          onStay={() => {
            countdown.resume()
            onReopen()
          }}
        />
      ) : null}
    </div>
  )
}

function Counting({
  clock,
  steps,
  step,
  titleId,
  name,
  phase,
  holdMs,
  onClose,
}: {
  clock: StretchClock
  steps: WarmupStep[]
  step: WarmupStep
  titleId: string
  name: (step: WarmupStep) => string
  phase: string
  holdMs: number
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const { seconds, phase: part } = secondsLeft(clock)
  const next = steps[clock.index + 1]
  // Lëvizja e lehtë zgjat minuta: "2:45", të tjerat vetëm sekondat.
  const shown = seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : fmt.number(seconds)
  return (
    <>
      <header className="grid h-14 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center px-2">
        <Button variant="ghost" size="icon" aria-label={t('warmflow.close')} className="rounded-pill" onClick={onClose}>
          <Icon name="mbyll-vrull" size={22} />
        </Button>
        <p className="text-center type-caption text-muted-foreground tabular-nums">{t('warmflow.progress', { current: clock.index + 1, total: steps.length })}</p>
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pb-2">
        {step ? <AlternatingPhoto key={step.id} libraryId={step.id} running={clock.since !== null} /> : null}
        <div className="flex shrink-0 flex-col gap-1.5">
          <h1 id={titleId} className="type-display-s">
            {name(step)}
          </h1>
          <p className="type-body-l text-muted-foreground">{step ? t(`warmflow.how.${step.id}`) : t('warmflow.easy.how')}</p>
        </div>
        <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3">
          <Ring ratio={part === 'hold' ? 1 - clock.holdMs / holdMs : 0} size={152} stroke={9} ground="page">
            <span role="timer" aria-label={t('warmflow.left', { count: seconds })} className="font-display text-[56px] leading-none font-extrabold tabular-nums">
              {shown}
            </span>
            <span className="type-caption text-muted-foreground">{clock.since === null ? t('warmflow.paused') : phase}</span>
          </Ring>
          <p className="text-center type-body text-muted-foreground">{next !== undefined ? t('warmflow.next', { next: name(next) }) : t('warmflow.last')}</p>
        </div>
      </main>
    </>
  )
}
