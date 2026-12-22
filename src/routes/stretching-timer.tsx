import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { Ring } from '@/components/ui/ring'
import { store, useLocalQuery } from '@/data/app-data'
import { cardioDateAt } from '@/data/cardio'
import { saveStretch, stretchWeek } from '@/data/stretching'
import type { Format } from '@/i18n/format'
import { useI18n } from '@/i18n/use-i18n'
import { onAppVisibility } from '@/lib/app-visibility'
import { useKeepAwake } from '@/lib/keep-awake'
import { advance, pause, restartOrBack, resume, secondsLeft, skip, startClock, type StretchClock } from '@/program/stretch-clock'
import { fullStretches, STRETCH_SECONDS, type StretchStep } from '@/program/stretches'
import { stretchPulse } from './session-motion'

// Numërimi i shtrirjes (V191), në gjithë ekranin. Ora vjen nga `program/stretch-clock.ts`; këtu vetëm vizatohet. Ekrani
// rri ndezur sa numëron, dhe app-i në sfond e ndal. Sekondat e mbajtura ruhen kur mbaron, kur lihet në mes dhe kur app-i
// kalon në sfond (ku Android-i mund ta mbyllë), nga një shtrirje e plotë e lart.

const TICK_MS = 200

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
  const [clock, setClock] = useState(() => startClock(Date.now()))
  const latest = useRef(clock)
  const saved = useRef(0)
  // Numërimi vizatohet para se adresa e tij të hapet; vetëm pas saj një adresë pa të do të thotë "mbrapa".
  const [entered, setEntered] = useState(open)
  if (open && !entered) setEntered(true)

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
  const set = useCallback(
    (next: StretchClock) => {
      latest.current = next
      setClock(next)
      if (next.done) save(next)
    },
    [save],
  )

  const running = clock.since !== null
  useKeepAwake(running)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const next = advance(latest.current, steps.length, Date.now())
      if (next.index !== latest.current.index) void stretchPulse()
      set(next)
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [running, steps, set])

  const hold = useCallback(() => set(pause(latest.current, steps.length, Date.now())), [steps, set])
  useEffect(
    () =>
      onAppVisibility((visible) => {
        if (visible) return
        hold()
        save(latest.current)
      }),
    [hold, save],
  )
  // Çdo dalje tjetër nga ekrani (edhe një njoftim që hap një faqe) ruan atë që u mbajt.
  useEffect(() => () => save(pause(latest.current, steps.length, Date.now())), [steps, save])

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
            <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-2">
              <Button variant="secondary" ground="page" size="lg" className="px-2 text-xl" onClick={() => set(restartOrBack(latest.current, steps.length, Date.now()))}>
                {t('stretch.previous')}
              </Button>
              <Button
                variant={running ? 'secondary' : 'primary'}
                ground="page"
                size="lg"
                className="px-2"
                onClick={() => (running ? hold() : set(resume(latest.current, Date.now())))}
              >
                <Icon name={running ? 'pauze' : 'luaj'} size={20} />
                {t(running ? 'stretch.pause' : 'stretch.resume')}
              </Button>
              <Button variant="secondary" ground="page" size="lg" className="px-2 text-xl" onClick={() => set(skip(latest.current, steps.length, Date.now()))}>
                {t('stretch.skip')}
              </Button>
            </div>
          ) : (
            <Button variant="primary" size="xl" onClick={onDone}>
              {t('stretch.done.action')}
            </Button>
          )}
        </div>
      </div>
      {asking ? (
        <LeaveSheet
          text={kept ? t('stretch.leave.saved', { time }) : t('stretch.leave.nothing')}
          onLeave={onEnd}
          onStay={() => {
            set(resume(latest.current, Date.now()))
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

function LeaveSheet({ text, onLeave, onStay }: { text: string; onLeave: () => void; onStay: () => void }) {
  const { t } = useI18n()
  return (
    <Sheet
      title={t('stretch.leave.title')}
      onClose={onStay}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" className="w-full" onClick={onStay}>
            {t('stretch.resume')}
          </Button>
          <Button variant="secondary" size="lg" className="w-full" onClick={onLeave}>
            {t('stretch.leave.confirm')}
          </Button>
        </div>
      }
    >
      <p className="type-body">{text}</p>
    </Sheet>
  )
}
