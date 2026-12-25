import { GateSkeleton, PageGate, useGatedQuery, useSettledQuery } from '@/components/layout/page-gate'
import { useState } from 'react'
import { formatWeight, fromKg, useWeightUnit, weightUnit as phoneUnit } from '@/lib/weight-unit'
import { Link, useParams } from 'react-router'
import { TrendChart, type TrendGoal } from '@/components/charts/trend-chart'
import { EmptyState } from '@/components/layout/empty-state'
import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { photos, store, useLocalQuery } from '@/data/app-data'
import { localDate, shiftDate } from '@/lib/calendar'
import { weightGoalView } from '@/data/goal-weight'
import { metricHistory, progressStart, progressView } from '@/data/progress'
import { trainingSnapshot } from '@/data/training'
import type { I18n } from '@/i18n'
import { programDayName, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { useStartWorkout } from './start-workout'
import type { GoalWeightView } from '@/nutrition/goal-weight'
import { metricByKey, movingAverage } from '@/progress/metrics'
import { cn } from '@/lib/cn'
import { weekNow } from '@/data/week-now'
import { weekGoalsView, weekSummary } from '@/data/weekly-goals'
import { mondayOf, weekCardMonday } from '@/progress/weekly-goals'
import { ProgressHeader } from '@/components/layout/progress-tabs'
import { goalWeightLeft, goalWeightText } from './goal-weight-format'
import { weekShort } from './programme-format'
import { summaryTitle, weekRangeText } from './week-format'
import { HealthSection } from './progress-health'
import { HabitsRow } from './progress-habits'
import { MonthReportRow } from './progress-month'
import { YearReviewRow } from './year-review-row'
import { StrengthSection } from './progress-strength'
import { StrengthNormsSection } from './progress-strength-norms'
import { changeText, dayText, inUnit, metricName, numberText, shownText, valueText, WEIGHT } from './progress-text'
import { TrainingExtras } from './progress-volume'

// Progresi (V2-E1-05; pamja e 0.23, SPEC §0.3c, bordi "Progresi"): tab-et Trupi · Përmbledhja ·
// Historiku · Arritjet, që hapet te Përmbledhja. Para setit të parë gjendja bosh e bordit "Gjendje ·
// Bosh" me "Fillo stërvitjen e parë"; pastaj karta e javës (hap përmbledhjen), forca (e1RM), pesha me
// mesataren 7-ditore, matjet, fotot dhe "Shto matjen" (veprimi kryesor), volumi dhe ushqimi i 7 ditëve; në fund
// lidhja te faqja Mëso (§0.3e).
// Tekstet: 'progress.*' (V2-E1-16b).

const DAY_MS = 86_400_000
/** Pikat e `days` ditëve të fundit, deri te matja e fundit. */
const since = <T extends { date: string }>(points: T[], days: number): T[] => {
  const last = points.at(-1)
  if (!last) return points
  const limit = new Date(Date.parse(`${last.date}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10)
  return points.filter((point) => point.date >= limit)
}

/** Pesha e synuar (V189d) kur vlen: pa një, ose kur bie ndesh me qëllimin, Progresi nuk e përmend. */
function useGoalWeight(enabled = true) {
  const [today] = useState(() => localDate(new Date()))
  const view = useGatedQuery(() => (enabled ? weightGoalView(store, today) : Promise.resolve(null)), [enabled, today])
  return view && view.state !== 'inactive' ? view : null
}
/** Vija e peshës së synuar te grafiku, deri 3 kg larg të dhënave (ose sa zënë ato vetë). */
const GOAL_REACH_KG = 3
const chartGoal = (i18n: I18n, view: GoalWeightView | null): TrendGoal | undefined =>
  view
    ? { value: fromKg(view.kg, phoneUnit.get()), reach: fromKg(GOAL_REACH_KG, phoneUnit.get()), label: i18n.t('goalWeight.chart', { weight: goalWeightText(i18n, view.kg, phoneUnit.get()) }) }
    : undefined

/** Rreshti "Pesha e synuar 82 kg · edhe 4,3 kg, rreth 31 mars", që çon te Objektivat. */
function GoalWeightLink({ view, className }: { view: GoalWeightView; className?: string }) {
  const i18n = useI18n()
  const [today] = useState(() => localDate(new Date()))
  const weightUnit = useWeightUnit()
  return (
    <Link
      to="/ushqimi/objektivat"
      className={cn('flex min-h-[56px] items-center gap-3 py-2 pr-3.5 pl-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground', className)}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body-strong">{i18n.t('goalWeight.title')}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{goalWeightLeft(i18n, view, weightUnit, today)}</span>
      </span>
      <span className="font-display text-xl font-bold whitespace-nowrap tabular-nums">{goalWeightText(i18n, view.kg, weightUnit)}</span>
    </Link>
  )
}

type Snapshot = Awaited<ReturnType<typeof trainingSnapshot>>
/** Java e programit për stërvitjen e radhës ("Faza 1 · Java 2"), në gjuhën e app-it. */
const weekLabel = (t: I18n['t'], snapshot: Snapshot | undefined) => (snapshot && !snapshot.completed ? programWeekLabel(t, snapshot.plan) : undefined)

export function ProgressPage() {
  const i18n = useI18n()
  const { t } = i18n
  const { value: start, settled: startSettled } = useSettledQuery(() => progressStart(store), [])
  const { value: snapshot, settled: snapshotSettled } = useSettledQuery(() => trainingSnapshot(store), [])
  const label = weekLabel(t, snapshot)
  const skeleton = <div aria-hidden className="h-80 rounded-xl bg-surface" />
  if (!startSettled || (start?.empty && !snapshotSettled)) {
    return (
      <div className="flex flex-col gap-3.5">
        <ProgressHeader active="summary" />
        <GateSkeleton>{skeleton}</GateSkeleton>
      </div>
    )
  }
  if (start?.empty) return <ProgressEmpty weightKg={start.weightKg} snapshot={snapshot} label={label} />
  return (
    <div className="flex flex-col gap-3.5">
      <ProgressHeader active="summary" />
      <PageGate className="flex flex-col gap-3.5" skeleton={skeleton}>
        <ThisWeek />
        <WeekLink />
        <YearReviewRow />
        <StrengthSection />
        <WeightSection />
        <TrainingExtras />
        <StrengthNormsSection />
        <HealthSection />
        <Group>
          <MonthReportRow />
          <HabitsRow />
          <LinkRow to="/progresi/meso" label={t('learn.link')} detail={t('learn.linkDetail')} />
        </Group>
      </PageGate>
    </div>
  )
}

/**
 * "Kjo javë" (V83; bordi "15 · Progresi" te kanavaca "Vrull - Propozimi UX"): java e tanishme në tre rreshta dhe
 * hapi i radhës drejt "Javës së plotë". Prekja hap faqen e javës me qëllimet e plota.
 */
function ThisWeek() {
  const { t } = useI18n()
  const week = useGatedQuery(() => weekNow(store), [])
  if (!week) return null
  const rows: [string, number, number][] = []
  // Programi i nisur në fund të javës nuk ka stërvitje këtë javë: "0 nga 0" s'thotë gjë.
  if (week.training.target > 0 || week.training.done > 0) rows.push([t('progress.now.training'), week.training.done, week.training.target])
  // Ushqimi kundrejt të njëjtit qëllim si te Qëllimet e javës (V96c, `GOAL_DAYS`); mbi qëllimin shfaqet qëllimi i plotë.
  if (week.food) rows.push([t('progress.now.food'), Math.min(week.food.counted, week.food.goal), week.food.goal])
  if (week.proteinDays !== null) rows.push([t('progress.now.protein'), week.proteinDays, 7])
  const left = [
    week.left.training > 0 ? t('progress.now.leftTraining', { count: week.left.training }) : null,
    week.left.food > 0 ? t('progress.now.leftFood', { count: week.left.food }) : null,
    week.left.water > 0 ? t('progress.now.leftWater', { count: week.left.water }) : null,
  ].filter((part): part is string => part !== null)
  const next = week.complete || left.length === 0 ? t('progress.now.complete') : t('progress.now.next', { parts: left.length > 1 ? t('progress.now.and', { first: left.slice(0, -1).join(', '), last: left[left.length - 1] }) : left[0] })
  return (
    <Link
      to="/sot/java"
      aria-label={t('progress.now.open')}
      className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-xl p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <span className="type-label text-muted-foreground">{t('progress.now.title')}</span>
      <span className="flex flex-col">
        {rows.map(([label, value, total]) => (
          <span key={label} className="flex items-baseline justify-between gap-3 border-b border-subtle py-2">
            <span className="type-body">{label}</span>
            <span className="type-body-strong tabular-nums">{t('progress.now.of', { value, total })}</span>
          </span>
        ))}
        {/* Kardio (V112): minutat kundrejt 150, minuta e fortë vlen dy; nuk hyn te "Java e plotë". */}
        <span className="flex items-baseline justify-between gap-3 pt-2">
          <span className="type-body">{t('cardio.title')}</span>
          <span className="type-body-strong tabular-nums">{t('cardio.week.of', { minutes: week.cardio.minutes, goal: week.cardio.goal })}</span>
        </span>
        {/* Pa këtë rresht, 30 min vrapim që dalin "60" duken si gabim. */}
        {week.cardio.minutes > week.cardio.done ? <span className="type-caption text-muted-foreground tabular-nums">{t('cardio.week.vigorous', { minutes: week.cardio.done })}</span> : null}
        <span className="pb-2" />
      </span>
      <span className="type-body text-muted-foreground">{next}</span>
    </Link>
  )
}

/**
 * Karta e javës (bordi "Progresi"): java e fundit e mbyllur, ose nga e diela 20:00 java e tanishme si
 * do të mbyllej; hap përmbledhjen e saj.
 */
function WeekLink() {
  const i18n = useI18n()
  const { t } = i18n
  const [now] = useState(() => new Date())
  const monday = weekCardMonday(now) ?? shiftDate(mondayOf(localDate(now)), -7)
  const summary = useGatedQuery(() => weekSummary(store, monday), [monday])
  // Vargu nga i njëjti burim si karta e mikut (V175e), jo nga java që përmbledh karta.
  const current = useGatedQuery(() => weekGoalsView(store), [])
  if (!summary || !current) return null
  const { goals } = summary
  const short = (goal: typeof goals.food) => (goal ? `${goal.counted}/${goal.met ? 7 : goal.goal}` : '–')
  const training = summary.spare ? `${goals.training.done}+1` : `${goals.training.done}/${goals.training.target}`
  const range = weekRangeText(i18n, summary.monday)
  return (
    <Link
      to={`/progresi/java/${summary.monday}`}
      className={cn(surfaceClass, 'flex items-center gap-3.5 rounded-xl px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="type-caption text-muted-foreground tabular-nums">{summary.programWeek ? `${weekShort(t, summary.programWeek)} · ${range}` : range}</span>
        <span className="type-display-s">{summaryTitle(i18n, summary)}</span>
        <span className="flex flex-wrap gap-x-3 type-caption text-muted-foreground tabular-nums">
          <span>{t('progress.week.training', { value: training })}</span>
          <span>{t('progress.week.food', { value: short(goals.food) })}</span>
          <span>{t('progress.week.water', { value: short(goals.water) })}</span>
        </span>
        <span className="text-sm tabular-nums">
          {t('progress.week.streak', { count: current.streak })} · {t('week.summary.records.count', { count: summary.training.records.count })}
        </span>
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}

/** Pesha (bordi "Progresi"): mesatarja 7-ditore me ndryshimin, grafiku, matjet, fotot dhe "Shto matjen". */
function WeightSection() {
  const i18n = useI18n()
  const weightUnit = useWeightUnit()
  const { t } = i18n
  const view = useGatedQuery(() => progressView(store), [])
  const timeline = useLocalQuery(() => photos.timeline(), [])
  const goalWeight = useGoalWeight()
  if (!view) return null
  const { weight } = view
  const measured = view.metrics.filter((entry) => entry.latest)
  const photoCount = timeline?.reduce((total, day) => total + Object.values(day.photos).filter(Boolean).length, 0) ?? 0
  return (
    <section aria-labelledby="weight-title" className="flex flex-col gap-3 pt-1">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="weight-title" className="type-label text-muted-foreground">
          {t('progress.weight')}
        </h2>
        <Link to="/progresi/weight_kg" className="-my-3 -mr-2 flex min-h-12 items-center rounded-md px-2 text-sm font-semibold underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-foreground">
          {t('progress.history')}
        </Link>
      </div>
      {weight.latest ? (
        <div className="flex items-end gap-3">
          <span className="font-display text-[64px] leading-[0.85] font-extrabold tracking-[-0.02em] tabular-nums">{numberText(i18n, weight.latest.value)}</span>
          <span className="flex flex-col gap-px pb-0.5 text-[15px]">
            <span className="text-muted-foreground">{t('progress.weightUnit', { unit: weightUnit })}</span>
            <span className="font-semibold text-data tabular-nums">{weight.change ? changeText(i18n, WEIGHT, weight.change) : t('progress.changeLater')}</span>
          </span>
        </div>
      ) : (
        <span className="type-title">{t('progress.noWeight')}</span>
      )}
      {weight.averages.length > 1 ? (
        <TrendChart
          ground="page"
          line={inUnit(since(weight.averages, 56))}
          points={inUnit(since(weight.points, 56))}
          lineLabel={t('progress.average')}
          pointsLabel={t('progress.dailyWeight')}
          label={t('progress.weightChart', { value: valueText(i18n, WEIGHT, weight.latest!.value) })}
          format={(value) => shownText(i18n, value)}
          goal={chartGoal(i18n, goalWeight)}
        />
      ) : null}
      <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
        {goalWeight ? <GoalWeightLink view={goalWeight} className="border-b border-border" /> : null}
        {measured.map(({ metric, latest, change }) => (
          <Link
            key={metric.key}
            to={`/progresi/${metric.key}`}
            className="flex min-h-[56px] items-center gap-3 border-b border-border py-2 pr-3.5 pl-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="type-body-strong">{metricName(i18n, metric)}</span>
              <span className="type-caption text-muted-foreground tabular-nums">{change ? changeText(i18n, metric, change) : dayText(i18n, latest!.date)}</span>
            </span>
            <span className="font-display text-xl font-bold whitespace-nowrap tabular-nums">{valueText(i18n, metric, latest!.value)}</span>
          </Link>
        ))}
        <Link
          to="/progresi/fotot"
          className="flex min-h-[56px] items-center gap-3 py-2 pr-3.5 pl-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong">{t('photos.title')}</span>
            <span className="type-caption text-muted-foreground tabular-nums">
              {timeline && timeline.length > 0 ? t('progress.photosDetail', { count: photoCount, date: dayText(i18n, timeline[0].date) }) : t('progress.photosNone')}
            </span>
          </span>
          <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
        </Link>
      </div>
      {measured.length === 0 ? <p className="type-caption text-muted-foreground">{t('progress.noPerimeters')}</p> : null}
      <Link to="/progresi/matja" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}>
        {t('progress.addMeasurement')}
      </Link>
    </section>
  )
}

/** Bordi "Gjendje · Bosh": grafikët nisin me setin e parë; Trupi dhe matjet hapen që tani. */
function ProgressEmpty({ weightKg, snapshot, label }: { weightKg: number | null; snapshot: Snapshot | undefined; label?: string }) {
  const { t, fmt, lang } = useI18n()
  const weightUnit = useWeightUnit()
  const starter = useStartWorkout()
  const plan = snapshot && !snapshot.completed ? snapshot.plan : null

  return (
    <div className="flex min-h-[calc(100dvh-var(--spacing-tab-bar)-var(--safe-top)-var(--safe-bottom)-44px)] flex-col gap-[18px]">
      <ProgressHeader active="summary" />
      <EmptyState
        title={t('progress.emptyTitle')}
        intro={t('progress.emptyIntro')}
        items={[
          { title: t('progress.strength'), text: t('progress.strengthText') },
          { title: t('progress.volume'), text: t('progress.volumeText') },
          { title: t('progress.body'), text: t('progress.bodyText'), to: '/progresi/trupi' },
          {
            title: t('progress.measurements'),
            text: weightKg === null ? t('progress.measurementsText') : t('progress.measurementsWeight', { weight: formatWeight(fmt, weightKg, weightUnit, { minDigits: 1, maxDigits: 1 }) }),
            to: '/progresi/matja',
          },
        ]}
        action={
          plan ? (
            <>
              <Button variant="primary" size="xl" {...starter.buttonProps}>
                {starter.label(snapshot?.session ? t('today.resume') : t('progress.startFirst'))}
              </Button>
              {starter.sheet}
            </>
          ) : undefined
        }
        caption={plan && label ? t('progress.nextWorkout', { label, day: plan.dayNumber, name: programDayName(t, plan.dayName).toLocaleLowerCase(lang) }) : undefined}
      />
    </div>
  )
}

export function MetricPage() {
  const i18n = useI18n()
  const { t } = i18n
  const { metric: key = '' } = useParams()
  const metric = metricByKey(key)
  const history = useLocalQuery(() => (metric ? metricHistory(store, metric.key) : Promise.resolve([])), [key])
  const goalWeight = useGoalWeight(metric?.key === 'weight_kg')
  if (!metric) return <p className="type-body text-muted-foreground">{t('progress.noMetric')}</p>
  const name = metricName(i18n, metric)
  if (!history) return <h1 className="sr-only">{name}</h1>
  const isWeight = metric.key === 'weight_kg'
  const line = isWeight ? movingAverage(history) : history
  const latest = history.at(-1)
  return (
    <div className="flex flex-col gap-5">
      <BackHeader
        title={name}
        subtitle={latest ? `${valueText(i18n, metric, latest.value)} · ${dayText(i18n, latest.date)}` : t('progress.noMeasurements')}
        back={t('body.backToProgress')}
        fallback="/progresi"
      />
      {line.length > 1 ? (
        <TrendChart
          ground="page"
          line={isWeight ? inUnit(line) : line}
          points={isWeight ? inUnit(history) : []}
          lineLabel={isWeight ? t('progress.average') : undefined}
          pointsLabel={isWeight ? t('progress.dailyWeight') : undefined}
          label={t('progress.metricChart', { name, count: history.length })}
          format={(value) => (isWeight ? shownText(i18n, value) : valueText(i18n, metric, value))}
          goal={chartGoal(i18n, goalWeight)}
        />
      ) : null}
      {goalWeight ? (
        <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
          <GoalWeightLink view={goalWeight} />
        </div>
      ) : null}
      {history.length > 0 ? (
        <Group title={t('progress.history')}>
          {[...history].reverse().map((point) => (
            <LinkRow key={point.date} to={`/progresi/matja?data=${point.date}`} label={dayText(i18n, point.date)} value={valueText(i18n, metric, point.value)} />
          ))}
        </Group>
      ) : null}
      <Link to="/progresi/matja" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
        {t('progress.addMeasurement')}
      </Link>
    </div>
  )
}
