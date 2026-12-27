import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { InsightCard } from '@/components/ui/insight-card'
import { surfaceClass } from '@/components/ui/surface'
import { pageFoot } from '@/lib/page-foot'
import { store, useLocalQuery } from '@/data/app-data'
import { type WeekReview, weekReview } from '@/data/programme'
import { acceptWeekWeights, changeWeekWeight, postponeWeekWeights } from '@/data/week-weights'
import type { I18n } from '@/i18n'
import { equipmentName, programBlockName, programDayName, programDayNameInSentence, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, formatWeightNumber, shownWeight, stepWeight, toKg, useWeightUnit, type WeightUnit, weightStep } from '@/lib/weight-unit'
import { roundDown } from '@/program/loads'
import type { Equipment } from '@/program/types'
import { oneRmSource } from '@/progress/exercise-records'
import { daySummary, rowChange } from '@/progress/week-review'
import { fromKg, postpone, reproposed, shownKg, weekAccepted, type WeekWeightRow } from '@/progress/week-weights'
import { WeightsLightWeek } from './light-week-parts'
import { dotted, rangeText, techniqueName, weekLabel, weekShort } from './programme-format'

// Peshat e javës (bordi "Sugjerimi", V2-E1-09; SPEC §7, V23): për javën që shqyrtohet, çdo ushtrim me
// peshë merr propozimin me llogarinë që e jep. "Prano peshat" i bën propozimet pesha të javës, "Më
// vonë" mban peshën e fundit, "Ndrysho" vendos një peshë me dorë që mbetet edhe pas tyre. Pa vendim
// vlejnë propozimet, dhe faqja e thotë. Logjika: progress/week-weights.ts; ruajtja: data/week-weights.ts.

export function WeekWeightsPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())
  const review = useLocalQuery(() => weekReview(store, now), [now])
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const header = <BackHeader title={t('programme.weights.title')} back={t('programme.backToProgramme')} fallback="/programi" />

  if (review === undefined) return header
  if (review === null) {
    return (
      <div className="flex flex-col gap-3">
        {header}
        <p className="type-body text-muted-foreground">{t('programme.weights.noWeek')}</p>
      </div>
    )
  }

  // Java e lehtë (V234): 90% e peshës, pa asnjë vendim për të marrë.
  const light = review.rows.length > 0 && review.rows.every((row) => row.light)
  // Të gjitha të pranuara (ose të ndryshuara me dorë): java është e vendosur dhe faqja e thotë (V196).
  const accepted = weekAccepted(review.rows)
  // "Më vonë" del vetëm kur ndryshon ndonjë peshë: me intervale të reja ai do të mbante po ato që propozohen (V168g).
  const later = postpone(review.rows).some((decision) => decision.weightKg !== review.rows.find((row) => row.slotId === decision.slotId)?.proposal.weightKg)
  const editing = review.rows.find((row) => !row.light && row.slotId === params.get('ndrysho'))
  const decide = async (action: typeof acceptWeekWeights) => {
    setBusy(true)
    try {
      await action(store, review.week)
      navigate('/programi', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      {header}
      <Intro review={review} light={light} />
      {light ? <WeightsLightWeek week={review.week} /> : null}
      {review.rows.length === 0 ? <p className="type-body text-muted-foreground">{t('programme.weights.none')}</p> : null}
      {review.days.map((day, index) => (
        <DaySection
          key={day.dayId}
          review={review}
          day={day}
          rows={review.rows.filter((row) => row.dayId === day.dayId)}
          initiallyOpen={index === 0}
          onChange={(slotId) => setParams((current) => (current.set('ndrysho', slotId), current))}
        />
      ))}

      {light ? null : <WeightsLightWeek week={review.week} />}

      {/* Pa asnjë propozim (përdorues i ri te Java 0) "Prano peshat" nuk do të ruante gjë. */}
      {!light && (accepted || review.rows.some((row) => row.proposal.weightKg !== null)) ? (
        <div ref={pageFoot} className="sticky bottom-0 -mx-4 -mb-[calc(var(--safe-bottom)+24px)] mt-1 flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">
          {accepted ? (
            <span className="flex min-h-touch items-center gap-2 text-[15px] leading-[1.4] font-semibold">
              <Icon name="zgjedhur" size={20} className="shrink-0 text-data" />
              {t('programme.weights.acceptedNote', { next: accusative(review.block, t, review.template) })}
            </span>
          ) : (
            <>
              {later ? <span className="text-[13px] leading-[1.4] text-muted-foreground">{laterNote(review, t)}</span> : null}
              <div className={cn('grid gap-2', later && 'grid-cols-[minmax(0,1fr)_minmax(0,2fr)]')}>
                {later ? (
                  <Button variant="outline" size="xl" className="text-xl" disabled={busy} onClick={() => void decide(postponeWeekWeights)}>
                    {t('programme.weights.later')}
                  </Button>
                ) : null}
                <Button variant="primary" size="xl" disabled={busy} onClick={() => void decide(acceptWeekWeights)}>
                  {t('programme.weights.accept')}
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {editing ? <ChangeSheet review={review} row={editing} onClose={() => navigate(-1)} /> : null}
    </div>
  )
}

/** "Faza 1 · Java 3, nga 15 nëntor. 6–8 përsëritje, drop set te seti i fundit." dhe llogaria. */
function Intro({ review, light }: { review: WeekReview; light: boolean }) {
  const i18n = useI18n()
  const unit = useWeightUnit()
  const { t, fmt } = i18n
  const label = weekLabel(t, review.block, review.template)
  const start = review.days[0]?.date
  const technique = review.headline ? techniqueName(t, review.headline.technique) : null
  const reps = review.headline?.target.kind === 'reps' ? rangeText(fmt, review.headline.target) : null
  const plan = reps ? (technique ? t('programme.weights.plan', { reps, technique }) : t('programme.weights.planPlain', { reps })) : null
  const next = accusative(review.block, t, review.template)
  const again = review.rows.filter(reproposed).length
  const lead = review.rows.every((row) => row.weightKg === null)
    ? t('programme.weights.empty')
    : again > 0
      ? t('programme.weights.reproposed', { count: again })
      : review.closed && review.previous
        ? t('programme.weights.closed', { week: weekShort(t, review.previous, review.template), next })
        : t('programme.weights.open', { next })
  const formula = formulaText(review, i18n, unit)
  return (
    <>
      <p className="type-caption text-muted-foreground">
        <b className="text-[15px] font-semibold text-foreground">
          {start ? t('programme.weights.when', { label, date: fmt.date(start, { weekday: false }) }) : t('programme.weights.whenUndated', { label })}
        </b>
        {plan ? ` ${plan}` : null}
      </p>
      {review.rows.length > 0 && !light ? (
        <InsightCard icon="rritje">
          <span className="flex flex-col gap-1.5">
            <span className="text-[15px] leading-[1.4]">{lead}</span>
            {formula ? <span className="text-[13px] leading-[1.4] text-muted-foreground">{formula}</span> : null}
          </span>
        </InsightCard>
      ) : null}
    </>
  )
}

/** "Javën 3"; për bllokun me një javë, emri i tij ("Javën 0" për Java 0). */
function accusative(block: WeekReview['block'], t: I18n['t'], template: string | null) {
  if (block.blockWeeks > 1) return t('programme.weights.weekAcc', { number: String(block.week) })
  // Vetëm "Java 0" e Shortcut to Size (V224f); blloku "Java 1" i një programi të vetin mbetet siç u shkrua.
  const week = template === 'shortcut_to_size' ? /^Java (\d+)$/.exec(block.blockName) : null
  return week ? t('programme.weights.weekAcc', { number: week[1] }) : programBlockName(t, block.blockName, template)
}

/** Çfarë bën "Më vonë" (V168g): pesha e javës së kaluar mbetet vetëm ku intervali është i njëjtë. */
function laterNote(review: WeekReview, t: I18n['t']) {
  if (review.rows.some(reproposed)) return t('programme.weights.laterNoteAccepted')
  const previous = review.previous
  const number = previous ? (previous.blockWeeks > 1 ? String(previous.week) : review.template === 'shortcut_to_size' ? /^Java (\d+)$/.exec(previous.blockName)?.[1] : undefined) : undefined
  const mixed = review.rows.some((row) => row.previousKg !== null && !row.sameRange)
  if (number === undefined) return t(mixed ? 'phase.weights.laterMixedLast' : 'programme.weights.laterNoteLast')
  const week = t('programme.weights.weekGen', { number })
  return mixed ? t('phase.weights.laterMixed', { week }) : t('programme.weights.laterNote', { week })
}

/** Ndryshimi i rreshtit kundrejt peshës nga e cila niset (V168f: faza e kaluar, ose herën e fundit). */
const changeOf = (row: WeekWeightRow) => rowChange({ previousKg: fromKg(row), weightKg: shownKg(row) })

/** "Pesha = 1RM aktuale … ÷ (1 + 8/30), poshtë te hapi: shufër 2,5 · dumbbell 2 · kabëll 5 kg." */
function formulaText(review: WeekReview, { t, fmt }: I18n, unit: WeightUnit) {
  const fromOneRm = review.rows.filter((row) => row.proposal.basis?.kind === 'one_rm')
  const reps = fromOneRm[0]?.proposal.basis?.kind === 'one_rm' ? fromOneRm[0].proposal.basis.reps : null
  if (reps === null) return null
  // Shufra EZ ka hapin e shufrës: një emër, jo dy.
  const family = (value: Equipment): Equipment => (value === 'ez_bar' && weightStep('ez_bar', unit, review.steps) === weightStep('barbell', unit, review.steps) ? 'barbell' : value)
  const equipment = [
    ...new Set(fromOneRm.map((row) => review.exercises[row.exerciseId]?.equipment).filter((value): value is Equipment => Boolean(value)).map(family)),
  ]
  const steps = equipment.map((value) => `${equipmentName(t, value).toLocaleLowerCase(fmt.locale)} ${fmt.number(weightStep(value, unit, review.steps))}`)
  // Me RIR të synuar te ndonjë rresht, formula e thotë: ÷ (1 + (11 + RIR)/30).
  const withRir = fromOneRm.some((row) => row.proposal.basis?.kind === 'one_rm' && row.proposal.basis.rir > 0)
  return t('programme.weights.formula', { reps: withRir ? `(${reps} + RIR)` : String(reps), steps: `${steps.join(' · ')} ${unit}` })
}

function DaySection({
  review,
  day,
  rows,
  initiallyOpen,
  onChange,
}: {
  review: WeekReview
  day: WeekReview['days'][number]
  rows: WeekWeightRow[]
  initiallyOpen: boolean
  onChange: (slotId: string) => void
}) {
  const { t, fmt, lang } = useI18n()
  const [open, setOpen] = useState(initiallyOpen)
  const [showSame, setShowSame] = useState(false)
  const summary = daySummary(rows.map((row) => ({ previousKg: fromKg(row), weightKg: shownKg(row) })))
  const name = (row: WeekWeightRow) => review.exercises[row.exerciseId]?.name ?? ''
  const title = t('programme.workout', { number: day.dayNumber })

  if (!open) {
    const count = rows.length
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={() => setOpen(true)}
        aria-label={t('programme.weights.dayLabel', { number: day.dayNumber, name: programDayName(t, day.name, review.template), weights: t('programme.weights.count', { count }) })}
        className={cn(surfaceClass, 'flex min-h-12 items-center justify-between gap-2.5 rounded-lg py-0.5 pr-1 pl-3.5 text-left')}
      >
        <span className="min-w-0 truncate text-[15px] font-semibold">
          {title} · <span className="font-normal text-muted-foreground">{programDayNameInSentence(t, day.name, review.template, lang)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 type-caption text-muted-foreground tabular-nums">
          {t('programme.weights.count', { count })}
          <span className="flex size-touch items-center justify-center">
            <Icon name="poshte" size={20} />
          </span>
        </span>
      </button>
    )
  }

  const changed = rows.filter((row) => ['up', 'down', 'new'].includes(changeOf(row)))
  const same = rows.filter((row) => changeOf(row) === 'same')
  const none = rows.filter((row) => changeOf(row) === 'none')
  const counts = dotted([
    summary.up + summary.new ? t('programme.weights.up', { count: summary.up + summary.new }) : null,
    summary.down ? t('programme.weights.down', { count: summary.down }) : null,
    summary.same ? t('programme.weights.sameCount', { count: summary.same }) : null,
    summary.none ? t('programme.weights.noneCount', { count: summary.none }) : null,
  ])
  return (
    <section aria-label={`${title} · ${programDayName(t, day.name, review.template)}`} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-0.5">
        <h2 className="type-title font-extrabold">{dotted([title, day.date ? fmt.weekday(day.date) : null])}</h2>
        <span className="text-[13px] leading-5 text-muted-foreground tabular-nums">{counts}</span>
      </div>
      <ul className="flex flex-col border-t border-border">
        {changed.map((row) => (
          <WeightRow key={row.slotId} review={review} row={row} name={name(row)} onChange={() => onChange(row.slotId)} />
        ))}
      </ul>
      {same.length ? (
        <div className="flex flex-col border-t border-border">
          <button
            type="button"
            aria-expanded={showSame}
            onClick={() => setShowSame(!showSame)}
            className="flex min-h-12 items-center justify-between gap-2.5 py-1 text-left"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-[15px] font-semibold">{t('programme.weights.moreSame', { count: same.length })}</span>
              <span className="truncate text-[13px] leading-5 text-muted-foreground">{dotted(same.map(name))}</span>
            </span>
            <span className="flex size-touch shrink-0 items-center justify-center">
              <Icon name="poshte" size={20} className={cn(showSame && 'rotate-180')} />
            </span>
          </button>
          {showSame ? (
            <ul className="flex flex-col border-t border-border">
              {same.map((row) => (
                <WeightRow key={row.slotId} review={review} row={row} name={name(row)} onChange={() => onChange(row.slotId)} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {none.length ? <NoSuggestion rows={none} name={name} /> : null}
    </section>
  )
}

function WeightRow({ review, row, name, onChange }: { review: WeekReview; row: WeekWeightRow; name: string; onChange: () => void }) {
  const i18n = useI18n()
  const unit = useWeightUnit()
  const { t, fmt } = i18n
  const change = changeOf(row)
  const weight = shownKg(row)!
  const from = fromKg(row)
  const delta = from !== null ? weight - from : 0
  const spoken =
    change === 'same'
      ? t('programme.weights.rowSame', { name, to: shownWeight(weight, unit), unit })
      : from === null
        ? t('programme.weights.rowNew', { name, to: shownWeight(weight, unit), unit })
        : t('programme.weights.rowChange', { name, from: shownWeight(from, unit), to: shownWeight(weight, unit), unit })
  return (
    <li aria-label={spoken} className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-border py-1.5 last:border-b-0">
      <ExercisePhoto libraryId={review.exercises[row.exerciseId]?.libraryId ?? null} size="square" className="row-span-2" />
      <span className="min-w-0 type-body-strong">{name}</span>
      {row.light ? (
        <span className="row-span-2" />
      ) : (
        <Button variant="outline" aria-label={t('programme.weights.changeFor', { name })} className="row-span-2 rounded-sm px-3 text-[17px]" onClick={onChange}>
          {t('programme.weights.change')}
        </Button>
      )}
      <span aria-hidden className="col-start-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
        {from !== null ? (
          <>
            <span className="text-base text-muted-foreground">{formatWeightNumber(fmt, from, unit)}</span>
            <span className="text-base text-muted-foreground">→</span>
          </>
        ) : null}
        <span className="font-display text-[30px] leading-none font-extrabold">{formatWeightNumber(fmt, weight, unit)}</span>
        <span className="text-sm text-muted-foreground">{unit}</span>
        {change === 'same' ? (
          <span className="text-[15px] font-semibold text-muted-foreground">{t('programme.weights.same')}</span>
        ) : from !== null ? (
          <span className={cn('text-[15px] font-semibold whitespace-nowrap', delta > 0 ? 'text-data' : 'text-muted-foreground')}>{`${delta > 0 ? '+' : '−'}${formatWeight(fmt, Math.abs(delta), unit)}`}</span>
        ) : null}
      </span>
      <span className="col-span-3 pl-14 text-[13px] leading-5 text-muted-foreground tabular-nums">{explain(review, row, i18n, unit)}</span>
    </li>
  )
}

/** Llogaria e peshës (§7), si te bordi: "87,5 ÷ 1,267 = 69,1 → 67,5 · 1RM më 8 nëntor". */
function explain(review: WeekReview, row: WeekWeightRow, { t, fmt }: I18n, unit: WeightUnit): string {
  if (row.light) return t('lightweek.row', { count: row.sets })
  if (row.decision?.status === 'changed') return t('programme.weights.changed', { weight: shownWeight(row.proposal.weightKg ?? row.weightKg ?? 0, unit), unit })
  const basis = row.proposal.basis
  const one = (value: number) => formatWeightNumber(fmt, value, unit, { minDigits: 1, maxDigits: 1 })
  switch (basis?.kind) {
    case 'one_rm': {
      const math = t('programme.weights.oneRm', {
        oneRm: one(basis.oneRmKg),
        factor: fmt.number(1 + (basis.reps + basis.rir) / 30, { minDigits: 3, maxDigits: 3 }),
        exact: one(basis.exactKg),
        weight: formatWeightNumber(fmt, row.proposal.weightKg ?? 0, unit),
      })
      if (changeOf(row) === 'same') return dotted([math, t('programme.weights.step', { step: shownWeight(basis.stepKg, unit), unit })])
      const source = oneRmSource(review.history, row.exerciseId, basis.oneRmKg, review.overrides[row.exerciseId] ?? null)
      const note = source?.kind === 'manual' ? t('programme.weights.manual') : source ? t('programme.weights.oneRmOn', { date: fmt.date(new Date(source.at), { weekday: false }) }) : null
      return dotted([math, note])
    }
    case 'percent_1rm':
      return t('programme.weights.percent', { percent: basis.percent, oneRm: one(basis.oneRmKg), exact: one(basis.exactKg), weight: formatWeightNumber(fmt, row.proposal.weightKg ?? 0, unit) })
    case 'last_weight':
      return t('programme.weights.lastWeight')
    case 'gym_max':
      return t('gym.heaviest')
    case 'gym_step':
      return t('programme.weights.gymStep', { from: shownWeight(basis.fromKg, unit), weight: shownWeight(basis.weightKg, unit), unit })
    case 'held':
      return t('programme.weights.held', { last: shownWeight(basis.weightKg, unit), min: basis.min, unit })
    case 'progression':
      if (basis.repsFirst) return t('programme.weights.repsFirst', { last: shownWeight(basis.lastKg, unit), reps: basis.repsTarget ?? basis.topReps, increment: shownWeight(basis.incrementKg, unit), unit })
      return basis.earned
        ? t('programme.weights.earned', { last: shownWeight(basis.lastKg, unit), increment: shownWeight(basis.incrementKg, unit), reps: basis.repsTarget ?? basis.topReps, rir: basis.minRir, unit })
        : t('programme.weights.notEarned', { last: shownWeight(basis.lastKg, unit), reps: basis.topReps, rir: basis.minRir, unit })
    case 'phase': {
      const week = programWeekLabel(t, { ...basis, run: 1 }, basis.template ?? null)
      const last = shownWeight(basis.lastKg, unit)
      const increment = shownWeight(basis.incrementKg, unit)
      if (basis.repsFirst) return t('phase.weights.repsFirst', { week, last, increment, reps: basis.repsTarget ?? basis.min, unit })
      if (basis.held) return t('phase.weights.hold', { week, last, min: basis.min, unit })
      return t(basis.light ? 'phase.weights.light' : 'phase.weights.up', { week, last, increment, unit })
    }
    case 'linear':
      return t('programme.weights.linear')
    default:
      return ''
  }
}

/** Ushtrimet pa sugjerim: pa histori ("Zgjidh peshën ku mbyll X–Y") ose pa 1RM për %1RM. */
function NoSuggestion({ rows, name }: { rows: WeekWeightRow[]; name: (row: WeekWeightRow) => string }) {
  const { t, fmt } = useI18n()
  const text = (row: WeekWeightRow) =>
    row.proposal.basis?.kind === 'choose'
      ? t('programme.weights.choose', { range: rangeText(fmt, { kind: 'reps', min: row.proposal.basis.min, max: row.proposal.basis.max, beyond: false }) })
      : t('programme.weights.needsOneRm')
  const groups = [...new Map(rows.map((row) => [text(row), rows.filter((other) => text(other) === text(row))])).entries()]
  return (
    <div className="mt-1 flex flex-col gap-1">
      {groups.map(([explanation, list]) => (
        <div key={explanation} className={cn(surfaceClass, 'flex flex-col gap-0.5 rounded-md px-3 py-2.5')}>
          <span className="text-[15px] font-semibold">{dotted(list.map(name))}</span>
          <span className="text-[13px] leading-[1.4] text-muted-foreground">{explanation}</span>
          {/* Pa 1RM (V254): një prekje hap fletën te faqja e secilit ushtrim. */}
          {[...new Map(list.filter((row) => row.proposal.basis?.kind === 'needs_one_rm').map((row) => [row.exerciseId, row])).values()].map((row) => (
            <Link
              key={row.exerciseId}
              to={`/ushtrimi/${row.exerciseId}?ndrysho=1rm`}
              className="flex min-h-touch items-center text-sm font-semibold text-ember-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              {t('programme.manual.set')} · {name(row)}
            </Link>
          ))}
        </div>
      ))}
    </div>
  )
}

/** "Ndrysho": pesha e slotit për këtë javë, me hapin e pajisjes; mbetet edhe pas "Prano peshat". */
function ChangeSheet({ review, row, onClose }: { review: WeekReview; row: WeekWeightRow; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const exercise = review.exercises[row.exerciseId]
  const unit = useWeightUnit()
  const step = weightStep(exercise?.equipment ?? 'other', unit, review.steps)
  const [weight, setWeight] = useState(shownKg(row) ?? row.previousKg ?? toKg(step, unit))
  // Hapi te fleta është në njësinë e zgjedhur; pesha ruhet në kg (V115).
  const move = (value: number, direction: 1 | -1) => (unit === 'kg' ? roundDown(Math.max(0, value + direction * step), 0.25) : stepWeight(value, direction, step, unit))
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      await changeWeekWeight(store, review.week, row.slotId, weight)
      onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={exercise?.name ?? ''}
      description={weekLabel(t, review.block, review.template)}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void save()}>
          {t('programme.weights.saveWeight')}
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-3 py-2">
        <Button
          variant="secondary"
          className="size-button rounded-md px-0 text-3xl"
          aria-label={t('programme.weights.lower', { step, unit })}
          disabled={weight <= 0}
          onClick={() => setWeight((value) => move(value, -1))}
        >
          −
        </Button>
        <span className="flex items-end gap-1.5" aria-live="polite">
          <span className="type-display-xl">{formatWeightNumber(fmt, weight, unit)}</span>
          <span className="pb-2 type-body text-muted-foreground">{unit}</span>
        </span>
        <Button
          variant="secondary"
          className="size-button rounded-md px-0 text-3xl"
          aria-label={t('programme.weights.raise', { step, unit })}
          onClick={() => setWeight((value) => move(value, 1))}
        >
          +
        </Button>
      </div>
    </Sheet>
  )
}
