import { useCallback, useEffect, useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { Ring } from '@/components/ui/ring'
import { store, useLocalQuery } from '@/data/app-data'
import { cardioDateAt } from '@/data/cardio'
import { saveStretch, stretchWeek } from '@/data/stretching'
import type { Format } from '@/i18n/format'
import { useI18n } from '@/i18n/use-i18n'
import { secondsLeft, type StretchClock } from '@/program/stretch-clock'
import { fullStretches, STRETCH_SECONDS, type StretchStep } from '@/program/stretches'
import { CountdownControls, LeaveSheet, useCountdown } from './countdown'

// Numërimi i shtrirjes (V191), në gjithë ekranin. Ora vjen nga `program/stretch-clock.ts`; këtu vetëm vizatohet. Ekrani
// rri ndezur sa numëron, dhe app-i në sfond e ndal. Sekondat e mbajtura ruhen kur mbaron, kur lihet në mes dhe kur app-i
// kalon në sfond (ku Android-i mund ta mbyllë), nga një shtrirje e plotë e lart.

/** "3 min 30 s"; nën një minutë vetëm sekondat. */
function heldTime(fmt: Format, ms: number) {
  const seconds = Math.floor(ms / 1000)
  const parts = [seconds >= 60 ? fmt.unit(Math.floor(seconds / 60), 'min') : null, seconds % 60 || seconds === 0 ? fmt.unit(seconds % 60, 's') : null]
  return parts.filter(Boolean).join(' ')
}

export interface StretchTimerProps {
  steps: StretchStep[]
  startedAt: Date
  /** Adresa e numërimit është e hapur; false pas butonit mbrapa. */
  open: boolean
  onReopen: () => void
  onClose: () => void
  /** Numërimi u mbyll: mbetet lista. */
  onEnd: () => void
  onDone: () => void
}

export function StretchTimer({ steps, startedAt, open, onReopen, onClose, onEnd, onDone }: StretchTimerProps) {
  const { t, fmt } = useI18n()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const saved = useRef(0)

  const save = useCallback(
    (at: StretchClock) => {
      const total = Math.floor(at.heldMs / 1000)
      const added = total - saved.current
      if (added <= 0 || fullStretches(steps, at.full) === 0) return
      saved.current = total
      void cardioDateAt(store, startedAt).then((date) => saveStretch(store, date, added))
    },
    [steps, startedAt],
  )
  const countdown = useCountdown({ plan: steps.length, open, onEnd, keep: save })
  const { clock, asking } = countdown

  useEffect(() => {
    panel.current?.focus()
  }, [])

  const step = steps[clock.index]
  const time = heldTime(fmt, clock.heldMs)
  const kept = fullStretches(steps, clock.full) > 0
  const label = (item: StretchStep) => [item.side ? t(`stretch.side.${item.side}`) : null, steps.some((other) => other.round > 1) ? t('stretch.round', { count: item.round }) : null].filter(Boolean).join(' · ')
  // Një tekst për hap dhe për pjesën e tij (vendosja, mbajtja): lexuesi i ekranit e thotë ndërrimin një herë, jo çdo sekondë.
  const spoken = step ? [step.stretch.name, label(step), t(`stretch.${secondsLeft(clock).phase}`)].filter(Boolean).join(', ') : [t('stretch.done.title'), kept ? t('stretch.done.held', { time }) : t('stretch.done.none')].join('. ')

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
        {step ? <Counting clock={clock} steps={steps} step={step} label={label} titleId={titleId} onClose={onClose} /> : <Done titleId={titleId} text={kept ? t('stretch.done.held', { time }) : t('stretch.done.none')} />}
        <div className="shrink-0 px-4 pt-2.5 pb-5">
          {step ? (
            <CountdownControls
              countdown={countdown}
              labels={{ previous: t('stretch.previous'), pause: t('stretch.pause'), resume: t('stretch.resume'), skip: t('stretch.skip') }}
            />
          ) : (
            <Button variant="primary" size="xl" onClick={onDone}>
              {t('stretch.done.action')}
            </Button>
          )}
        </div>
      </div>
      {asking ? (
        <LeaveSheet
          title={t('stretch.leave.title')}
          text={kept ? t('stretch.leave.saved', { time }) : t('stretch.leave.nothing')}
          stay={t('stretch.resume')}
          leave={t('stretch.leave.confirm')}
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
  label,
  titleId,
  onClose,
}: {
  clock: StretchClock
  steps: StretchStep[]
  step: StretchStep
  label: (step: StretchStep) => string
  titleId: string
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const { phase, seconds } = secondsLeft(clock)
  const next = steps[clock.index + 1]
  // Numërohen shtrirjet e listës; ana dhe hera thuhen poshtë emrit.
  const order = [...new Set(steps.map(({ stretch }) => stretch.id))]
  const nextText = next ? (next.stretch.id === step.stretch.id ? label(next) : next.stretch.name) : null
  return (
    <>
      <header className="grid h-14 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center px-2">
        <Button variant="ghost" size="icon" aria-label={t('stretch.close')} className="rounded-pill" onClick={onClose}>
          <Icon name="mbyll-vrull" size={22} />
        </Button>
        <p className="text-center type-caption text-muted-foreground tabular-nums">{t('stretch.progress', { current: order.indexOf(step.stretch.id) + 1, total: order.length })}</p>
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pb-2">
        {/* Te një ekran i ulët zvogëlohet fotoja, që unaza dhe "Pastaj" të mbeten në pamje. */}
        <ExercisePhoto libraryId={step.stretch.id} frame={step.stretch.hold} className="aspect-[3/2] h-60 min-h-28 w-auto max-w-full shrink self-center rounded-lg" />
        <div className="flex shrink-0 flex-col gap-1.5">
          <h1 id={titleId} className="type-display-s">
            {step.stretch.name}
          </h1>
          {label(step) ? <p className="type-title">{label(step)}</p> : null}
          <p className="type-body-l text-muted-foreground">{t(`stretch.how.${step.stretch.id}`)}</p>
        </div>
        <div className="flex flex-[1_0_auto] flex-col items-center justify-center gap-3">
          <Ring ratio={phase === 'hold' ? 1 - clock.holdMs / (STRETCH_SECONDS.hold * 1000) : 0} size={152} stroke={9} ground="page">
            <span role="timer" aria-label={t('stretch.left', { count: seconds })} className="font-display text-[64px] leading-none font-extrabold tabular-nums">
              {fmt.number(seconds)}
            </span>
            <span className="type-caption text-muted-foreground">{t(clock.since === null ? 'stretch.paused' : `stretch.${phase}`)}</span>
          </Ring>
          <p className="text-center type-body text-muted-foreground">{nextText ? t('stretch.next', { next: nextText }) : t('stretch.last')}</p>
        </div>
      </main>
    </>
  )
}

function Done({ titleId, text }: { titleId: string; text: string }) {
  const { t } = useI18n()
  const week = useLocalQuery(async () => stretchWeek(store, await cardioDateAt(store, store.now())), [])
  return (
    <main className="flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto px-4">
      <h1 id={titleId} className="type-display-l">
        {t('stretch.done.title')}
      </h1>
      <p className="type-body-l">{text}</p>
      {week?.times ? <p className="type-body text-muted-foreground tabular-nums">{t('stretch.week', { count: week.times, minutes: week.minutes })}</p> : null}
    </main>
  )
}
