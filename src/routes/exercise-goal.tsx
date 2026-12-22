import { useState } from 'react'
import { Link } from 'react-router'
import { DateRow } from '@/components/forms/date-row'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { Stepper } from '@/components/ui/stepper'
import { store, useLocalQuery } from '@/data/app-data'
import { type LiftOutlook, reachedGoals, removeExerciseGoal, saveExerciseGoal } from '@/data/exercise-goals'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { formatWeight, roundToStep, shownWeight, stepWeight, useWeightUnit } from '@/lib/weight-unit'
import { doneOn, GOAL_MAX_KG, GOAL_REPS, goalE1rm, suggestedGoal } from '@/progress/exercise-goal'
import { goalOutlook } from '@/progress/strength-trend'
import { goalDate, goalText, statusText } from './goal-format'
import { TypeValue } from './type-value'

// Synimi për një ushtrim (V186, SPEC §0.3ab): rreshti te "Rekordet e tua" dhe fleta ku vendoset. Data që del nga ritmi
// (V187) rillogaritet me çdo prekje, që njeriu të shohë çfarë kërkon synimi para se ta ruajë.

/** Data e parë që propozohet: tre faza të vogla prej katër javësh. */
const FIRST_DAYS = 84
/** Pesha e fletës kur ushtrimi nuk është bërë ende. */
const EMPTY_KG = 20

export function GoalRow({ outlook, today, onOpen }: { outlook: LiftOutlook; today: string; onOpen: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const unit = useWeightUnit()
  const { goal, status } = outlook
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex min-h-touch w-full items-center gap-3 border-t border-border pt-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={goal ? 'type-body' : 'type-body-strong'}>{t(goal ? 'goal.title' : 'goal.set')}</span>
        <span className="type-caption text-muted-foreground">{goal && status ? statusText(i18n, status, today) : t('goal.setHint')}</span>
      </span>
      {goal ? (
        <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
          <span className="type-body-strong">{goalText(i18n, goal, unit)}</span>
          <span className="type-caption text-muted-foreground">{t('goal.by', { date: goalDate(i18n, goal.by, today) })}</span>
        </span>
      ) : null}
      <Icon name="hap" size={16} className="shrink-0 text-muted-foreground" />
    </button>
  )
}

export function ExerciseGoalSheet({
  name,
  exerciseId,
  outlook,
  oneRmKg,
  step,
  today,
  onClose,
}: {
  name: string
  /** Id-ja në telefon; një ushtrim i bibliotekës merr rreshtin e vet kur ruhet. */
  exerciseId: () => string | Promise<string>
  outlook: LiftOutlook
  /** 1RM-ja e tanishme e vlerësuar; null kur nuk dihet. */
  oneRmKg: number | null
  /** Hapi i peshës në njësinë e zgjedhur. */
  step: number
  today: string
  onClose: () => void
}) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const unit = useWeightUnit()
  const { goal, rate, recent } = outlook
  // Një synim i arritur nuk ndryshohet: fleta hapet me të radhës dhe ruajtja e zëvendëson.
  const open = outlook.status?.kind === 'reached' ? null : goal
  const up = (kg: number) => Math.min(GOAL_MAX_KG, stepWeight(kg, 1, step, unit))
  const round = (kg: number) => roundToStep(kg, unit, step)
  const [draft, setDraft] = useState(() => open ?? (oneRmKg === null ? { kg: round(EMPTY_KG), reps: 5 } : suggestedGoal(oneRmKg, { recent, round, up })))
  const [by, setBy] = useState(() => (open && open.by > today ? open.by : shiftDate(today, FIRST_DAYS)))
  const [typing, setTyping] = useState<'weight' | 'reps' | null>(null)
  // Hapi i një vlere mbyll fushën e saj: "Vendos" do ta kthente numrin e shkruar para tij. Fusha e tjetrës mbetet, me "Ruaj" të mbyllur.
  const closeTyping = (kind: 'weight' | 'reps') => setTyping((open) => (open === kind ? null : open))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { kg, reps } = draft
  const target = goalE1rm(draft)
  const percent = oneRmKg === null ? null : Math.round((target / oneRmKg - 1) * 100)
  const goalKg = formatWeight(fmt, target, unit, { maxDigits: 0 })
  const done = doneOn(draft, recent)
  const outcome = goalOutlook({ goalE1rmKg: target, by, rate, today })
  const changed = !open || open.kg !== kg || open.reps !== reps || open.by !== by

  async function write(save: () => Promise<void>) {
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
      title={t('goal.title')}
      description={name}
      onClose={onClose}
      footer={
        <div className={cn('grid gap-2', goal && 'grid-cols-2')}>
          {goal ? (
            <Button variant="outline" size="lg" disabled={busy} onClick={() => void write(() => removeExerciseGoal(store, goal.exerciseId))}>
              {t('goal.remove')}
            </Button>
          ) : null}
          {/* Një numër i shkruar por i pavendosur nuk ruhet pa u parë: "Vendos" vjen i pari. */}
          <Button
            variant="primary"
            size="lg"
            disabled={busy || typing !== null || !changed || done !== null || kg <= 0}
            onClick={() => void write(async () => saveExerciseGoal(store, { exerciseId: await exerciseId(), kg, reps, by }))}
          >
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <Stepper
        label={t('goal.title')}
        weight={kg}
        reps={reps}
        weightStep={step}
        canLowerWeight={kg > 0}
        canLowerReps={reps > GOAL_REPS.min}
        onWeightStep={(direction) => {
          closeTyping('weight')
          setDraft((current) => ({ ...current, kg: Math.min(GOAL_MAX_KG, stepWeight(current.kg, direction, step, unit)) }))
        }}
        onRepsStep={(direction) => {
          closeTyping('reps')
          setDraft((current) => ({ ...current, reps: Math.min(GOAL_REPS.max, Math.max(GOAL_REPS.min, current.reps + direction)) }))
        }}
        onEditWeight={() => setTyping('weight')}
        onEditReps={() => setTyping('reps')}
      />
      {typing ? (
        <TypeValue
          key={typing}
          kind={typing}
          unit={unit}
          max={typing === 'weight' ? GOAL_MAX_KG : GOAL_REPS.max}
          initial={typing === 'weight' ? fmt.number(shownWeight(kg, unit)) : String(reps)}
          onApply={(value) => {
            setDraft((current) => (typing === 'weight' ? { ...current, kg: value } : { ...current, reps: value }))
            setTyping(null)
          }}
        />
      ) : null}
      <DateRow label={t('goal.byLabel')} shown={goalDate(i18n, by, today)} date={by} min={shiftDate(today, 1)} onDate={(date) => date > today && setBy(date)} className="bg-surface-2" />
      <div aria-live="polite" className="flex flex-col gap-1 tabular-nums">
        <p className="type-body-strong">{done ? t('goal.done', { date: goalDate(i18n, done, today) }) : statusText(i18n, outcome, today)}</p>
        <p className="type-caption text-muted-foreground">
          {percent === null ? t('goal.oneRm', { goal: goalKg }) : percent > 0 ? t('goal.above', { goal: goalKg, percent }) : t('goal.within', { goal: goalKg })}
        </p>
      </div>
      {!done && outcome.kind === 'date' && outcome.late ? (
        <Button variant="outline" className="self-start" onClick={() => setBy(outcome.date)}>
          {t('goal.useDate', { date: goalDate(i18n, outcome.date, today) })}
        </Button>
      ) : null}
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('goal.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}

/** "Synimi u arrit" te mbyllja e seancës (`sessionId`) dhe te përmbledhja e javës (nga `since` deri `until`); prekja hap ushtrimin. */
export function ReachedGoals(at: { sessionId: string } | { since: string; until: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const unit = useWeightUnit()
  const reached = useLocalQuery(() => reachedGoals(store, at), Object.values(at))
  if (!reached?.length) return null
  return (
    <ul aria-label={t('goal.close.new')} className="m-0 flex list-none flex-col p-0">
      {reached.map((goal) => (
        <li key={goal.exerciseId}>
          <Link
            to={`/ushtrimi/${goal.exerciseId}`}
            className="flex min-h-16 items-center gap-3 border-t border-border py-3 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-md border border-ember-text text-ember-text">
              <Icon name="flamuri" size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[13px] leading-[1.35] font-semibold text-ember-text">{t('goal.close.new')}</span>
              <span className="type-body-strong tabular-nums">{`${goal.name} ${goalText(i18n, goal, unit)}`}</span>
            </span>
            <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
