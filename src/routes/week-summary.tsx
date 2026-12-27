import type { ReactNode } from 'react'
import { formatWeight, shownChangeKg, useWeightUnit } from '@/lib/weight-unit'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { newAchievements } from '@/data/achievements'
import { type WeekSummary, weekSummary } from '@/data/weekly-goals'
import type { I18n } from '@/i18n'
import { programBlockName, programDayName, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { atNoon, capitalize, freeDaysText, goalCells, metGoals, signedWeightText, summaryCaption, summaryTitle } from './week-format'
import { BackButton } from '@/components/layout/page'
import { GoalSegments } from './week-parts'
import { spokenDuration } from './session-format'
import { durationParts } from './history-format'
import { ReachedGoals } from './exercise-goal'
import { achievementName, achievementRule } from './achievement-format'
import { AchievementBadge } from './achievement-parts'
import { shiftDate } from '@/lib/calendar'

// Përmbledhja e javës (V43, SPEC §0.3c, bordet "Java" dhe "Java · Rezerva"; /progresi/java/:e-hëna):
// qëllimet, dita rezervë kur u përdor, stërvitja (setet e punës, koha, rekordet me tri të parët),
// ushqimi, uji, pesha dhe java tjetër; "Ndaj javën" hap kartën. Java jo e plotë: "Java N u mbyll" dhe
// teksti numëron çfarë u arrit, pa faj. Hapet nga karta "Java jote" te Sot, nga njoftimi i së dielës
// dhe nga Progresi › Përmbledhja.

const MONDAY = /^\d{4}-\d{2}-\d{2}$/

export function WeekSummaryPage() {
  const { t } = useI18n()
  const { monday = '' } = useParams()
  const summary = useLocalQuery(() => (MONDAY.test(monday) ? weekSummary(store, monday) : Promise.resolve(null)), [monday])
  const back = (
    <div className="flex min-h-14 items-center">
      <BackButton label={t('common.back')} fallback="/progresi" />
    </div>
  )
  if (summary === undefined) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        <div aria-hidden className="h-[420px] rounded-xl bg-surface" />
      </div>
    )
  }
  if (summary === null) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        <h1 className="type-display-m">{t('week.yours')}</h1>
        <p className="type-body text-muted-foreground">{t('week.summary.notFound')}</p>
      </div>
    )
  }
  return <Summary summary={summary} back={back} />
}

function Summary({ summary, back }: { summary: WeekSummary; back: ReactNode }) {
  const i18n = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = i18n
  const navigate = useNavigate()
  const cells = goalCells(i18n, summary.goals, !!summary.spare)
  const lead = summary.goals.complete
    ? t('week.summary.completeLead', { count: summary.streak })
    : [t('week.summary.metCount', { count: metGoals(summary) }), summary.spare ? t('week.summary.spareLead') : null].filter(Boolean).join(' ')
  const { training } = summary
  const shown = training.records.top
  const freeDays = freeDaysText(i18n, summary.trainingDays)
  return (
    <div className="flex flex-col gap-[18px]">
      {back}
      <div className="relative flex flex-col gap-1.5">
        <span aria-hidden className="pointer-events-none absolute -top-14 -right-4 h-[110px] w-[150px] bg-speed-lines" />
        <span className="relative type-caption text-muted-foreground tabular-nums">{summaryCaption(i18n, summary)}</span>
        <h1 className="relative type-display-l">{summaryTitle(i18n, summary)}</h1>
        <p className="relative type-body-l text-foreground">{lead}</p>
      </div>

      <ul aria-label={t('week.summary.goals')} className="m-0 grid list-none grid-cols-3 gap-3 p-0">
        {cells.map((cell) => (
          <li key={cell.key} className="flex min-w-0 flex-col gap-1.5">
            <span className="flex items-center gap-1 text-[13px] leading-[1.35] text-muted-foreground">
              {cell.met ? <Icon name="zgjedhur" size={14} label={t('week.goal.met')} className="text-ember-text" /> : null}
              {cell.label}
            </span>
            <span className="font-display text-[28px] leading-none font-extrabold whitespace-nowrap tabular-nums">
              {cell.value}
              <span className="font-text text-sm font-normal text-muted-foreground"> {cell.unit}</span>
            </span>
            <GoalSegments cell={cell} />
          </li>
        ))}
      </ul>

      {summary.spare ? (
        <div className="flex items-start gap-3.5">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-md border border-dashed border-ember-text text-ember-text">
            <Icon name="kalendari" size={20} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="type-body-strong">{t('week.summary.spareUsed')}</span>
            <span className="type-caption text-muted-foreground tabular-nums">
              {[
                summary.spare.date
                  ? t(`week.spare.for.${atNoon(summary.spare.date).getDay() || 7}` as 'week.spare.for.1', { date: fmt.date(atNoon(summary.spare.date), { weekday: false }) })
                  : null,
                t('week.summary.spareNext'),
              ]
                .filter(Boolean)
                .join(' ')}
            </span>
          </span>
        </div>
      ) : null}

      <ReachedGoals since={summary.monday} until={shiftDate(summary.monday, 6)} />
      <WeekAchievements monday={summary.monday} />

      <section aria-labelledby="summary-training" className="flex flex-col gap-3 border-t border-border pt-3.5">
        <h2 id="summary-training" className="type-label text-muted-foreground">
          {t('week.summary.training')}
        </h2>
        {training.sessions === 0 ? <p className="type-body text-muted-foreground">{t('week.summary.noSessions')}</p> : null}
        <dl className="m-0 grid grid-cols-3 gap-3">
          <Stat label={t('week.summary.sets')} value={fmt.number(training.workSets)} />
          {/* Stërvitjet e shënuara pas faktit nuk kanë kohë të matur: jo "0 min" (V250c). */}
          {training.sessions > 0 && training.minutes === 0 ? (
            <Stat label={t('week.summary.time')} value="–" spoken={t('week.summary.noData')} />
          ) : (
            <Stat
              label={t('week.summary.time')}
              value={durationParts(t, Math.round(training.minutes)).value}
              unit={durationParts(t, Math.round(training.minutes)).unit}
              spoken={spokenDuration(Math.round(training.minutes) * 60, t)}
            />
          )}
          <Stat label={t('week.summary.records')} value={fmt.number(training.records.count)} />
        </dl>
        {/* E lira dhe pauza kanë emrin e tyre (V266e): prej tyre vijnë setet ose mungesa e objektivit. */}
        {freeDays ? <p className="type-caption text-muted-foreground">{t('week.free.outside', { days: freeDays })}</p> : null}
        {summary.goals.training.paused ? <p className="type-caption text-muted-foreground tabular-nums">{t('week.summary.paused', { count: summary.goals.training.paused })}</p> : null}
        {shown.length > 0 ? (
          <ul aria-label={t('week.summary.recordsList')} className="m-0 flex list-none flex-col p-0">
            {shown.map((record) => (
              <li key={record.exerciseId} className="flex min-h-11 items-center justify-between gap-3 border-t border-border">
                <span className="min-w-0 truncate text-[15px] font-semibold">{record.name}</span>
                <span className="shrink-0 type-caption text-muted-foreground tabular-nums">
                  {t('week.summary.recordLine', { kg: formatWeight(fmt, record.e1rmKg, weightUnit, { maxDigits: 1 }) })}
                  {record.gainKg > 0 ? <> · <span className="text-ember-text">{signedWeightText(i18n, record.gainKg, weightUnit)}</span></> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {training.records.count > shown.length ? (
          <Link to="/progresi/historiku" className="-my-1 flex min-h-11 items-center gap-1 self-start text-sm font-semibold focus-visible:outline-2 focus-visible:outline-foreground">
            {t('week.summary.allRecords', { count: training.records.count })}
            <Icon name="hap" size={16} />
          </Link>
        ) : null}
      </section>

      <FoodWaterWeight summary={summary} />
      <NextWeek summary={summary} />

      <div className="flex flex-col gap-2 pt-1">
        <Button variant="primary" size="xl" onClick={() => navigate(`/progresi/java/${summary.monday}/karta`)}>
          <Icon name="ndaj" size={22} />
          {t('week.share.action')}
        </Button>
        <span className="text-center text-[13px] leading-[1.4] text-muted-foreground">{t('week.share.note')}</span>
      </div>
    </div>
  )
}

function Stat({ label, value, unit, spoken }: { label: string; value: string; unit?: string; spoken?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[13px] leading-[1.35] text-muted-foreground">{label}</dt>
      <dd className="m-0 font-display text-[34px] leading-none font-extrabold whitespace-nowrap tabular-nums" aria-label={spoken}>
        {value}
        {/* Njësia e vogël pranë numrit, si te Historiku ("1:35 orë"), që të mos thyhet në rresht të dytë. */}
        {unit ? <span className="ml-1 font-text text-sm font-semibold text-muted-foreground">{unit}</span> : null}
      </dd>
    </div>
  )
}

const litres = ({ fmt }: Pick<I18n, 'fmt'>, ml: number) => fmt.number(ml / 1000, { minDigits: 1, maxDigits: 1 })

/** Ushqimi, uji dhe pesha e javës: vetëm këtu, kurrë te karta për ndarje. */
function FoodWaterWeight({ summary }: { summary: WeekSummary }) {
  const i18n = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = i18n
  const none = t('week.summary.noData')
  const { food, water, weight } = summary
  const rows: { label: string; detail?: string; value: ReactNode }[] = [
    {
      label: t('week.summary.foodAverage'),
      detail: food.averageKcal === null ? undefined : t('week.summary.foodDays', { count: food.days }),
      value: food.averageKcal === null ? none : t('week.summary.foodValue', { kcal: fmt.number(food.averageKcal), protein: fmt.number(food.averageProteinG ?? 0) }),
    },
    { label: t('week.summary.waterAverage'), value: water.averageMl === null ? none : `${litres(i18n, water.averageMl)} L` },
    {
      label: t(weight.averaged || weight.averageKg === null ? 'week.summary.weightAverage' : 'week.summary.weightLast'),
      detail: summary.closed ? undefined : t('week.summary.checkTomorrow'),
      value:
        weight.averageKg === null ? (
          none
        ) : (
          <>
            {formatWeight(fmt, weight.averageKg, weightUnit, { minDigits: 1, maxDigits: 1 })}
            {weight.changeKg !== null ? (
              <>
                {' · '}
                <span className="text-data">{signedWeightText(i18n, shownChangeKg(weight.averageKg - weight.changeKg, weight.averageKg, weightUnit), weightUnit)}</span>
              </>
            ) : null}
          </>
        ),
    },
  ]
  return (
    <section aria-labelledby="summary-food" className="flex flex-col gap-1 border-t border-border pt-3.5">
      <h2 id="summary-food" className="type-label text-muted-foreground">
        {t('week.summary.foodWaterWeight')}
      </h2>
      {rows.map((row) => (
        <div key={row.label} className="flex min-h-11 items-center justify-between gap-3 border-b border-border py-1.5 last:border-b-0">
          <span className="flex min-w-0 flex-col">
            <span className="text-[15px]">{row.label}</span>
            {row.detail ? <span className="text-[13px] leading-[1.35] text-muted-foreground">{row.detail}</span> : null}
          </span>
          <span className="shrink-0 text-right text-[15px] tabular-nums">{row.value}</span>
        </div>
      ))}
    </section>
  )
}

/** Java tjetër: stërvitja e radhës me datën dhe orën; hap Programin. */
function NextWeek({ summary }: { summary: WeekSummary }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const next = summary.next
  if (!next) return null
  const when = next.date ? [capitalize(fmt.date(atNoon(next.date))), next.time].filter(Boolean).join(' · ') : null
  const lastWeek = next.plan.blockName && next.plan.week === next.plan.blockWeeks && next.plan.blockWeeks > 1
  const caption = [t('week.summary.next'), lastWeek ? t('week.summary.lastBlockWeek', { block: programBlockName(t, next.plan.blockName, next.template) }) : null, when].filter(Boolean).join(' · ')
  return (
    <Link
      to="/programi"
      className="flex min-h-row items-center gap-3 border-t border-border pt-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <span className={cn('flex min-w-0 flex-1 flex-col gap-1')}>
        <span className="type-caption text-muted-foreground tabular-nums">{caption}</span>
        <span className="type-body-strong">
          {t('week.summary.nextWorkout', { week: programWeekLabel(t, next.plan, next.template), day: next.plan.dayNumber, name: programDayName(t, next.plan.dayName, next.template) })}
        </span>
        <span className="type-caption text-muted-foreground tabular-nums">
          {t('week.summary.nextDetail', { exercises: t('today.exercises', { count: next.plan.slots.length }), minutes: next.minutes })}
        </span>
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}

/** "Arritje e re" (SPEC §0.3c): arritjet e dhëna gjatë javës, me shenjën, emrin dhe rregullin; prekja hap Arritjet. */
function WeekAchievements({ monday }: { monday: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const earned = useLocalQuery(() => newAchievements(store, { since: monday, until: shiftDate(monday, 6) }), [monday])
  if (!earned?.length) return null
  return (
    <ul aria-label={t('achievements.close.new')} className="m-0 flex list-none flex-col p-0">
      {earned.map((achievement) => (
        <li key={achievement.key}>
          <Link
            to="/progresi/arritjet"
            className="flex min-h-16 items-center gap-3.5 border-y border-border py-3 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <AchievementBadge achievement={achievement} size="row" filled />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[13px] leading-[1.35] font-semibold text-ember-text">{t('achievements.close.new')}</span>
              <span className="type-title">{achievementName(i18n, achievement.key)}</span>
              <span className="type-caption text-muted-foreground">{achievementRule(i18n, achievement, null)}</span>
            </span>
            <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
