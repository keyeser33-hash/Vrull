import { useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { fromKg, parseWeight, useWeightUnit } from '@/lib/weight-unit'
import { MIN_CARBS_G, type TargetsResult } from '@/nutrition/calculator'
import { type DateRate, FAR_WEEKS, type GoalWeight, goalWeightBounds, type GoalWeightView, goalWeightView, rateForDate, suggestedGoalKg, type WeightNow } from '@/nutrition/goal-weight'
import { StepButton } from './builder-parts'
import { goalDate } from './goal-format'
import { goalWeightText, goalWeightWhen } from './goal-weight-format'
import { rateText } from './targets-format'
import { AVERAGE_WEIGH_INS } from '@/nutrition/targets'

// Pesha e synuar te Ushqimi › Objektivat (V189): rreshti nën ritmin dhe fleta `?flete=pesha`. Fleta
// ndryshon vetëm draftin (peshën dhe, kur zgjidhet një datë, ritmin); "Ruaj objektivat" e ruan.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Rreshti: pesha me datën, "Vendose", ose pse nuk vendoset. Kur arrihet, ofron "Mirëmbajtje". */
export function GoalWeightRow({
  view,
  block,
  today,
  onOpen,
  onMaintain,
}: {
  /** Pesha e synuar e draftit; null pa një që vlen. */
  view: GoalWeightView | null
  block: 'underage' | 'underweight' | null
  today: string
  onOpen: () => void
  onMaintain: () => void
}) {
  const i18n = useI18n()
  const { t } = i18n
  const weightUnit = useWeightUnit()
  if (!view && block) {
    return (
      <div className="flex min-h-[60px] flex-col justify-center gap-0.5 border-t border-border py-1.5">
        <span className="text-base">{t('goalWeight.title')}</span>
        <span className="text-[13px] leading-[1.35] text-muted-foreground">{t(`goalWeight.${block}`)}</span>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2.5 border-t border-border">
      <button type="button" onClick={onOpen} className={cn('flex min-h-[60px] items-center justify-between gap-3 py-1.5 text-left', focusRing)}>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-base">{t('goalWeight.title')}</span>
          <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{view ? goalWeightWhen(i18n, view, today) : t('goalWeight.setHint')}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {view ? (
            <span className="font-display text-2xl font-extrabold tabular-nums">{goalWeightText(i18n, view.kg, weightUnit)}</span>
          ) : (
            <span className="text-[15px] text-muted-foreground">{t('goalWeight.set')}</span>
          )}
          <Icon name="hap" size={18} className="text-muted-foreground" />
        </span>
      </button>
      {view?.state === 'reached' ? (
        <>
          <p className="text-sm leading-[1.4] text-muted-foreground">{t('goalWeight.reachedText', { weight: goalWeightText(i18n, view.currentKg!, weightUnit) })}</p>
          <Button variant="secondary" size="lg" onClick={onMaintain}>
            {t('goalWeight.toMaintain')}
          </Button>
        </>
      ) : null}
    </div>
  )
}

const STEP = { kg: 0.5, lb: 1 }
const round1 = (value: number) => Math.round(value * 10) / 10

export function GoalWeightSheet({
  goal,
  initial,
  now,
  heightCm,
  ratePct,
  resultFor,
  today,
  onUse,
  onClose,
}: {
  goal: 'gain' | 'lose'
  initial: GoalWeight | null
  now: WeightNow
  heightCm: number
  /** Ritmi i draftit, pa shenjë. */
  ratePct: number
  /** Objektivat e draftit me një ritëm tjetër: prej tyre del ritmi i vërtetë (dyshemeja, V190). */
  resultFor: (ratePct: number) => TargetsResult | null
  today: string
  /** `ratePct` null: ritmi i draftit mbetet si është. */
  onUse: (goalWeight: GoalWeight | null, ratePct: number | null) => void
  onClose: () => void
}) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const unit = useWeightUnit()
  const weightId = useId()
  const dateId = useId()
  const helpId = useId()
  const [rate, setRate] = useState(ratePct)
  const [limit, setLimit] = useState<DateRate['limit']>(null)

  // Kufijtë në njësinë e shfaqur, të rrumbullakosur nga brenda, që numri i thënë të pranohet.
  const bounds = goalWeightBounds(goal, now.kg, heightCm)
  const low = Math.ceil(fromKg(bounds.min, unit) * 10 - 1e-6) / 10
  const high = Math.floor(fromKg(bounds.max, unit) * 10 + 1e-6) / 10
  const within = (shown: number) => shown >= low && shown <= high
  const [text, setText] = useState(() => {
    const effective = resultFor(ratePct)?.effectiveRatePct ?? 0
    const start = initial && within(round1(fromKg(initial.kg, unit))) ? initial.kg : suggestedGoalKg(goal, now.kg, heightCm, effective)
    return fmt.number(Math.min(high, Math.max(low, round1(fromKg(start, unit)))), { maxDigits: 1 })
  })
  const typed = Number(text.trim().replace(',', '.'))
  const shown = text.trim() !== '' && Number.isFinite(typed) ? round1(typed) : null
  const kg = shown !== null && within(shown) ? parseWeight(shown, unit) : null
  // E njëjta peshë mban nisjen e saj; një e re niset nga mesatarja e sotme.
  const same = kg !== null && initial !== null && shown === round1(fromKg(initial.kg, unit))
  const next: GoalWeight | null = kg === null ? null : same ? initial : { kg, startKg: now.kg, setOn: today }

  const result = resultFor(rate)
  const effectivePct = (pct: number) => resultFor(pct)?.effectiveRatePct ?? null
  const view = next && goalWeightView({ goalWeight: { ...next, startKg: now.kg }, goal, jim: false, birthYear: null, heightCm, now, effectiveRatePct: result?.effectiveRatePct ?? null, today })
  const shownRate = rateText(i18n, goal, Math.abs(result?.effectiveRatePct ?? rate))

  function change(value: string) {
    setText(value)
    setLimit(null)
  }
  function step(direction: -1 | 1) {
    change(fmt.number(Math.min(high, Math.max(low, round1((shown ?? (goal === 'lose' ? high : low)) + direction * STEP[unit]))), { maxDigits: 1 }))
  }
  function pickDate(date: string) {
    if (!next || !date) return
    const fit = rateForDate({ goal, currentKg: now.kg, goalKg: next.kg, today, date, effectivePct })
    if (!fit) return
    setRate(fit.ratePct)
    setLimit(fit.limit)
  }

  const problem =
    next !== null
      ? null
      : goal === 'gain'
        ? shown !== null && shown > high
          ? t('goalWeight.max', { weight: fmt.unit(high, unit, { maxDigits: 1 }) })
          : t('goalWeight.above', { weight: goalWeightText(i18n, now.kg, unit) })
        : shown !== null && shown < low
          ? t('goalWeight.min', { weight: fmt.unit(low, unit, { maxDigits: 1 }) })
          : t('goalWeight.below', { weight: goalWeightText(i18n, now.kg, unit) })
  const outcome = !view
    ? null
    : view.state === 'stale'
      ? t('goalWeight.stale')
      : view.state === 'far'
        ? t('goalWeight.lineFar', { rate: shownRate })
        : view.date
          ? t('goalWeight.line', { rate: shownRate, date: goalDate(i18n, view.date, today) })
          : t('goalWeight.lineNone')

  return (
    <Sheet
      title={t('goalWeight.title')}
      description={t(now.weighIns >= AVERAGE_WEIGH_INS ? 'goalWeight.now' : 'goalWeight.nowLast', { weight: goalWeightText(i18n, now.kg, unit) })}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-1.5">
          <Button variant="primary" size="xl" disabled={next === null} onClick={() => onUse(next, rate === ratePct ? null : rate)}>
            {next === null ? t('goalWeight.useEmpty') : t('goalWeight.use', { weight: fmt.unit(shown!, unit, { maxDigits: 1 }) })}
          </Button>
          {initial !== null ? (
            <Button variant="ghost" onClick={() => onUse(null, null)}>
              {t('goalWeight.remove')}
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={weightId} className="text-sm text-muted-foreground">
          {t('goalWeight.weightLabel', { unit })}
        </label>
        <div className="grid grid-cols-[56px_minmax(0,1fr)_56px] items-center gap-2">
          <StepButton label={t('ui.stepper.lowerWeight', { step: STEP[unit], unit })} sign="−" onClick={() => step(-1)} className="size-14" />
          <input
            id={weightId}
            inputMode="decimal"
            autoComplete="off"
            value={text}
            aria-invalid={next === null || undefined}
            aria-describedby={helpId}
            onChange={(event) => change(event.currentTarget.value)}
            className={cn(inputClass, 'h-14 px-2 text-center font-display text-[32px] font-extrabold tabular-nums')}
          />
          <StepButton label={t('ui.stepper.raiseWeight', { step: STEP[unit], unit })} sign="+" onClick={() => step(1)} className="size-14" />
        </div>
      </div>

      {view && view.state !== 'stale' ? (
        <div className="relative flex h-14 items-center gap-2 rounded-lg bg-surface-2 pr-1.5 pl-3.5 has-focus-visible:outline-2 has-focus-visible:outline-foreground">
          <label htmlFor={dateId} className="shrink-0 text-base">
            {t('goalWeight.date')}
          </label>
          <span aria-hidden className={cn('min-w-0 flex-1 truncate text-right text-base tabular-nums', view.date ? 'font-semibold' : 'text-muted-foreground')}>
            {view.date ? t('goalWeight.around', { date: goalDate(i18n, view.date, today) }) : t('goalWeight.dateChoose')}
          </span>
          <Icon name="kalendari" size={20} className="mx-2 shrink-0 text-muted-foreground" />
          {/* Fusha e datës mbulon gjithë rreshtin, si te "Shto matjen": prekja hap zgjedhësin e telefonit. */}
          <input
            id={dateId}
            type="date"
            value={view.date ?? ''}
            min={shiftDate(today, 1)}
            max={shiftDate(today, FAR_WEEKS * 7)}
            onChange={(event) => pickDate(event.currentTarget.value)}
            onClick={(event) => {
              try {
                event.currentTarget.showPicker?.()
              } catch {
                // Disa shfletues e lejojnë vetëm me prekje të drejtpërdrejtë; fusha mbetet e prekshme.
              }
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
      ) : null}

      <div id={helpId} aria-live="polite" className="flex flex-col gap-1 text-[15px] leading-[1.4] tabular-nums">
        {problem ? <p>{problem}</p> : null}
        {limit && view?.date ? <p>{t(`goalWeight.${limit}`, { date: goalDate(i18n, view.date, today) })}</p> : null}
        {outcome ? <p>{outcome}</p> : null}
        {view
          ? result?.limits.map((entry) => (
              <p key={entry} className="text-sm text-muted-foreground">
                {entry === 'carbs_floor' ? t('food.targets.limit.carbs_floor', { grams: MIN_CARBS_G }) : t('food.targets.limit.kcal_floor')}
              </p>
            ))
          : null}
      </div>
    </Sheet>
  )
}
