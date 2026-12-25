import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Ring } from '@/components/ui/ring'
import { useI18n } from '@/i18n/use-i18n'
import type { HoldTimer } from './session-hold-hook'

// Kronometri i seteve me kohë (V211) te karta e setit: unaza drejt synimit me numrin e madh, −5 / +5 dhe butonat
// "Nis", "Ndal", "Ruaj setin" dhe "Nga fillimi". Ora është `program/hold-clock.ts`; lartësia është e njëjtë në çdo gjendje.

/** Unaza me numrin e madh: synimi (gati), vendosja, mbajtja ose sekondat e mbajtura; −5 / +5 kur s'numëron. */
export function HoldDial({ timer, setNumber, seconds, onChange, onEdit }: { timer: HoldTimer; setNumber: number; seconds: number; onChange: (value: number) => void; onEdit: () => void }) {
  const { t, fmt } = useI18n()
  const { view } = timer
  const goal = timer.goal ?? seconds
  const counting = view?.phase === 'settle' || view?.phase === 'hold'
  // Me shkrim të madh ose në ekran të shkurtër numri mbetej nën butonat e ngjitur: sapo nis numërimi (edhe kur
  // rikthehesh te një mbajtje) unaza vjen në mes të ekranit.
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (counting) ring.current?.scrollIntoView?.({ block: 'center' })
  }, [counting])
  const time = (value: number) => fmt.unit(value, 's')
  const shown = view?.phase === 'settle' ? view.left : view?.phase === 'hold' ? view.held : seconds
  const caption =
    view === null
      ? t('session.seconds.unit', { count: seconds })
      : view.phase === 'settle'
        ? t('session.hold.settle')
        : view.phase === 'stopped'
          ? t('session.hold.held')
          : view.held >= goal
            ? `+${time(view.over)}`
            : t('session.hold.of', { time: time(goal) })
  // Lexuesi i ekranit dëgjon nisjen, synimin dhe ndalimin: teksti ndërron vetëm atëherë, jo çdo sekondë.
  const spoken =
    view === null
      ? ''
      : view.phase === 'settle'
        ? t('session.hold.said.settle')
        : view.phase === 'stopped'
          ? t('session.hold.said.stopped', { time: time(view.seconds) })
          : view.held >= goal
            ? t('session.hold.said.target', { time: time(goal) })
            : t('session.hold.said.hold')
  const big = <span className="font-display text-[64px] leading-[0.85] font-extrabold text-foreground tabular-nums">{fmt.number(shown)}</span>

  return (
    <div role="group" aria-label={t('session.seconds.summary', { set: setNumber, count: seconds })} className="flex flex-col gap-3">
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <div ref={ring} role="timer" className="self-center">
        <Ring ratio={view?.phase === 'hold' ? view.held / goal : view?.phase === 'stopped' ? view.seconds / goal : 0} size={168} stroke={10}>
          {counting ? (
            <span className="flex min-h-touch items-center">{big}</span>
          ) : (
            <button type="button" aria-label={t('session.seconds.edit', { seconds })} onClick={onEdit} className="flex min-h-touch min-w-touch items-center justify-center rounded-md px-2">
              {big}
            </button>
          )}
          <span className="type-caption text-muted-foreground tabular-nums">{caption}</span>
        </Ring>
      </div>
      {/* Sa numëron, butonat mbeten në vend por të padukshëm, që karta të mos ndryshojë lartësi. */}
      <div className={counting ? 'invisible grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2'}>
        <Button variant="secondary" ground="card" size="lg" aria-label={t('session.seconds.lower')} disabled={counting || seconds <= 5} onClick={() => onChange(seconds - 5)} className="px-0 text-xl tabular-nums">
          −{fmt.number(5)}
        </Button>
        <Button variant="secondary" ground="card" size="lg" aria-label={t('session.seconds.raise')} disabled={counting} onClick={() => onChange(seconds + 5)} className="px-0 text-xl tabular-nums">
          +{fmt.number(5)}
        </Button>
      </div>
    </div>
  )
}

/** Sa zgjat heqja e prekjes pasi butonat ndërrojnë vend: e dyta e një prekjeje të dyfishtë s'bën asgjë. */
const GUARD_MS = import.meta.env.MODE === 'test' ? 0 : 450

/**
 * Dy butonat e fundit të ekranit, gjithnjë dy, që faqja të mos lëvizë. Gati: "Nis" (prushi) dhe "Ruaj setin";
 * sa numëron: "Ndal"; pas "Ndal": "Ruaj setin" (prushi) dhe "Nga fillimi".
 */
export function HoldButtons({ timer, setNumber, seconds, disabled, onSave }: { timer: HoldTimer; setNumber: number; seconds: number; disabled: boolean; onSave: () => void }) {
  const { t, fmt } = useI18n()
  const phase = timer.view?.phase ?? 'ready'
  const kind = phase === 'settle' || phase === 'hold' ? 'counting' : phase
  const changed = useRef<number | null>(null)
  const first = useRef(kind)
  useEffect(() => {
    if (first.current === kind) return
    first.current = kind
    changed.current = performance.now()
  }, [kind])
  const tap = (action: () => void) => () => {
    if (changed.current === null || performance.now() - changed.current >= GUARD_MS) action()
  }
  const save = t('session.rest.saveNext', { set: setNumber })

  if (kind === 'counting') {
    return (
      <>
        <Button key="stop" variant="primary" size="xl" onClick={tap(timer.stop)}>
          {t('session.hold.stop')}
        </Button>
        <Button key="hidden" variant="secondary" ground="page" size="xl" disabled className="invisible">
          {save}
        </Button>
      </>
    )
  }
  const saveButton = (
    <Button key="save" variant={kind === 'stopped' ? 'primary' : 'secondary'} ground={kind === 'stopped' ? undefined : 'page'} size="xl" disabled={disabled || seconds < 1} onClick={tap(onSave)}>
      {save}
    </Button>
  )
  return kind === 'stopped' ? (
    <>
      {saveButton}
      <Button key="again" variant="secondary" ground="page" size="xl" onClick={tap(timer.reset)}>
        {t('session.hold.again')}
      </Button>
    </>
  ) : (
    <>
      <Button key="start" variant="primary" size="xl" className="tabular-nums" disabled={disabled || seconds < 1} onClick={tap(() => timer.start(seconds))}>
        {t('session.hold.start', { time: fmt.unit(seconds, 's') })}
      </Button>
      {saveButton}
    </>
  )
}
