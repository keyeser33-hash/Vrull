import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Group, LinkRow } from '@/components/layout/list-group'
import { Expand } from '@/components/ui/expand'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type MapDay, type MapPhase, type MapWeek, programmeMap, type ProgrammeMap } from '@/data/programme-map'
import { programBlockName, programDayName, programName } from '@/i18n/domain'
import { NBSP } from '@/i18n/format'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { morphFrom } from '@/lib/page-motion'
import { repRangeText } from '@/program/rep-range'
import { isTechniqueBlock } from '@/program/shortcut-to-size'
import { summaryText } from './history-format'
import { dayShort, dotted, periodText, weekShort } from './programme-format'
import { atNoon } from './week-format'

// Harta e programit (V183, SPEC §0.3aa): i gjithë programi në një faqe, faza pas faze. Çdo javë ka datat, përsëritjet dhe
// një pikë për çdo stërvitje; hapet te ditët e saj. Java e treguesit është e hapur. Modeli: Garmin Connect "Plan Overview".

const focusRing = 'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground'
const weekKey = (phase: MapPhase, week: MapWeek) => `${phase.blockId}.${week.week}`
/** Javët e hapura rrinë në adresë, që kthimi nga një stërvitje t'i gjejë siç i la. */
const OPEN = 'java'

export function ProgrammeMapPage() {
  const { t, fmt } = useI18n()
  const [now] = useState(() => store.now())
  const map = useLocalQuery(() => programmeMap(store, now), [now])
  const [params, setParams] = useSearchParams()
  const header = (subtitle?: string) => <BackHeader title={t('stage.map.title')} subtitle={subtitle} back={t('programme.backToProgramme')} fallback="/programi" />
  if (map === undefined) return header()
  if (map === null) {
    return (
      <div className="flex flex-col gap-3">
        {header()}
        <p className="type-body text-muted-foreground">{t('programme.noProgrammeText')}</p>
      </div>
    )
  }

  const current = map.phases.flatMap((phase) => phase.weeks.filter((week) => week.current).map((week) => weekKey(phase, week)))
  const open = params.has(OPEN) ? params.getAll(OPEN) : current
  const toggle = (key: string) => {
    const next = open.includes(key) ? open.filter((entry) => entry !== key) : [...open, key]
    // Pa asnjë të hapur adresa e mban këtë me një vlerë bosh; ndryshe java e tanishme do të hapej vetë.
    const query = new URLSearchParams(params)
    query.delete(OPEN)
    for (const entry of next.length ? next : ['']) query.append(OPEN, entry)
    setParams(query, { replace: true })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {header(programName(t, map.programName, map.template))}
        <Status map={map} now={now} />
      </div>
      {map.completed ? <ResultLink /> : null}
      {map.phases.map((phase) => (
        <Phase key={phase.blockId} template={map.template} phase={phase} pause={map.pause} now={now} open={open} onToggle={toggle} />
      ))}
      {map.pastRuns.length ? (
        <Group title={t('stage.map.runs')}>
          {map.pastRuns.map((past) => (
            <LinkRow key={past.run} to={`/programi/rezultati?xhiro=${past.run}`} label={t('stage.run', { run: past.run })} detail={periodText(fmt, past.from, past.to, now) ?? undefined} />
          ))}
        </Group>
      ) : null}
      {map.pastProgrammes.length ? (
        <Group title={t('stage.map.programmes')}>
          {map.pastProgrammes.map((past) => (
            <LinkRow
              key={`${past.programId}.${past.run}`}
              to={`/programi/rezultati?programi=${past.programId}&xhiro=${past.run}`}
              label={programName(t, past.programName, past.template)}
              detail={dotted([past.run > 1 ? t('stage.map.round', { run: past.run }) : null, periodText(fmt, past.from, past.to, now)])}
            />
          ))}
        </Group>
      ) : null}
      {map.completed ? null : <p className="type-caption text-muted-foreground">{t(map.endsOn ? 'stage.map.note' : map.pause && map.pause.returnsOn === null ? 'stage.map.pausedOpen' : 'stage.map.noDays')}</p>}
    </div>
  )
}

/** "Në pauzë deri më 5 janar" ose "Në pauzë". */
function usePauseText(pause: ProgrammeMap['pause']): string | null {
  const { t, fmt } = useI18n()
  if (!pause) return null
  return pause.returnsOn === null ? t('pause.open') : t('pause.until', { date: fmt.date(atNoon(pause.returnsOn), { weekday: false }).replaceAll(' ', NBSP) })
}

/** Një shenjë me formë dhe fjalë (V258b): gjysmë rreth për javën e lehtë, dy vija për pauzën. */
function Mark({ shape, children }: { shape: 'light' | 'pause'; children: string }) {
  return (
    <span className="flex items-center gap-1.5 type-caption font-semibold text-foreground tabular-nums">
      {shape === 'pause' ? <Icon name="pauze" size={14} className="shrink-0" /> : <span aria-hidden data-shape="light" className="size-3 shrink-0 rounded-pill border-2 border-foreground bg-linear-to-t from-foreground from-50% to-transparent to-50%" />}
      {children}
    </span>
  )
}

/** "Java 7 nga 12" dhe kur mbaron, sipas ditëve të stërvitjes. */
function Status({ map, now }: { map: ProgrammeMap; now: Date }) {
  const { t, fmt } = useI18n()
  const paused = usePauseText(map.pause)
  const date = map.endsOn ? new Date(`${map.endsOn}T12:00:00`) : null
  const ends = date ? t(map.completed ? 'stage.map.ended' : 'stage.map.ends', { date: fmt.date(date, { weekday: false, year: date.getFullYear() !== now.getFullYear() }).replaceAll(' ', NBSP) }) : null
  return (
    <div className="flex flex-col gap-0.5">
      <p className="type-title font-extrabold tabular-nums">
        {map.completed ? t('programme.completed') : map.weekNumber === 0 ? t('stage.map.technique', { total: map.totalWeeks }) : t('stage.map.week', { current: map.weekNumber, total: map.totalWeeks })}
      </p>
      {paused ? <Mark shape="pause">{paused}</Mark> : null}
      {ends ? <p className="type-body text-muted-foreground tabular-nums">{ends}</p> : null}
    </div>
  )
}

function ResultLink() {
  const { t } = useI18n()
  return (
    <Group>
      <LinkRow to="/programi/rezultati" label={t('stage.result')} detail={t('stage.resultText')} />
    </Group>
  )
}

function Phase({ phase, template, pause, now, open, onToggle }: { template: string | null; phase: MapPhase; pause: ProgrammeMap['pause']; now: Date; open: string[]; onToggle: (key: string) => void }) {
  const { t, fmt } = useI18n()
  const id = `phase-${phase.blockId}`
  const period = periodText(fmt, phase.from, phase.to, now)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id={id} className="type-title font-extrabold">
          {programBlockName(t, phase.name, template)}
        </h2>
        {period ? <span className="type-caption text-muted-foreground tabular-nums">{period}</span> : null}
      </div>
      <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
        {phase.weeks.map((week) => (
          // Programi pret te java e tij e tanishme.
          <Week key={week.week} template={template} phase={phase} week={week} pause={week.current ? pause : null} open={open.includes(weekKey(phase, week))} onToggle={() => onToggle(weekKey(phase, week))} />
        ))}
        {phase.hasReview ? <LinkRow to={`/programi/faza/${phase.blockId}`} label={t(phase.state === 'done' ? 'stage.review' : 'stage.reviewSoFar')} detail={t('stage.reviewText')} /> : null}
      </div>
    </section>
  )
}

function Week({ phase, template, week, pause, open, onToggle }: { template: string | null; phase: MapPhase; week: MapWeek; pause: ProgrammeMap['pause']; open: boolean; onToggle: () => void }) {
  const { t, fmt, lang } = useI18n()
  const paused = usePauseText(pause)
  const light = week.light ? t('lightweek.title') : null
  const name = isTechniqueBlock(phase.name) ? t('stage.map.techniqueWeek') : weekShort(t, { blockName: phase.name, blockWeeks: phase.weeks.length, week: week.week }, template)
  const range = week.target.main
  const reps = range ? t('stage.map.reps', { range: repRangeText(range, fmt.number) }) : null
  // Viti është te titulli i fazës; te çdo javë do të ishte vetëm zhurmë.
  const detail = dotted([reps, periodText(fmt, week.from, week.to, null)])
  const done = week.days.filter((day) => day.status === 'done').length
  const spoken = [name, light, paused, detail, t('stage.map.weekSpoken', { done, total: week.days.length })].filter(Boolean).join(', ')
  const id = `week-${phase.blockId}-${week.week}`
  // Pulpat dhe teknika e setit të fundit thuhen vetëm kur ka çfarë t'i shtohet rreshtit.
  const full = week.target.others.length || week.target.techniques.length ? summaryText(t, fmt, lang, week.target).replaceAll('–', '–\u2060') : null
  return (
    <div className="border-b border-border last:border-b-0">
      <button type="button" aria-expanded={open} aria-controls={id} aria-label={spoken} onClick={onToggle} className={cn('flex min-h-row w-full items-center gap-3 py-2 pr-3 pl-4 text-left', focusRing)}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn('type-body-strong', week.current && 'font-extrabold')}>{name}</span>
          {detail ? <span className="type-caption text-muted-foreground tabular-nums">{detail}</span> : null}
          {light ? <Mark shape="light">{light}</Mark> : null}
          {paused ? <Mark shape="pause">{paused}</Mark> : null}
        </span>
        <span aria-hidden className="flex shrink-0 gap-1">
          {week.days.map((day) => (
            <DayDot key={day.dayId} day={day} />
          ))}
        </span>
        <Icon name="poshte" size={18} className={cn('shrink-0 text-muted-foreground transition-transform duration-150 ease-out', open && 'rotate-180')} />
      </button>
      <Expand open={open}>
        <div id={id} className="flex flex-col pb-2">
          {full ? <p className="px-4 pb-1 type-caption text-muted-foreground tabular-nums">{full}</p> : null}
          <ol>
            {week.days.map((day) => (
              <DayLine key={day.dayId} template={template} phase={phase} week={week} day={day} />
            ))}
          </ol>
        </div>
      </Expand>
    </div>
  )
}

/** Një pikë për stërvitje: e bërë prush, e radhës unazë, e kapërcyer vijë, ajo që vjen gjurmë. */
function DayDot({ day }: { day: MapDay }) {
  return (
    <span className="flex size-3 items-center justify-center">
      <span
        data-status={day.status}
        className={cn(
          day.status === 'done' && 'size-3 rounded-pill bg-ember',
          day.status === 'next' && 'size-3 rounded-pill border-2 border-ember-text',
          day.status === 'skipped' && 'h-0.5 w-2.5 rounded-pill bg-muted-foreground',
          day.status === 'upcoming' && 'size-3 rounded-pill border-2 border-track',
        )}
      />
    </span>
  )
}

function DayLine({ phase, template, week, day }: { template: string | null; phase: MapPhase; week: MapWeek; day: MapDay }) {
  const { t, fmt } = useI18n()
  const date = day.date ? dayShort(fmt, new Date(`${day.date}T12:00:00`)) : null
  const state = day.status === 'done' ? t('programme.dayDone') : day.status === 'skipped' ? t('programme.daySkipped') : day.status === 'next' ? t('stage.map.next') : null
  const when = dotted([state, date])
  const name = programDayName(t, day.name, template)
  return (
    <li>
      <Link
        to={`/programi/${phase.blockId}/${week.week}/${day.dayId}`}
        onClick={(event) => morphFrom(event.currentTarget)}
        aria-label={when ? t('programme.dayLabel', { number: day.dayNumber, name, when }) : `${t('programme.workout', { number: day.dayNumber })}, ${name}`}
        className={cn('flex min-h-touch items-center gap-3 px-4 py-1.5', focusRing)}
      >
        <span aria-hidden className="w-4 shrink-0 text-center text-sm text-muted-foreground tabular-nums">
          {day.dayNumber}
        </span>
        <span className="min-w-0 flex-1 type-body">{name}</span>
        {when ? <span className={cn('shrink-0 type-caption tabular-nums', day.status === 'next' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{when}</span> : null}
      </Link>
    </li>
  )
}
