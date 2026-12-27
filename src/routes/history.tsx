import { type RefObject, useDeferredValue, useId, useLayoutEffect, useRef } from 'react'
import { formatWeight, useWeightUnit, weightStep } from '@/lib/weight-unit'
import { Link, type Location, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { TermHint } from '@/components/ui/term-hint'
import { BackHeader } from '@/components/layout/page'
import { type DeleteChoice, DeleteSheet } from '@/components/layout/delete-confirm'
import { ProgressHeader } from '@/components/layout/progress-tabs'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import {
  type HistoryOverview,
  historyOverview,
  type HistorySession,
  type HistoryWeek,
  type LooseWeek,
  type PastExercise,
  type PastSession,
  pastSession,
  type PastSet,
  deleteSession,
  deleteSet,
} from '@/data/history'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, localDay } from '@/lib/calendar'
import { useToday } from '@/lib/use-today'
import { cn } from '@/lib/cn'
import { monthMarks } from '@/progress/history'
import {
  capitalize,
  dayDate,
  dayNameText,
  dayText,
  durationParts,
  durationText,
  kg1,
  listText,
  monthName,
  monthTitle,
  segmentsText,
  sessionDateText,
  setsSummary,
  setText,
  spokenDuration,
  summaryText,
  weekLabel,
} from './history-format'
import { muscleName, programDayNameInSentence, programName } from '@/i18n/domain'
import { AddSetButton, AddSetSheet } from './past-set-sheet'
import { EditSetSheet } from './set-edit-sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { MonthsSheet } from './history-months'
import { WorkoutName } from './history-name'
import { HistorySearchField, HistorySearchResults } from './history-search'
import { useHistoryQuery } from './history-query'
import { undoNotice } from '@/lib/undo-notice'
import { cardioLine } from './cardio-format'
import type { PastPause } from '@/program/pause'
import type { CardioEntry } from '@/data/cardio'
import { HeartSummaryLine } from '@/watch/heart-line'

// Historiku (V2-E1-15; bordet "Hist-Seancat" dhe "Hist-Seanca"), brenda Progresit: seancat sipas
// javës së programit me kalendarin e muajit, dhe seanca e kaluar me setet, rekordet dhe volumin.
// "Ndrysho një set" i bën setet të prekshme; fleta e setit ruan ndryshimin në telefon (sinkronizohet
// më vonë) dhe e1RM-ja, rekordet dhe peshat e sugjeruara rillogariten nga setet. "Ndaj kartën" e
// bordit vjen me kartat e Etapës 4 (V26) dhe mungon deri atëherë; fotot e ushtrimeve vijnë me
// faqen e ushtrimit (E1-09): deri atëherë vend-mbajtësi "Pa foto" (DESIGN.md › Fotot).

const monthKey = (year: number, monthIndex: number) => `${year}-${String(monthIndex + 1).padStart(2, '0')}`
const parseMonth = (key: string) => {
  const [year, month] = key.split('-').map(Number)
  return { year, monthIndex: month - 1 }
}
const shiftMonth = (key: string, by: number) => {
  const { year, monthIndex } = parseMonth(key)
  const at = new Date(year, monthIndex + by, 1)
  return monthKey(at.getFullYear(), at.getMonth())
}

export function HistoryPage() {
  const { t, fmt } = useI18n()
  const overview = useLocalQuery(() => historyOverview(store), [])
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useHistoryQuery()
  // Fusha s'e pret listën (V263d).
  const searched = useDeferredValue(query)
  const searching = searched.trim() !== ''
  const header = <ProgressHeader active="history" />
  if (!overview) {
    return (
      <div className="flex flex-col gap-3.5">
        {header}
        <div aria-hidden className="h-40 rounded-lg bg-surface" />
      </div>
    )
  }
  if (overview.total === 0 && overview.looseWeeks.length === 0) {
    return (
      <div className="flex flex-col gap-3.5">
        {header}
        <div className="flex flex-col gap-3">
          <h2 className="type-display-l">{t('history.emptyTitle')}</h2>
          <p className="type-body text-muted-foreground">{t('history.emptyText')}</p>
        </div>
      </div>
    )
  }
  // "nga": muaji i zgjedhur te fleta (V263c); lista nis prej tij.
  const from = /^\d{4}-\d{2}$/.test(params.get(FROM_PARAM) ?? '') ? params.get(FROM_PARAM) : null
  const weeks = searching ? [] : weekSections(overview, today, from)
  // Te adresa, që kthimi nga një seancë e vjetër ta gjejë listën aty ku ishte.
  const shown = Math.max(WEEKS_STEP, Number(params.get(WEEKS_PARAM)) || 0)
  const since = overview.first ? fmt.date(dayDate(overview.first), { weekday: false, year: overview.first.slice(0, 4) !== today.slice(0, 4) }) : ''
  // Emri i programit aktiv thuhet vetëm kur të gjitha stërvitjet e numëruara janë të tij.
  const allActive = [...overview.weeks, ...overview.looseWeeks].every((week) => week.sessions.every((session) => session.programId === overview.programId))
  const subtitle = overview.programName && allActive
    ? t('history.subtitle', { programme: programName(t, overview.programName, overview.template), count: overview.total, date: since })
    : t('history.subtitleNoProgramme', { count: overview.total, date: since })
  return (
    <div className="flex flex-col gap-3.5">
      <ProgressHeader active="history" />
      {overview.total > 0 ? <HistorySearchField text={query} onText={setQuery} /> : null}
      {searching ? (
        <HistorySearchResults
          overview={overview}
          query={searched}
          onClear={() => setQuery('')}
          row={(session, found) => <SessionLink session={session} today={today} found={found} />}
        />
      ) : overview.total > 0 ? (
        <>
          <span className="type-caption text-muted-foreground tabular-nums">{subtitle}</span>
          <MonthCard overview={overview} today={today} />
        </>
      ) : null}
      {from && !searching ? (
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current)
                next.delete(FROM_PARAM)
                next.delete(WEEKS_PARAM)
                next.delete(MONTH_PARAM)
                return next
              },
              { replace: true },
            )
          }
        >
          {t('history.months.newer')}
        </Button>
      ) : null}
      {weeks.slice(0, shown)}
      {weeks.length > shown ? (
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current)
                next.set(WEEKS_PARAM, String(shown + WEEKS_STEP))
                return next
              },
              { replace: true },
            )
          }
        >
          {t('free.history.older')}
        </Button>
      ) : null}
    </div>
  )
}

/** Historiku vizaton kaq javë njëherësh; stërvitjet e sjella nga një app tjetër (V236) mund të jenë me qindra. */
const WEEKS_STEP = 26
const WEEKS_PARAM = 'javet'
const MONTH_PARAM = 'muaji'
const FROM_PARAM = 'nga'

/** Javët e programit dhe ato jashtë tij (V112, V231) bashkë, nga më e reja, sipas datës së fundit të secilës. */
function weekSections(overview: HistoryOverview, today: string, fromMonth: string | null) {
  const latest = (dates: string[], first: string) => dates.reduce((top, date) => (date > top ? date : top), first)
  const earliest = (dates: string[]) => dates.reduce((low, date) => (date < low ? date : low), '9999')
  return [
    ...overview.weeks.map((week) => ({
      at: latest(week.sessions.map((session) => session.date), ''),
      since: earliest(week.sessions.map((session) => session.date)),
      node: <WeekSection key={week.key} week={week} today={today} activeProgram={overview.programName} />,
    })),
    ...overview.looseWeeks.map((week) => ({
      at: latest([...week.sessions, ...week.entries].map((entry) => entry.date), week.monday),
      since: earliest([...week.sessions, ...week.entries].map((entry) => entry.date)),
      node: <LooseWeekSection key={`jashte-${week.monday}`} week={week} today={today} />,
    })),
    ...overview.pauses.map((pause) => ({ at: pause.to, since: pause.from, node: <PauseSection key={`pauza-${pause.from}`} pause={pause} today={today} /> })),
  ]
    // Java që nis te muaji i zgjedhur ose para tij.
    .filter((section) => !fromMonth || section.since <= `${fromMonth}-31`)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((section) => section.node)
}

/** Kalendari i muajit: një shirit për ditë (seancë, pushim, ditët që vijnë), sot me unazë. */
function MonthCard({ overview, today }: { overview: HistoryOverview; today: string }) {
  const { t, fmt, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const titleId = useId()
  const current = today.slice(0, 7)
  const first = (overview.first ?? today).slice(0, 7)
  const [months, showMonths, closeMonths] = useSheetParam('muajt')
  const location = useLocation()
  const asked = params.get(MONTH_PARAM)
  const month = asked && /^\d{4}-\d{2}$/.test(asked) && asked >= first && asked <= current ? asked : current
  const { year, monthIndex } = parseMonth(month)
  const dates = Object.keys(overview.byDate).filter((date) => date.startsWith(month))
  const marks = monthMarks(year, monthIndex, new Set(dates), today, overview.weekStart, (date) => overview.pauses.some((pause) => date >= pause.from && date <= pause.to))
  const paused = marks.filter((mark) => mark.kind === 'pause').length
  const records = dates.reduce((total, date) => total + overview.byDate[date].records, 0)
  const sessions = dates.reduce((total, date) => total + overview.byDate[date].sessions, 0)
  const name = (key: string) => {
    const at = parseMonth(key)
    return monthName(fmt, at.year, at.monthIndex)
  }
  const days = marks.filter((mark) => mark.kind === 'session').map((mark) => fmt.number(mark.day))
  const spoken = [
    days.length ? t('history.calendar.sessions', { days: `${listText(t, days)} ${name(month)}` }) : t('history.calendar.none'),
    ...(paused > 0 ? [t('pause.calendar', { count: paused })] : []),
    ...(today.startsWith(month) ? [t('history.calendar.today', { date: fmt.date(dayDate(today), { weekday: false }) })] : []),
  ].join('; ')
  const go = (key: string) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        next.set(MONTH_PARAM, key)
        // Pas një zgjedhjeje te fleta lista shkon me kalendarin.
        if (next.has(FROM_PARAM)) {
          next.delete(WEEKS_PARAM)
          if (key === current) next.delete(FROM_PARAM)
          else next.set(FROM_PARAM, key)
        }
        return next
      },
      { replace: true },
    )
  const counts = new Map<string, number>()
  for (const [date, entry] of Object.entries(overview.byDate)) counts.set(date.slice(0, 7), (counts.get(date.slice(0, 7)) ?? 0) + entry.sessions)
  // Zgjedhja e çon aty kalendarin dhe listën. Hyrja e fletës zëvendësohet: me "mbrapa" dhe pastaj `replace`,
  // kalimi (View Transition) i kthimit vendoste pas tyre adresën e vjetër dhe zgjedhja humbte.
  const pick = (key: string) => {
    const next = new URLSearchParams(params)
    next.delete('muajt')
    next.delete(WEEKS_PARAM)
    next.set(MONTH_PARAM, key)
    if (key === current) next.delete(FROM_PARAM)
    else next.set(FROM_PARAM, key)
    const state = { ...(location.state as Record<string, unknown> | null) }
    delete state['sheet:muajt']
    setParams(next, { replace: true, state })
  }

  return (
    <>
      <section aria-labelledby={titleId} className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg pt-1 pr-1.5 pb-3 pl-3.5')}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <h2 className="type-title">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-describedby={`${titleId}-choose`}
                onClick={() => showMonths()}
                className="-my-1 flex min-h-touch items-center gap-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              >
                <span id={titleId}>{monthTitle(fmt, lang, year, monthIndex)}</span>
                <Icon name="poshte" size={18} className="shrink-0 text-muted-foreground" />
              </button>
            </h2>
            <span id={`${titleId}-choose`} hidden>
              {t('history.months.choose')}
            </span>
            <span className="type-caption text-muted-foreground tabular-nums">{`${t('history.sessions', { count: sessions })} · ${t('history.records', { count: records })}`}</span>
          </div>
          <div className="flex shrink-0">
            <Button variant="ghost" size="icon" className="rounded-pill" data-repeat="month-previous" aria-label={t('history.previousMonth', { month: name(shiftMonth(month, -1)) })} disabled={month <= first} onClick={() => go(shiftMonth(month, -1))}>
              <Icon name="mbrapa" size={20} />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-pill" data-repeat="month-next" aria-label={t('history.nextMonth', { month: name(shiftMonth(month, 1)) })} disabled={month >= current} onClick={() => go(shiftMonth(month, 1))}>
              <Icon name="hap" size={20} />
            </Button>
          </div>
        </div>
        <div role="img" aria-label={`${capitalize(name(month), lang)}: ${spoken}`} className="flex flex-col gap-1.5 pr-2">
          <div className="flex h-8 items-end gap-[3px]">
            {marks.map((mark) => (
              <span
                key={mark.date}
                className={cn(
                  'min-w-0 flex-1 rounded-[3px]',
                  mark.kind === 'session' && 'h-7 bg-ember',
                  mark.kind === 'rest' && 'h-2 bg-subtle',
                  mark.kind === 'pause' && 'h-4 bg-muted-foreground/50',
                  mark.kind === 'future' && 'h-2 border border-subtle',
                  mark.today && 'outline-2 outline-offset-2 outline-foreground',
                )}
              />
            ))}
          </div>
          <div aria-hidden className="flex gap-[3px]">
            {marks.map((mark) => (
              <span key={mark.date} className={cn('min-w-0 flex-1 overflow-visible text-xs whitespace-nowrap tabular-nums', mark.today ? 'font-bold text-foreground' : 'text-muted-foreground')}>
                {mark.weekStart ? fmt.number(mark.day) : ''}
              </span>
            ))}
          </div>
        </div>
        <div aria-hidden className="flex flex-wrap gap-x-3.5 gap-y-1 pr-2 text-[13px] leading-[1.35] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-2 rounded-[2px] bg-ember" />
            {t('history.legend.session')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-2 rounded-[2px] bg-subtle" />
            {t('history.legend.rest')}
          </span>
          {paused > 0 ? (
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-2 rounded-[2px] bg-muted-foreground/50" />
              {t('pause.title')}
            </span>
          ) : null}
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-2 rounded-[2px] bg-ember outline-2 outline-offset-1 outline-foreground" />
            {t('history.legend.today')}
          </span>
          <span>{t(`history.weekStart.${overview.weekStart}` as 'history.weekStart.0')}</span>
        </div>
      </section>
      {months ? <MonthsSheet first={first} current={current} selected={month} counts={counts} onPick={pick} onClose={() => void closeMonths()} /> : null}
    </>
  )
}

function WeekSection({ week, today, activeProgram }: { week: HistoryWeek; today: string; activeProgram: string | null }) {
  const { t } = useI18n()
  const id = useId()
  const label = weekLabel(t, week, week.template)
  // Java e një viti tjetër e thotë vitin (V263c).
  const year = week.sessions[0].date.slice(0, 4)
  const title = [week.programName && week.programName !== activeProgram ? programName(t, week.programName, week.template) : null, label, year !== today.slice(0, 4) ? year : null]
    .filter(Boolean)
    .join(' · ')
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3 pb-0.5">
        <h2 id={id} className="type-label text-muted-foreground">
          {title}
        </h2>
        {week.days > 0 ? <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{t('history.weekDone', { done: week.done, total: week.days })}</span> : null}
      </div>
      <ul className="flex flex-col border-t border-border">
        {week.sessions.map((session) => (
          <li key={session.id} className="border-b border-border last:border-b-0">
            <SessionLink session={session} today={today} />
          </li>
        ))}
        {week.cardio.length ? <CardioRows entries={week.cardio} today={today} /> : null}
      </ul>
    </section>
  )
}

/** Një javë kalendarike jashtë programit: stërvitjet e lira (V231) dhe kardio (V112). */
function LooseWeekSection({ week, today }: { week: LooseWeek; today: string }) {
  const { t, fmt } = useI18n()
  const id = useId()
  const date = fmt.date(dayDate(week.monday), { weekday: false, year: week.monday.slice(0, 4) !== today.slice(0, 4) })
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2 id={id} className="pb-0.5 type-label text-muted-foreground">
        {t(week.sessions.length ? 'free.history.week' : 'cardio.history.week', { date })}
      </h2>
      <ul className="flex flex-col border-t border-border">
        {week.sessions.map((session) => (
          <li key={session.id} className="border-b border-border last:border-b-0">
            <SessionLink session={session} today={today} />
          </li>
        ))}
        <CardioRows entries={week.entries} today={today} />
      </ul>
    </section>
  )
}

/** Pauza (V233) si ditë gri me emër: arsyeja, datat dhe sa ditë zgjati. */
function PauseSection({ pause, today }: { pause: PastPause; today: string }) {
  const { t, fmt } = useI18n()
  const day = (date: string) => dayText(fmt, date, today)
  const range = pause.open ? t('pause.history.sinceOpen', { from: day(pause.from) }) : pause.from === pause.to ? day(pause.from) : t('pause.history.range', { from: day(pause.from), to: day(pause.to) })
  return (
    <section aria-label={t('pause.title')} className="flex min-h-12 items-center gap-3 border-y border-border py-2 text-muted-foreground">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-surface-2">
        <Icon name="pauze" size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body">{pause.reason === 'other' ? t('pause.title') : t('pause.history', { reason: t(`pause.reason.${pause.reason}`) })}</span>
        <span className="type-caption tabular-nums">{range}</span>
      </span>
      <span className="shrink-0 type-caption tabular-nums">{t('pause.history.days', { count: pause.days })}</span>
    </section>
  )
}

/** Rreshta të qetë, pa lidhje: "Ecje · 30 min · 2,4 km" me datën poshtë. */
function CardioRows({ entries, today }: { entries: CardioEntry[]; today: string }) {
  const i18n = useI18n()
  const { fmt } = i18n
  return (
    <>
      {entries.map((entry) => (
        <li key={entry.id} className="flex min-h-12 flex-col justify-center border-b border-border py-2 last:border-b-0">
          <span className="type-body tabular-nums">{cardioLine(i18n, entry)}</span>
          <span className="type-caption text-muted-foreground">{fmt.date(dayDate(entry.date), { year: entry.date.slice(0, 4) !== today.slice(0, 4) })}</span>
        </li>
      ))}
    </>
  )
}

/** "Më e lehtë" (V50): dita u stërvit me "Seanca më e lehtë". */
function LighterTag() {
  const { t } = useI18n()
  return <span className="ml-2 rounded-pill border border-surface-border px-2 py-px align-middle type-caption font-normal text-muted-foreground">{t('lighter.history')}</span>
}

/** `found`: ushtrimet që gjeti kërkimi, me setin më të mirë të asaj dite (V263b). */
function SessionLink({ session, today, found = [] }: { session: HistorySession; today: string; found?: string[] }) {
  const { t, fmt, lang } = useI18n()
  const weightUnit = useWeightUnit()
  const date = sessionDateText(t, fmt, lang, session.date, today)
  const name = programDayNameInSentence(t, session.dayName, session.template, lang)
  const shownName = dayNameText(t, session.dayName, session.template)
  const lines = session.records.map((record) => t('history.recordLine', { name: record.name, value: formatWeight(fmt, record.e1rmKg, weightUnit, { minDigits: 1, maxDigits: 1 }) }))
  const spoken = [
    date,
    session.dayNumber ? t('history.workout', { n: session.dayNumber }) : null,
    name || null,
    session.minutes === null ? null : spokenDuration(t, session.minutes),
    t('history.setsCount', { count: session.workSets }),
    session.lighter ? t('lighter.history') : null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Link
      to={`/progresi/historiku/${session.id}`}
      aria-label={[spoken, ...found, ...lines].join('. ')}
      className="flex min-h-[62px] items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-mark font-display text-lg font-bold tabular-nums">
        {session.free ? <Icon name="muskujt" size={20} /> : (session.dayNumber ?? '–')}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 type-body-strong wrap-anywhere">
            {shownName || t('history.workout', { n: session.dayNumber ?? 1 })}
            {session.lighter ? <LighterTag /> : null}
          </span>
          {session.minutes === null ? null : <span className="shrink-0 type-caption text-muted-foreground tabular-nums">{durationText(t, session.minutes)}</span>}
        </span>
        <span className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 type-caption text-muted-foreground">{date}</span>
          <span className="shrink-0 type-caption text-muted-foreground tabular-nums">{t('history.setsCount', { count: session.workSets })}</span>
        </span>
        {found.map((line) => (
          <span key={line} className="mt-0.5 text-sm leading-[1.35] wrap-anywhere tabular-nums">
            {line}
          </span>
        ))}
        {lines.map((line) => (
          <span key={line} className="mt-0.5 flex items-center gap-1.5 text-sm leading-[1.35] font-semibold">
            <Icon name="kupa" size={16} className="text-ember-text" />
            {line}
          </span>
        ))}
      </span>
      <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}

// ---------------------------------------------------------------------------------------------
// Seanca e kaluar.

export function PastSessionPage() {
  const { sessionId = '' } = useParams()
  const { t } = useI18n()
  const session = useLocalQuery(() => pastSession(store, sessionId), [sessionId])
  // Adresa e tanishme për veprimet që mbarojnë më vonë; null kur faqja është lënë. Rri këtu, sepse pamja poshtë zhduket
  // bashkë me stërvitjen e fshirë.
  const location = useLocation()
  const here = useRef<Location | null>(location)
  useLayoutEffect(() => {
    here.current = location
    return () => {
      here.current = null
    }
  }, [location])
  if (session === undefined) {
    return (
      <div className="flex flex-col gap-3">
        <BackHeader title={t('history.title')} back={t('history.backToHistory')} fallback="/progresi/historiku" />
        <div aria-hidden className="h-40 rounded-lg bg-surface" />
      </div>
    )
  }
  if (session === null) {
    return (
      <div className="flex flex-col gap-3">
        <BackHeader title={t('history.title')} back={t('history.backToHistory')} fallback="/progresi/historiku" />
        <p className="type-body text-muted-foreground">{t('history.notFound')}</p>
      </div>
    )
  }
  return <PastSessionView session={session} here={here} />
}

function PastSessionView({ session, here }: { session: PastSession; here: RefObject<Location | null> }) {
  const { t, fmt, lang } = useI18n()
  const weightUnit = useWeightUnit()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const editing = params.get('ndrysho') === '1'
  const openSetId = params.get('seti')
  const exercisesId = useId()

  const name = programDayNameInSentence(t, session.dayName, session.template, lang)
  const label = weekLabel(t, session, session.template)
  // V145 (22): emri si kudo tjetër ("Stërvitja 1: gjoks, triceps, pulpa"), jo tema e ditës.
  const title = session.free ? dayNameText(t, session.dayName, null) : session.dayNumber && name ? t('history.sessionTitle', { n: session.dayNumber, name }) : t('history.workout', { n: session.dayNumber ?? 1 })
  // E lira (V231) s'ka javë programi; kur edhe emri i saj është "Stërvitje e lirë", rreshti nuk e përsërit.
  const planLine = !session.free ? label : title === t('free.title') ? null : t('free.title')
  const duration = session.minutes === null ? null : durationParts(t, session.minutes)

  // Ushtrimi me rekordin më të madh hapet si kartë "Rekord i ri" (një në ekran); të tjerët me radhë.
  const featured = session.exercises
    .filter((exercise) => exercise.record)
    .reduce<PastExercise | null>((top, exercise) => (top && comparable(top) >= comparable(exercise) ? top : exercise), null)
  const others = session.exercises.filter((exercise) => exercise !== featured)

  const openSet = openSetId ? session.exercises.flatMap((exercise) => exercise.sets.map((set) => ({ exercise, set }))).find((entry) => entry.set.id === openSetId) : undefined
  // Mënyra e ndryshimit dhe fleta hyjnë në histori, që butoni mbrapa i Android-it t'i mbyllë një nga një;
  // "Mbaro" dhe "Mbyll" kthehen mbrapa, përveç kur faqja u hap drejt me parametrin. `depth` numëron ato hyrje, që pas
  // "Fshi stërvitjen" të kthehesh nga erdhe.
  const entry = location.state as { depth?: number; direct?: boolean } | null
  const depth = entry?.depth ?? 0
  const direct = entry?.direct ?? location.key === 'default'
  const child = { state: { depth: depth + 1, direct } }
  const closeSheet = () => (location.key === 'default' ? setParams({ ndrysho: '1' }, { replace: true }) : navigate(-1))
  const toggleEditing = () => {
    if (!editing) setParams({ ndrysho: '1' }, child)
    else if (location.key === 'default') setParams({}, { replace: true })
    else navigate(-1)
  }
  const pick = (set: PastSet) => setParams({ ndrysho: '1', seti: set.id }, child)
  // "Shto set" (V241d): vetëm te një stërvitje e mbyllur, me vlerat e setit të fundit të ushtrimit.
  const add = session.completed ? (exercise: PastExercise) => setParams({ ndrysho: '1', shto: exercise.exerciseId }, child) : undefined
  const growing = session.completed ? session.exercises.find((exercise) => exercise.exerciseId === params.get('shto')) : undefined

  /** A është adresa ende ajo e fletës nga u prek fshirja. */
  const sheetOpen = () => {
    const search = new URLSearchParams(here.current?.search)
    return search.has('fshi') || search.has('seti')
  }
  // "Fshi stërvitjen" (V222): çfarë thotë pyetja dhe çfarë ndodh pas saj.
  const deleteLines = [t('history.delete.sets', { count: session.workSets }), ...(session.reopens ? [t('history.delete.reopens')] : [])]
  const removeSession = async () => {
    const undo = await deleteSession(store, session.id)
    undoNotice.show(t('history.delete.sessionDone'), undo)
    // "Mbrapa" gjatë fshirjes: thellësia e vjetër do të nxirrte një hap tepër larg.
    if (!here.current) return
    if (direct || !sheetOpen()) navigate('/progresi/historiku', { replace: true })
    else navigate(-(depth + 1))
  }
  const onlySet = session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0) === 1
  const deleteChoice = (set: PastSet): DeleteChoice | undefined => {
    if (!session.completed) return undefined
    if (onlySet) return { label: t('history.delete.session'), lines: deleteLines, confirm: t('history.delete.sessionYes'), onConfirm: removeSession }
    return {
      label: t('history.delete.set'),
      lines: [t('history.delete.setText', { n: set.setNumber })],
      confirm: t('history.delete.setYes'),
      onConfirm: async () => {
        const undo = await deleteSet(store, set.id)
        undoNotice.show(t('history.delete.setDone'), undo)
        if (sheetOpen()) closeSheet()
      },
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <BackHeader title={title} back={t('history.backToHistory')} fallback="/progresi/historiku" />
      <div className="-mt-2 flex flex-wrap items-center justify-between gap-x-2">
        <div className="flex min-w-0 flex-col gap-px">
          <span className="type-body-strong">{capitalize(fmt.date(dayDate(session.date), { year: true }), lang)}</span>
          <span className="type-caption text-muted-foreground">
            {planLine}
            {session.lighter ? <LighterTag /> : null}
          </span>
        </div>
        {session.free && session.completed ? <WorkoutName session={session} /> : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Tile
          label={t('history.duration')}
          value={duration?.value ?? '–'}
          unit={duration?.unit}
          spoken={session.minutes === null ? t('history.noDuration') : t('history.durationSpoken', { duration: spokenDuration(t, session.minutes) })}
        />
        <Tile label={t('history.workSets')} value={fmt.number(session.workSets)} spoken={t('history.workSetsSpoken', { count: session.workSets })} />
        <Tile label={t('history.recordsTile')} value={fmt.number(session.recordsCount)} spoken={t('history.records', { count: session.recordsCount })} />
      </div>

      <div className="flex flex-col gap-2">
        <Button variant="outline" size="lg" className="w-full" onClick={toggleEditing} aria-describedby={`${exercisesId}-hint`}>
          {editing ? <Icon name="zgjedhur" size={20} /> : <Icon name="edito" size={20} />}
          {editing ? t('history.editDone') : t('history.editSet')}
        </Button>
        <p id={`${exercisesId}-hint`} className="type-caption text-muted-foreground">
          {t(editing ? (add ? 'extra.past.pick' : 'history.editPick') : add ? 'extra.past.hint' : 'history.editHint')}
        </p>
      </div>

      <HeartSummaryLine sessionId={session.id} />

      {session.volume.length > 0 ? <VolumeCard session={session} /> : null}

      <section aria-labelledby={exercisesId} className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={exercisesId} className="shrink-0 type-label text-muted-foreground">
            {t('history.exercises', { count: session.exercises.length })}
          </h2>
          <span className="min-w-0 text-right text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{summaryText(t, fmt, lang, session.summary)}</span>
        </div>
        {featured ? <RecordCard exercise={featured} editing={editing} onPick={pick} onAdd={add} /> : null}
        <ul aria-label={featured ? t('history.otherExercises') : undefined} className={cn('flex flex-col', editing && 'gap-2')}>
          {others.map((exercise) =>
            editing ? (
              <li key={exercise.exerciseId} className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg px-3.5 pt-3 pb-1.5')}>
                <ExerciseHeader exercise={exercise} />
                <SetList exercise={exercise} editing onPick={pick} divider="border-border" />
                <AddSetButton exercise={exercise} onAdd={add} />
              </li>
            ) : (
              <ExerciseRow key={exercise.exerciseId} exercise={exercise} />
            ),
          )}
        </ul>
      </section>

      {openSet ? (
        <EditSetSheet
          key={openSet.set.id}
          set={{ ...openSet.set, record: openSet.set.record !== null }}
          description={`${openSet.exercise.name} · ${capitalize(fmt.date(dayDate(session.date)), lang)}`}
          step={weightStep(openSet.exercise.equipment, weightUnit, session.weightSteps)}
          showRir={openSet.set.rir !== null || (openSet.exercise.target?.kind === 'reps' && openSet.exercise.target.rir !== undefined)}
          history={session.history}
          remove={deleteChoice(openSet.set)}
          onClose={closeSheet}
        />
      ) : null}

      {growing ? (
        <AddSetSheet
          key={growing.exerciseId}
          sessionId={session.id}
          exercise={growing}
          history={session.history}
          description={`${growing.name} · ${capitalize(fmt.date(dayDate(session.date)), lang)}`}
          step={weightStep(growing.equipment, weightUnit, session.weightSteps)}
          onClose={closeSheet}
        />
      ) : null}

      {session.completed && !editing ? (
        <Button variant="ghost" size="lg" className="mt-4 w-full text-danger" onClick={() => setParams({ fshi: '1' }, child)}>
          {t('history.delete.session')}
        </Button>
      ) : null}
      {params.get('fshi') === '1' && session.completed ? (
        <DeleteSheet
          title={t('history.delete.session')}
          lines={deleteLines}
          confirm={t('history.delete.sessionYes')}
          onConfirm={removeSession}
          onClose={() => (location.key === 'default' ? setParams({}, { replace: true }) : navigate(-1))}
        />
      ) : null}
    </div>
  )
}

/** Sa peshon rekordi për kartën: pa më të mirë para seancës, "shtesa" s'krahasohet me të tjerat. */
const comparable = (exercise: PastExercise) => (exercise.record!.previousBestKg > 0 ? exercise.record!.gainKg : 0)

/** Pllaka e numrit: etiketa sipër, numri 36 px me njësinë e vogël anash. */
function Tile({ label, value, unit, spoken }: { label: string; value: string; unit?: string; spoken: string }) {
  return (
    <div role="group" aria-label={spoken} className={cn(surfaceClass, 'flex min-w-0 flex-col gap-0.5 rounded-lg p-3')}>
      <span aria-hidden className="break-words text-[13px] leading-[1.35] text-muted-foreground">
        {label}
      </span>
      <span aria-hidden className="flex flex-wrap items-baseline gap-x-1">
        <span className="font-display text-4xl leading-none font-extrabold whitespace-nowrap tabular-nums">{value}</span>
        {unit ? <span className="text-[13px] text-muted-foreground">{unit}</span> : null}
      </span>
    </div>
  )
}

function VolumeCard({ session }: { session: PastSession }) {
  const { t, fmt } = useI18n()
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-lg px-3.5 py-3')}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={id} className="type-title">
          {t('history.volume')}
        </h2>
        <span className="text-[13px] text-muted-foreground">{t('history.volumeRule')}</span>
      </div>
      <dl className="flex flex-wrap gap-2">
        {session.volume.slice(0, 4).map((entry) => (
          <div key={entry.groupId} className="flex min-w-min flex-1 basis-0 flex-col-reverse justify-end gap-0.5">
            <dt className="break-words text-[13px] leading-[1.3] text-muted-foreground">{muscleName(t, entry.groupId)}</dt>
            <dd className="font-display text-3xl leading-none font-extrabold tabular-nums">{fmt.number(entry.sets)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function E1rmValue({ value, size }: { value: number | null; size: 'l' | 'm' }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  if (value === null) return <span className="shrink-0 type-caption text-muted-foreground">{t('history.noE1rm')}</span>
  return (
    <span className="flex shrink-0 flex-col items-end">
      <span className={size === 'l' ? 'type-display-s tabular-nums' : 'font-display text-[22px] leading-none font-bold tabular-nums'}>{kg1(fmt, value)}</span>
      <span className="flex items-center text-xs text-muted-foreground">
        {t('history.e1rmKg', { unit: weightUnit })}
        {size === 'l' ? <TermHint term="e1rm" className="-my-2.5" /> : null}
      </span>
    </span>
  )
}

function ExerciseHeader({ exercise }: { exercise: PastExercise }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-3">
      <ExercisePhoto libraryId={exercise.libraryId} size="square" ground="card" />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <h3 className="min-w-0 break-words type-body-strong">{exercise.name}</h3>
        {exercise.record ? <Icon name="kupa" size={16} label={t('history.record')} className="text-ember-text" /> : null}
      </span>
      <E1rmValue value={exercise.bestE1rmKg} size="m" />
    </div>
  )
}

/** Rreshti i ushtrimit: emri, "50 kg · 12, 11, 10 + 3" dhe e1RM-ja më e mirë e seancës. */
function ExerciseRow({ exercise }: { exercise: PastExercise }) {
  const { t, fmt } = useI18n()
  const { weight, reps } = setsSummary(fmt, exercise.sets)
  return (
    <li className="flex min-h-row items-center gap-3 border-b border-border py-1.5 last:border-b-0">
      <ExercisePhoto libraryId={exercise.libraryId} size="square" />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 break-words type-body-strong">{exercise.name}</span>
          {exercise.record ? <Icon name="kupa" size={16} label={t('history.record')} className="text-ember-text" /> : null}
        </span>
        <span className="type-body tabular-nums">
          {weight ? <span className="font-semibold">{weight}</span> : null}
          <span className="text-muted-foreground">{weight ? ` · ${reps}` : reps}</span>
        </span>
      </span>
      <E1rmValue value={exercise.bestE1rmKg} size="m" />
    </li>
  )
}

/** Karta "Rekord i ri" (bordi): ushtrimi me setet, e1RM e çdo seti dhe shtesa që nga më i miri i mëparshëm. */
function RecordCard({ exercise, editing, onPick, onAdd }: { exercise: PastExercise; editing: boolean; onPick: (set: PastSet) => void; onAdd?: (exercise: PastExercise) => void }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const id = useId()
  const record = exercise.record!
  const previous = record.previous
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5 rounded-lg border border-insight-border bg-insight px-3.5 pt-3 pb-2">
      <div className="flex items-center gap-3">
        <ExercisePhoto libraryId={exercise.libraryId} size="square" ground="card" className="size-12" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 text-[13px] leading-[1.35] font-bold text-ember-text">
            <Icon name="kupa" size={16} />
            {t('history.newRecord')}
          </span>
          <h3 id={id} className="type-title">
            {exercise.name}
          </h3>
        </span>
        <E1rmValue value={exercise.bestE1rmKg} size="l" />
      </div>
      <SetList exercise={exercise} editing={editing} onPick={onPick} divider="border-insight-border" />
      {editing ? <AddSetButton exercise={exercise} onAdd={onAdd} /> : null}
      {previous && record.previousBestKg > 0 ? (
        <p className="border-t border-insight-border pt-1.5 text-sm leading-[1.4] tabular-nums">
          <span className="font-semibold text-data">{`+${formatWeight(fmt, record.gainKg, weightUnit, { minDigits: 1, maxDigits: 1 })}`}</span>{' '}
          <span className="text-muted-foreground">
            {t(previous.blockName ? 'history.recordFrom' : 'free.recordFrom', {
              previous: kg1(fmt, record.previousBestKg),
              label: previous.blockName ? weekLabel(t, previous, previous.template ?? null) : dayText(fmt, localDay(previous.loggedAt), localDate(store.now())),
              set: previous.rir === null ? setText(fmt, { ...previous, seconds: null }) : t('history.setWithRir', { set: setText(fmt, { ...previous, seconds: null }), rir: previous.rir }),
            })}
          </span>
        </p>
      ) : null}
    </section>
  )
}

function SetList({ exercise, editing, onPick, divider }: { exercise: PastExercise; editing: boolean; onPick: (set: PastSet) => void; divider: string }) {
  const { t, fmt } = useI18n()
  return (
    <ol aria-label={exercise.name} className="flex flex-col">
      {exercise.sets.map((set) => {
        const row = <SetRow exercise={exercise} set={set} editing={editing} />
        const editable = editing && (set.reps !== null || set.seconds !== null)
        return (
          <li key={set.id} className={cn('border-t', divider)}>
            {editable ? (
              <button
                type="button"
                onClick={() => onPick(set)}
                aria-label={t('history.editSetLabel', { n: set.setNumber, exercise: exercise.name, value: setText(fmt, set) })}
                className="w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
              >
                {row}
              </button>
            ) : (
              row
            )}
          </li>
        )
      })}
    </ol>
  )
}

function SetRow({ exercise, set, editing }: { exercise: PastExercise; set: PastSet; editing: boolean }) {
  const { t, fmt } = useI18n()
  const extra = segmentsText(fmt, set)
  const note = set.segments.length
    ? set.technique === 'rest_pause'
      ? t('history.segments.rest_pause', { sets: set.segments.map((segment) => setText(fmt, { weightKg: segment.weightKg ?? set.weightKg, reps: segment.reps, seconds: null })).join(', '), seconds: exercise.technique?.type === 'rest_pause' ? (exercise.technique.restSeconds ?? 15) : 15 })
      : t(set.technique === 'drop_set' ? 'history.segments.drop_set' : 'history.segments.other', {
          sets: set.segments.map((segment) => setText(fmt, { weightKg: segment.weightKg ?? set.weightKg, reps: segment.reps, seconds: null })).join(', '),
        })
    : null
  return (
    <div className={cn('grid min-h-touch items-center gap-x-2 gap-y-0.5', note && 'py-1.5', editing ? 'grid-cols-[56px_minmax(0,1fr)_auto_20px]' : 'grid-cols-[56px_minmax(0,1fr)_auto]')}>
      <span className="type-caption text-muted-foreground">{t('history.setN', { n: set.setNumber })}</span>
      <span className={cn('font-display text-2xl leading-none tabular-nums', set.record ? 'font-extrabold' : 'font-bold')}>
        {setText(fmt, set)}
        {extra ? <span className="text-muted-foreground"> {extra}</span> : null}
      </span>
      {set.record ? (
        <span className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-bold text-ember-text">{t('history.record')}</span>
          <span className="font-display text-[22px] leading-none font-extrabold tabular-nums">{kg1(fmt, set.e1rmKg!)}</span>
        </span>
      ) : (
        <span className="font-display text-[22px] leading-none font-bold text-muted-foreground tabular-nums">{set.e1rmKg === null ? '' : kg1(fmt, set.e1rmKg)}</span>
      )}
      {editing ? set.reps === null && set.seconds === null ? <span /> : <Icon name="edito" size={18} className="text-muted-foreground" /> : null}
      {note ? <span className={cn('type-caption text-muted-foreground', editing ? 'col-span-3 col-start-2' : 'col-span-2 col-start-2')}>{note}</span> : null}
    </div>
  )
}
