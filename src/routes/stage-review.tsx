import { type ReactNode, useId, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Group, LinkRow } from '@/components/layout/list-group'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { ListRow } from '@/components/ui/list-row'
import { StatTile } from '@/components/ui/stat-tile'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type BodyLine, nextProgrammes, phaseReview, type PhaseReview, programmeResult } from '@/data/programme-map'
import type { RunComparison } from '@/data/run-compare'
import { programView, restartProgram, trainingSnapshot } from '@/data/training'
import { muscleName, programBlockName, programName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, formatWeightNumber, useWeightUnit } from '@/lib/weight-unit'
import { repRangeText } from '@/program/rep-range'
import { restartBlock } from '@/program/engine'
import { templateById } from '@/program/templates'
import type { TargetSummary } from '@/progress/history'
import { liftPercent, type StageLift, type StageReview } from '@/progress/stage-review'
import type { MuscleAverage } from '@/progress/muscle-weeks'
import { useTemplateNames, useTemplateText } from './builder-format'
import { dotted, periodText } from './programme-format'
import { RunSection } from './stage-run'

// Pasqyra e fazës (V184) dhe rezultati i programit (V185, SPEC §0.3aa): sa u bë, ku u rrit forca dhe ku jo, çfarë
// ndryshoi te trupi, dhe çfarë vjen më pas. Të njëjtat pjesë për të dyja; rezultati mbyllet me programin e radhës.

/** Sa ushtrime dalin para "Shfaq të gjitha". */
const LIFTS = 5

export function PhaseReviewPage() {
  const { t, fmt } = useI18n()
  const { blockId = '' } = useParams()
  const [now] = useState(() => store.now())
  const [params] = useSearchParams()
  const run = Number(params.get('xhiro')) || undefined
  const review = useLocalQuery(() => phaseReview(store, blockId, { run }), [blockId, run])
  if (!review) return <Empty title={t('stage.review')} loading={review === undefined} />
  const period = periodText(fmt, review.first, review.last, now)
  return (
    <div className="flex flex-col gap-5">
      <BackHeader title={programBlockName(t, review.name, review.template)} subtitle={dotted([period, review.finished ? null : t('stage.soFar')])} back={t('common.back')} fallback="/programi/harta" />
      <Body review={review} body={review.body} muscles={review.muscles} />
      {review.next ? <Next review={review} next={review.next} /> : null}
    </div>
  )
}

export function ProgrammeResultPage() {
  const { t, fmt } = useI18n()
  const [params] = useSearchParams()
  const [now] = useState(() => store.now())
  const asked = Number(params.get('xhiro'))
  const run = Number.isInteger(asked) && asked > 0 ? asked : undefined
  // Një program i mbaruar që nuk është më ai aktiv (harta, "Programe të mbaruara").
  const programId = params.get('programi') ?? undefined
  const data = useLocalQuery(async () => {
    const [result, view] = await Promise.all([programmeResult(store, { programId, run }), programView(store)])
    // Vetëm xhiroja e fundit e programit aktiv ka "Pas kësaj"; të tjerat janë histori.
    const own = view !== null && (programId ?? view.programId) === view.programId
    return { result, ending: own && view.pointer.completed && (run ?? view.pointer.run) === view.pointer.run }
  }, [run, programId])
  if (!data?.result) return <Empty title={t('stage.result')} loading={data === undefined} after={data?.ending} />
  const { result, ending } = data
  const period = periodText(fmt, result.first, result.last, now)
  return (
    <div className="flex flex-col gap-5">
      <BackHeader
        title={run && !programId ? t('stage.run', { run }) : t('stage.result')}
        subtitle={dotted([programName(t, result.programName, result.template), period, result.completed ? null : t('stage.soFar')])}
        back={t('common.back')}
        fallback="/programi/harta"
      />
      <Body review={result} body={result.body} muscles={result.muscles} />
      {result.phases.length > 0 ? (
        <Section title={t('stage.review')}>
          <Group>
            {result.phases.map((phase) => (
              <LinkRow key={phase.blockId} to={`/programi/faza/${phase.blockId}?xhiro=${result.run}`} label={programBlockName(t, phase.name, result.template)} />
            ))}
          </Group>
        </Section>
      ) : null}
      {ending ? <After /> : null}
    </div>
  )
}

/** Pa asnjë stërvitje të bërë; një program që u kapërcye deri në fund e ka ende "Pas kësaj". */
function Empty({ title, loading, after = false }: { title: string; loading: boolean; after?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-3">
      <BackHeader title={title} back={t('common.back')} fallback="/programi/harta" />
      {loading ? null : <p className="type-body text-muted-foreground">{t('stage.none')}</p>}
      {after ? <After /> : null}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="type-label text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Body({ review, body, muscles }: { review: StageReview & { compare: RunComparison | null; template: string | null }; body: BodyLine[]; muscles: MuscleAverage[] }) {
  const { t, fmt } = useI18n()
  const hours = review.minutes >= 60
  const time = hours ? Math.round(review.minutes / 60) : review.minutes
  const lifts = review.stronger.length + review.same.length
  const dropped = review.same.filter((lift) => liftPercent(lift) < 0)
  const notes = [body.some((line) => line.averaged) && t('stage.bodyWeight'), body.some((line) => line.sides === 2) && t('stage.bodySides')].filter(Boolean)
  return (
    <>
      {/* Gjerësia vjen nga numri: me shkronja të mëdha pllaka kalon në rreshtin tjetër, jo mbi fqinjën (V225b). */}
      <div className="flex flex-wrap gap-2">
        <StatTile className="min-w-min flex-1" label={t('stage.workouts')} value={`${fmt.number(review.done)}/${fmt.number(review.planned)}`} ariaLabel={t('stage.workoutsSpoken', { done: review.done, planned: review.planned })} />
        {/* Pa kohë të matur (stërvitje të shënuara pas faktit) nuk ka "0 minuta" (V250c). */}
        {review.minutes > 0 ? (
          <StatTile className="min-w-min flex-1" label={t(hours ? 'stage.hours' : 'stage.minutes')} value={fmt.number(time)} ariaLabel={`${t(hours ? 'stage.hours' : 'stage.minutes')}: ${fmt.number(time)}`} />
        ) : null}
        <StatTile className="min-w-min flex-1" label={t('stage.records')} value={fmt.number(review.records)} ariaLabel={t('stage.recordsSpoken', { count: review.records })} />
      </div>
      <Section title={t('stage.strength')}>
        {lifts === 0 ? (
          <p className="type-body text-muted-foreground">{t('stage.noLifts')}</p>
        ) : (
          <>
            <p className="type-title font-extrabold">
              {lifts === 1 ? t(review.stronger.length ? 'stage.strongerOnly' : 'stage.sameOnly') : t('stage.stronger', { count: review.stronger.length, total: lifts })}
            </p>
            <p className="type-caption text-muted-foreground">{t('stage.strongerText')}</p>
            <Lifts lifts={review.stronger} />
          </>
        )}
      </Section>
      {review.same.length ? (
        <Section title={t('stage.same')}>
          <p className="type-caption text-muted-foreground">{t('stage.sameText')}</p>
          <Lifts lifts={review.same.filter((lift) => liftPercent(lift) >= 0)} />
          {dropped.length ? (
            <>
              <h3 className="type-caption font-semibold text-foreground">{t('stage.dropped')}</h3>
              <Lifts lifts={dropped} />
            </>
          ) : null}
        </Section>
      ) : null}
      {muscles.length ? (
        <Section title={t('muscleweeks.averageTitle')}>
          <ul className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
            {muscles.map((muscle) => (
              <ListRow key={muscle.group} name={muscleName(t, muscle.group)} value={fmt.number(muscle.sets, { maxDigits: 1 })} />
            ))}
          </ul>
          <p className="type-caption text-muted-foreground">{t('muscleweeks.averageNote')}</p>
        </Section>
      ) : null}
      {review.compare ? <RunSection compare={review.compare} template={review.template} /> : null}
      <Section title={t('stage.body')}>
        {body.length ? (
          <>
            <ul className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
              {body.map((line) => (
                <BodyRow key={line.key} line={line} />
              ))}
            </ul>
            {notes.length ? <p className="type-caption text-muted-foreground">{notes.join(' ')}</p> : null}
          </>
        ) : (
          <>
            <p className="type-body text-muted-foreground">{t('stage.bodyNone')}</p>
            <Link to="/progresi/matja" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
              {t('stage.measure')}
            </Link>
          </>
        )}
      </Section>
    </>
  )
}

function Lifts({ lifts }: { lifts: StageLift[] }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const navigate = useNavigate()
  const [all, setAll] = useState(false)
  if (!lifts.length) return null
  // Një buton për një rresht të vetëm zë po aq vend sa rreshti.
  const folds = lifts.length > LIFTS + 1
  const shown = all || !folds ? lifts : lifts.slice(0, LIFTS)
  return (
    <div className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
      <ul>
        {shown.map((lift) => {
          const percent = liftPercent(lift)
          const values = { from: formatWeightNumber(fmt, lift.fromKg, unit, { maxDigits: 1 }), to: formatWeight(fmt, lift.toKg, unit, { maxDigits: 1 }) }
          return (
            <ListRow
              key={lift.exerciseId}
              name={lift.name}
              detail={<Change {...values} />}
              value={percent === 0 ? '0%' : `${percent > 0 ? '+' : '−'}${fmt.number(Math.abs(percent))}%`}
              onSelect={() => navigate(`/ushtrimi/${lift.exerciseId}`)}
              opensPage
            />
          )
        })}
      </ul>
      {folds ? (
        <Button variant="ghost" className="-mx-3.5 min-h-touch rounded-none border-t border-border" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t('stage.fewer') : t('stage.all', { count: lifts.length })}
        </Button>
      ) : null}
    </div>
  )
}

/** "80 → 88 kg"; lexuesi i ekranit dëgjon "nga 80 në 88 kg". */
export function Change({ from, to }: { from: string; to: string }) {
  const { t } = useI18n()
  return (
    <span className="tabular-nums">
      <span aria-hidden>{t('stage.change', { from, to })}</span>
      <span className="sr-only">{t('stage.changeSpoken', { from, to })}</span>
    </span>
  )
}

function BodyRow({ line }: { line: BodyLine }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const weight = line.key === 'weight'
  const digits = { minDigits: 1, maxDigits: 1 }
  const number = (value: number) => (weight ? formatWeightNumber(fmt, value, unit, digits) : fmt.number(value, digits))
  const full = (value: number) => (weight ? formatWeight(fmt, value, unit, digits) : fmt.unit(value, 'cm', digits))
  const change = Math.round((line.to - line.from) * 10) / 10
  return (
    <ListRow
      name={t(`stage.body.${line.key}`)}
      detail={<Change from={number(line.from)} to={full(line.to)} />}
      value={change === 0 ? number(0) : `${change > 0 ? '+' : '−'}${number(Math.abs(change))}`}
    />
  )
}

/** Sa emra ushtrimesh dalin para "dhe 5 të tjera". */
const NEW_SHOWN = 3

/** Faza tjetër: përsëritjet e çdo jave, ushtrimet e reja, dhe peshat e javës së parë kur janë gati. */
function Next({ review, next }: { review: PhaseReview; next: NonNullable<PhaseReview['next']> }) {
  const { t, fmt } = useI18n()
  const ranges = next.targets.map((target: TargetSummary) => (target.main ? repRangeText(target.main, fmt.number) : null))
  const same = new Set(ranges).size === 1
  const rest = next.newExercises.length - NEW_SHOWN
  const listed = next.newExercises.slice(0, rest > 1 ? NEW_SHOWN : undefined).join(', ')
  return (
    <Section title={t('stage.next', { phase: programBlockName(t, next.name, review.template) })}>
      {same ? (
        ranges[0] ? <p className="type-body">{t('stage.nextSame', { range: ranges[0], count: next.weeks })}</p> : null
      ) : (
        <ol className={cn(surfaceClass, 'grid grid-cols-4 gap-y-3 rounded-lg py-3')}>
          {ranges.map((range, index) => (
            <li key={index} className="flex min-w-0 flex-col items-center gap-0.5">
              <span className="type-caption text-muted-foreground tabular-nums">{t('plan.week', { week: index + 1 })}</span>
              <span className="font-display text-2xl leading-none font-extrabold tabular-nums">{range ?? '·'}</span>
              {range ? <span className="sr-only">{t('stage.map.reps', { range })}</span> : null}
            </li>
          ))}
        </ol>
      )}
      {next.newExercises.length ? (
        <p className="type-body text-muted-foreground">
          {t('stage.nextNew', { count: next.newExercises.length, names: rest > 1 ? t('stage.nextMore', { names: listed, count: rest }) : listed })}
        </p>
      ) : null}
      {review.weightsReady ? (
        <Link to="/programi/peshat" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}>
          {t('stage.weights')}
        </Link>
      ) : null}
    </Section>
  )
}

/** Pas programit: e njëjta gjë me pesha më të rënda, ose një program që i shkon përdoruesit. */
function After() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const names = useTemplateNames()
  const text = useTemplateText()
  const [busy, setBusy] = useState(false)
  const data = useLocalQuery(async () => {
    const [snapshot, templates] = await Promise.all([trainingSnapshot(store), nextProgrammes(store)])
    return { blocks: snapshot?.blocks ?? [], template: snapshot?.template ?? null, templates }
  }, [])
  if (!data || data.blocks.length === 0) return null
  const from = restartBlock(data.blocks)
  const block = programBlockName(t, from.name, data.template)
  return (
    <>
      <Section title={t('stage.after')}>
        <p className="type-body">{t('today.completedText', { block })}</p>
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void restartProgram(store, from.id).then(
              () => navigate('/programi', { replace: true }),
              () => setBusy(false),
            )
          }}
        >
          {t('today.restart', { block })}
        </Button>
      </Section>
      {data.templates.length ? (
        <Group title={t('stage.afterOther')}>
          {data.templates.map((id) => (
            <LinkRow key={id} to={`/programet/${id}`} label={names.program[id]} detail={text.meta(templateById(id))} />
          ))}
        </Group>
      ) : null}
      <Link to="/programet" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
        {t('today.otherProgramme')}
      </Link>
    </>
  )
}
