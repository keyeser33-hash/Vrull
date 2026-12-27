import { type ReactNode, useId, useState } from 'react'
import { DateRow } from '@/components/forms/date-row'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { Segmented } from '@/components/ui/segmented'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { dismissPauseNotice, endPause, pauseNotice, pauseView, type PauseView, startPause, trainedToday } from '@/data/pause'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { undoNotice } from '@/lib/undo-notice'
import { PAUSE_REASONS, type PauseReason } from '@/program/pause'
import { atNoon, capitalize } from './week-format'

// Pauza e programit (V233) te Programi dhe te Sot: rreshti "Bëj pauzë", fleta me arsyen dhe kthimin, karta "Në pauzë
// deri më 5 janar" me "Kthehu tani", dhe rreshti që thotë se një stërvitje e mbylli pauzën.

const SHEET_PARAM = 'pauza'
/** Kthimi i propozuar kur hapet fleta, dhe më i largëti që zgjidhet. */
const DEFAULT_DAYS = 7
const FAR_DAYS = 365
const RETURNS = ['date', 'open'] as const

const shortDate = ({ fmt }: Pick<I18n, 'fmt'>, date: string) => fmt.date(atNoon(date), { weekday: false })

/** "Në pauzë deri më 5 janar", "Në pauzë", ose e njëjta "nga nesër". */
function pauseTitle(i18n: Pick<I18n, 't' | 'fmt'>, pause: PauseView): string {
  const { t } = i18n
  if (pause.returnsOn === null) return t(pause.planned ? 'pause.planned' : 'pause.open')
  return t(pause.planned ? 'pause.plannedUntil' : 'pause.until', { date: shortDate(i18n, pause.returnsOn) })
}

/** "Bëj pauzë" te rreshtat e fundit të Programit. */
export function PauseLink() {
  const { t } = useI18n()
  const [shown, show, hide] = useSheetParam(SHEET_PARAM)
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => show()} className={cn(buttonVariants({ variant: 'outline' }), 'h-12 justify-between rounded-md px-3.5')}>
        {t('pause.start')}
        <Icon name="hap" size={20} />
      </button>
      {shown ? <PauseSheet pause={null} onClose={hide} /> : null}
    </>
  )
}

/** Pauza e nisur, ose ajo e nesërme: çfarë është, si vazhdon programi pas saj, "Kthehu tani" dhe "Ndrysho". */
export function PauseCard({ pause, children }: { pause: PauseView; children?: ReactNode }) {
  const i18n = useI18n()
  const { t } = i18n
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [shown, show, hide] = useSheetParam(SHEET_PARAM)
  const end = async () => {
    setBusy(true)
    try {
      const undo = await endPause(store)
      undoNotice.show(t(pause.planned ? 'pause.removed' : 'pause.ended'), undo)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby={id} className={cn(surfaceClass, 'flex shrink-0 flex-col gap-3 rounded-xl p-4')}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className="type-display-s tabular-nums">
          {pauseTitle(i18n, pause)}
        </h2>
        {pause.reason === 'other' ? null : <p className="type-caption text-muted-foreground">{t(`pause.reason.${pause.reason}`)}</p>}
      </div>
      {children}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="lg" className="flex-auto" disabled={busy} onClick={() => void end()}>
          {t(pause.planned ? 'pause.remove' : 'pause.back')}
        </Button>
        <Button variant="ghost" size="lg" aria-haspopup="dialog" aria-label={t('pause.edit')} onClick={() => show()}>
          {t('pause.change')}
        </Button>
      </div>
      {shown ? <PauseSheet pause={pause} onClose={hide} /> : null}
    </section>
  )
}

/** Te Programi pa program aktiv: një pauzë e ruajtur mbyllet edhe pa të, sepse Ushqimi e ndjek ende. */
export function StoredPauseCard() {
  const pause = useLocalQuery(() => pauseView(store), [])
  return pause ? <PauseCard pause={pause} /> : null
}

function PauseSheet({ pause, onClose }: { pause: PauseView | null; onClose: () => unknown }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const today = localDate(store.now())
  // Kthimi më i afërt është dita pas së parës së pauzës: pas një stërvitjeje sot, pauza nis nesër.
  const trained = useLocalQuery(() => trainedToday(store), [])
  const starts = pause?.planned || (!pause && trained) ? shiftDate(today, 1) : today
  const soonest = shiftDate(starts, 1)
  const [reason, setReason] = useState<PauseReason>(pause?.reason ?? 'travel')
  const [returns, setReturns] = useState<(typeof RETURNS)[number]>(pause && pause.returnsOn === null ? 'open' : 'date')
  const dated = returns === 'date'
  const [chosen, setChosen] = useState(pause?.returnsOn ?? shiftDate(today, DEFAULT_DAYS))
  const [busy, setBusy] = useState(false)
  // Fusha e telefonit mund të lërë një datë jashtë kufijve kur shkruhet me dorë.
  const date = chosen < soonest ? soonest : chosen
  const save = async () => {
    setBusy(true)
    // Fleta mbyllet para shkrimit: pas tij rreshti që e hapi nuk është më, dhe adresa do të mbante fletën.
    await onClose()
    await startPause(store, { reason, returnsOn: dated ? date : null })
  }
  return (
    <Sheet
      title={t(pause ? 'pause.edit' : 'pause.start')}
      description={t('pause.text')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" className="w-full" disabled={busy || trained === undefined} onClick={() => void save()}>
          {t(pause ? 'common.save' : 'pause.begin')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Choice label={t('pause.reason')}>
          <Segmented label={t('pause.reason')} ground="card" value={reason} onChange={setReason} options={PAUSE_REASONS.map((value) => ({ value, label: t(`pause.reason.${value}`) }))} />
        </Choice>
        <Choice label={t('pause.return')}>
          <Segmented
            label={t('pause.return')}
            ground="card"
            value={returns}
            onChange={setReturns}
            options={RETURNS.map((value) => ({ value, label: t(`pause.return.${value}`) }))}
          />
          {dated ? (
            <DateRow
              className="bg-surface-2"
              label={t('pause.return.on')}
              shown={capitalize(fmt.date(atNoon(date)))}
              date={date}
              min={soonest}
              max={shiftDate(today, FAR_DAYS)}
              onDate={setChosen}
            />
          ) : (
            <p className="type-body text-muted-foreground">{t('pause.return.openText')}</p>
          )}
        </Choice>
        {!pause && trained ? <p className="type-body">{t('pause.tomorrow')}</p> : null}
      </div>
    </Sheet>
  )
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span aria-hidden className="type-label text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  )
}

/** "Pauza u mbyll, sepse sot u stërvite" (V233e): një rresht te Sot, që hiqet me "Në rregull". */
export function PauseClosedNotice() {
  const i18n = useI18n()
  const { t } = i18n
  const notice = useLocalQuery(() => pauseNotice(store), [])
  if (!notice) return null
  return (
    <div className={cn(surfaceClass, 'flex items-center justify-between gap-3 rounded-xl p-3.5')}>
      <p className="min-w-0 type-body">{notice.trainedOn === localDate(store.now()) ? t('pause.closedToday') : t('pause.closedOn', { date: shortDate(i18n, notice.trainedOn) })}</p>
      <Button variant="secondary" size="lg" className="shrink-0" onClick={() => void dismissPauseNotice(store)}>
        {t('today.autoClosed.ok')}
      </Button>
    </div>
  )
}
