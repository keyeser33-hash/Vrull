import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ValueStepper } from '@/components/forms/value-stepper'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import {
  addCardio,
  CARDIO_KINDS,
  type CardioEntry,
  type CardioInput,
  type CardioIntensity,
  type CardioKind,
  cardioEntry,
  checkCardio,
  DEFAULT_MINUTES,
  defaultIntensity,
  hasDistance,
  MAX_MINUTES,
  MINUTES_STEP,
  MIN_MINUTES,
  removeCardio,
  cardioDateAt,
  updateCardio,
} from '@/data/cardio'
import { readRun } from '@/data/intervals'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { finalMinutes, viewAt } from '@/program/intervals'
import { CARDIO_DATE_PARAM, CARDIO_ID_PARAM, CARDIO_SHEET, SHEET } from './sheet-params'
import { parseAmount } from './nutrition-format'

// Fleta e kardios (V112, SPEC §0.3k): lloji me çipa, minutat me hap 5 (edhe me tastierë), distanca në km (opsionale,
// vetëm për llojet me distancë), intensiteti me dy çipa. "Ruaj" është prushi i fletës; kur ndryshohet një shënim del
// edhe "Fshije". Hapet me parametra adrese (`fleta=kardio&data=…&shenimi=…`), që butoni mbrapa ta mbyllë.

const INTENSITIES: CardioIntensity[] = ['moderate', 'vigorous']

const chipClass = (selected: boolean) =>
  cn(
    'min-h-11 rounded-pill border px-3.5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
    selected ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-muted-foreground',
  )

/** Hosti: hap fletën kur adresa e kërkon, dhe e mbyll me butonin mbrapa. */
export function CardioSheetHost() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const date = params.get(CARDIO_DATE_PARAM)
  const id = params.get(CARDIO_ID_PARAM)
  if (params.get(SHEET) !== CARDIO_SHEET || !date) return null
  return id ? <EditLoader id={id} date={date} onClose={() => navigate(-1)} /> : <CardioSheet date={date} entry={null} onClose={() => navigate(-1)} />
}

function EditLoader({ id, date, onClose }: { id: string; date: string; onClose: () => void }) {
  const entry = useLocalQuery(() => cardioEntry(store, id), [id])
  if (!entry) return null
  return <CardioSheet date={date} entry={entry} onClose={onClose} />
}

export function CardioSheet({ date, entry, onClose }: { date: string; entry: CardioEntry | null; onClose: () => void }) {
  const { t, fmt, lang } = useI18n()
  const [kind, setKind] = useState<CardioKind>(entry?.kind ?? 'walk')
  const [minutes, setMinutes] = useState(entry?.minutes ?? DEFAULT_MINUTES)
  const [distance, setDistance] = useState(entry?.distanceKm != null ? fmt.number(entry.distanceKm, { maxDigits: 2 }) : '')
  const [intensity, setIntensity] = useState<CardioIntensity>(entry?.intensity ?? defaultIntensity('walk'))
  const [touched, setTouched] = useState(Boolean(entry))
  const [busy, setBusy] = useState(false)
  // "Fshije" kërkon një prekje të dytë, që një shënim të mos humbasë nga një prekje e gabuar.
  const [confirming, setConfirming] = useState(false)

  const distanceKm = hasDistance(kind) && distance.trim() !== '' ? parseAmount(distance) : null
  const distanceBad = hasDistance(kind) && distance.trim() !== '' && distanceKm === null
  const input: CardioInput = { kind, minutes, distanceKm, intensity }
  const valid = !distanceBad && checkCardio(input) !== null

  const pick = (next: CardioKind) => {
    setKind(next)
    // Intensiteti ndjek llojin derisa ta zgjedhë vetë përdoruesi.
    if (!touched) setIntensity(defaultIntensity(next))
  }
  const clamp = (value: number) => Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(value)))
  const finish = (work: Promise<unknown>) => {
    setBusy(true)
    void work.then(onClose).finally(() => setBusy(false))
  }
  const save = () => finish(entry ? updateCardio(store, entry.id, input) : addCardio(store, date, input))

  return (
    <Sheet
      title={t(entry ? 'cardio.sheet.edit' : 'cardio.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {!valid ? <p className="type-caption text-danger">{t('cardio.sheet.invalid')}</p> : null}
          <Button variant="primary" size="lg" className="w-full" disabled={!valid || busy} onClick={save}>
            {t('cardio.sheet.save')}
          </Button>
          {entry ? (
            <Button
              variant="outline"
              size="lg"
              className={cn('w-full', confirming && 'text-danger')}
              disabled={busy}
              onClick={() => (confirming ? finish(removeCardio(store, entry.id)) : setConfirming(true))}
            >
              {t(confirming ? 'cardio.sheet.deleteConfirm' : 'cardio.sheet.delete')}
            </Button>
          ) : null}
        </div>
      }
    >
      {entry ? null : <IntervalsLink date={date} />}

      <div role="group" aria-label={t('cardio.sheet.kind')} className="flex shrink-0 flex-wrap gap-2">
        {CARDIO_KINDS.map((item) => (
          <button key={item} type="button" aria-pressed={kind === item} onClick={() => pick(item)} className={chipClass(kind === item)}>
            {t(`cardio.kind.${item}`)}
          </button>
        ))}
      </div>

      <div className="shrink-0">
      <ValueStepper
        label={t('cardio.sheet.minutes')}
        variant="hero"
        text={fmt.number(minutes)}
        unit={t('cardio.sheet.minutesUnit')}
        inputMode="numeric"
        minusLabel={t('cardio.sheet.less', { step: MINUTES_STEP })}
        plusLabel={t('cardio.sheet.more', { step: MINUTES_STEP })}
        onMinus={() => setMinutes((value) => clamp(value - MINUTES_STEP))}
        onPlus={() => setMinutes((value) => clamp(value + MINUTES_STEP))}
        onCommit={(text) => {
          const value = parseAmount(text)
          if (value !== null && value >= MIN_MINUTES) setMinutes(clamp(value))
        }}
      />
      </div>

      {hasDistance(kind) ? (
        <label className="flex shrink-0 flex-col gap-1.5">
          <span className="type-caption text-muted-foreground">{t('cardio.sheet.distance')}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            value={distance}
            placeholder={t('cardio.sheet.distancePlaceholder', { example: fmt.number(2.4) })}
            aria-invalid={distanceBad || undefined}
            onChange={(event) => setDistance(event.currentTarget.value)}
            className={inputClass}
            lang={lang}
          />
        </label>
      ) : null}

      <div role="group" aria-label={t('cardio.sheet.intensity')} className="grid shrink-0 grid-cols-2 gap-2">
        {INTENSITIES.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={intensity === item}
            onClick={() => {
              setTouched(true)
              setIntensity(item)
            }}
            className={chipClass(intensity === item)}
          >
            {t(`cardio.intensity.${item}`)}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

/**
 * Intervalet (V235). Zëvendëson hyrjen e fletës, që "mbrapa" prej tyre të kthejë te faqja nën fletë. Shënohen te dita e
 * sotme, ndaj fleta e një dite tjetër nuk i ofron.
 */
function IntervalsLink({ date }: { date: string }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const view = useLocalQuery(async () => {
    const run = await readRun(store)
    const done = !!run && viewAt(run, Date.now()).done
    return {
      today: await cardioDateAt(store, store.now()),
      running: !!run && !done,
      // Numërimi i mbaruar që pret të shënohet, me ditën kur nisi.
      unlogged: run && done && finalMinutes(run) >= 1 ? new Date(run.startedAt) : null,
    }
  }, [])
  if (view?.today !== date) return null
  const { running, unlogged } = view
  return (
    <button
      type="button"
      onClick={() => navigate('/kardio/intervale', { replace: true })}
      className="flex min-h-row w-full shrink-0 items-center gap-3 rounded-lg border border-border px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body-strong">{t(running ? 'intervals.sheet.resume' : unlogged ? 'intervals.sheet.log' : 'intervals.sheet.open')}</span>
        <span className="type-caption text-muted-foreground">{unlogged ? fmt.date(unlogged) : t('intervals.sheet.hint')}</span>
      </span>
      <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
    </button>
  )
}
