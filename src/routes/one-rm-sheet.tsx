import { useId, useState } from 'react'
import { DateRow } from '@/components/forms/date-row'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { type ManualOneRm, manualOneRm, removeManualOneRm, setManualOneRm } from '@/data/one-rm'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { formatWeight, shownWeight, toKg, useWeightUnit } from '@/lib/weight-unit'
import { currentOneRm, type HistorySet } from '@/program/loads'
import { manualOneRmKg } from '@/program/one-rm'

// 1RM-ja me dorë te faqja e ushtrimit (V254): rreshti te "Rekordet e tua" dhe fleta. E përdorin vetëm peshat e javës.

export function OneRmRow({ sets, exerciseId, onOpen }: { sets: HistorySet[]; exerciseId: string | null; onOpen: () => void }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const manual = useLocalQuery(async () => (exerciseId ? await manualOneRm(store, exerciseId) : null), [exerciseId])
  const now = store.now()
  const current = manual && exerciseId ? currentOneRm(sets, exerciseId, now, { oneRmKg: manual.kg, setAt: manual.setAt }) : null
  const weight = (kg: number) => formatWeight(fmt, kg, unit, { maxDigits: 1 })
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex min-h-touch w-full items-center gap-3 border-t border-border pt-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={manual ? 'type-body' : 'type-body-strong'}>{t(manual ? 'programme.manual.row' : 'programme.manual.set')}</span>
        <span className="type-caption text-muted-foreground">
          {!manual ? t('programme.manual.setHint') : current !== null && current > manual.kg ? t('programme.manual.passed', { value: weight(current) }) : t('programme.manual.wins')}
        </span>
      </span>
      {manual ? (
        <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
          <span className="type-body-strong">{weight(manual.kg)}</span>
          <span className="type-caption text-muted-foreground">{fmt.date(new Date(manual.setAt), { weekday: false })}</span>
        </span>
      ) : null}
      <Icon name="hap" size={16} className="shrink-0 text-muted-foreground" />
    </button>
  )
}

/** Fleta pret vlerën e ruajtur para se të mbushë fushat. */
export function OneRmSheet({ name, exerciseId, rowId, onClose }: { name: string; exerciseId: string | null; rowId: () => string | Promise<string>; onClose: () => void }) {
  const manual = useLocalQuery(async () => (exerciseId ? await manualOneRm(store, exerciseId) : null), [exerciseId])
  if (manual === undefined) return null
  return <Form name={name} manual={manual} rowId={rowId} onClose={onClose} />
}

function Form({ name, manual, rowId, onClose }: { name: string; manual: ManualOneRm | null; rowId: () => string | Promise<string>; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const id = useId()
  const today = localDate(store.now())
  // Vlerat e ruajtura rrinë: po të mos preket pesha, mbetet e njëjta në kg (V115).
  const [first] = useState(() => ({
    weight: manual ? fmt.number(shownWeight(manual.kg, unit)).replace(/\s/g, '') : '',
    reps: '1',
    date: manual ? localDate(new Date(manual.setAt)) : today,
  }))
  const [weight, setWeight] = useState(first.weight)
  const [reps, setReps] = useState(first.reps)
  // Data e zgjedhur me dorë; null derisa përdoruesi ta prekë.
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const typed = weight.trim().replace(',', '.')
  const times = reps.trim() === '' ? 1 : /^\d{1,2}$/.test(reps.trim()) ? Number(reps.trim()) : 0
  const untouched = manual !== null && weight === first.weight && times === 1
  const kg = untouched ? manual.kg : /^\d{1,4}(\.\d{1,2})?$/.test(typed) ? manualOneRmKg(toKg(Number(typed), unit), times) : null
  // Një vlerë e re është matje e sotme: me datën e vjetër, setet pas saj do ta mbulonin (V254).
  const date = picked ?? (untouched ? first.date : today)
  const changed = !untouched || date !== first.date

  async function write(save: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await save()
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={t('programme.manual.title')}
      description={name}
      onClose={onClose}
      footer={
        <div className={cn('grid gap-2', manual && 'grid-cols-2')}>
          {manual ? (
            <Button variant="outline" size="lg" disabled={busy} onClick={() => void write(async () => removeManualOneRm(store, await rowId()))}>
              {t('programme.manual.remove')}
            </Button>
          ) : null}
          <Button variant="primary" size="lg" disabled={busy || kg === null || !changed} onClick={() => void write(async () => setManualOneRm(store, await rowId(), kg!, date))}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1.5 type-caption font-medium">
          {t('programme.manual.weight', { unit })}
          <input inputMode="decimal" autoComplete="off" value={weight} onChange={(event) => setWeight(event.currentTarget.value)} className={cn(inputClass, 'w-full tabular-nums')} />
        </label>
        <label className="flex flex-col gap-1.5 type-caption font-medium">
          {t('programme.manual.reps')}
          <input inputMode="numeric" autoComplete="off" value={reps} aria-describedby={`${id}-reps`} onChange={(event) => setReps(event.currentTarget.value)} className={cn(inputClass, 'w-full tabular-nums')} />
        </label>
      </div>
      <p id={`${id}-reps`} className="type-caption text-muted-foreground">
        {t('programme.manual.repsHint')}
      </p>
      <p role="status" className={cn('type-body-strong tabular-nums', kg === null && 'text-muted-foreground')}>
        {kg !== null ? t('programme.manual.result', { value: formatWeight(fmt, kg, unit, { maxDigits: 1 }) }) : weight.trim() ? t('programme.manual.invalid') : null}
      </p>
      <DateRow
        label={t('programme.manual.date')}
        shown={fmt.date(new Date(`${date}T12:00:00`), { weekday: false })}
        date={date}
        max={today}
        onDate={(next) => setPicked(next && next <= today ? next : today)}
        className="bg-surface-2"
      />
      <p className="type-caption text-muted-foreground">{t('programme.manual.hint')}</p>
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('programme.manual.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}
