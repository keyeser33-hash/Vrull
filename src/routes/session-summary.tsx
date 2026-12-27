import { useEffect } from 'react'
import { pageFoot } from '@/lib/page-foot'
import { formatWeight, formatWeightNumber, useWeightUnit } from '@/lib/weight-unit'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ListRow } from '@/components/ui/list-row'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { StatTile } from '@/components/ui/stat-tile'
import { surfaceClass } from '@/components/ui/surface'
import { loadLevel, WEEKLY_TARGET } from '@/body/body-map'
import { SessionMusclesCard } from '@/components/body/session-muscles-card'
import { type AchievementKey, sessionAchievements, type SessionAchievements } from '@/data/achievements'
import { store, useLocalQuery } from '@/data/app-data'
import { type CoachNote, sessionCoachNote } from '@/data/coach-note'
import { type ClosedStage, closedStage } from '@/data/programme-map'
import { type CloseWeek, sessionCloseWeek } from '@/data/session-close'
import { lightWeekSessions } from '@/data/light-week'
import { sessionStretch } from '@/data/stretching'
import { sessionSummary, type SessionSummary } from '@/data/training'
import { muscleName, programBlockName, programDayName, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { isTiredDay } from '@/lib/day-mode'
import { localDate, shiftDate } from '@/lib/calendar'
import { cardioDateAt } from '@/data/cardio'
import { HeartSummaryLine } from '@/watch/heart-line'
import { SESSION_MEDALS, sessionMedal } from '@/progress/achievements'
import { achievementName } from './achievement-format'
import { AchievementBadge } from './achievement-parts'
import { CardioSheetHost } from './cardio-sheet'
import { ReachedGoals } from './exercise-goal'
import { PostWorkoutMeal } from './post-workout-meal'
import { dotted } from './programme-format'
import { rangeText, spokenDuration } from './session-format'
import { weekRangeText } from './week-format'
import { mondayOf } from '@/progress/weekly-goals'
import { useWeightRecordText } from './session-weight-record'
import { recordPulse, useRecordBurst } from './session-motion'
import { CARDIO_DATE_PARAM, CARDIO_SHEET, useOpenSheet } from './sheet-params'

// Mbyllja e seancës (V2-E1-07; bordi "Mbyll"): stërvitja, rekordi më i madh me shkëndijat e prushit
// (600 ms, një herë; me "lëvizje të reduktuar" vetëm zbehje), kohëzgjatja, setet e punës, volumi i
// javës për grupin kryesor dhe rekordet e tjera. "Ndaj kartën" vjen me miqtë (Etapa 4). Pas tyre (V43,
// bordi "Mbyllja · java dhe rekordet"): java me stërvitjet kundrejt qëllimit, stërvitja e radhës, ushqimi
// dhe uji, dhe "Arritje e re" ose arritja më e afërt; hapja e mbylljes jep arritjet (`sessionAchievements`).
// Vala 14: medalja e seancave në krye kur kjo seancë e fitoi (V159) dhe shënimi i trajnerit pas pllakave (V158).

export function SessionSummaryPage() {
  const { sessionId = '' } = useParams()
  const summary = useLocalQuery(() => sessionSummary(store, sessionId), [sessionId])
  if (summary === undefined) return <div className="min-h-dvh bg-background" />
  if (!summary) return <Navigate to="/" replace />
  if (summary.status === 'in_progress') return <Navigate to="/seanca" replace />
  if (summary.addedAfter) return <Navigate to={`/progresi/historiku/${summary.id}`} replace />
  return <SummaryView summary={summary} />
}

const pad = (value: number) => String(value).padStart(2, '0')

function SummaryView({ summary }: { summary: SessionSummary }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const navigate = useNavigate()
  const week = useLocalQuery(() => sessionCloseWeek(store, summary.id), [summary.id])
  const achievements = useLocalQuery(() => sessionAchievements(store, summary.id), [summary.id])
  const coach = useLocalQuery(() => sessionCoachNote(store, summary.id), [summary.id])
  const stage = useLocalQuery(() => closedStage(store, summary.id), [summary.id])
  // Seanca e javës së lehtë quhet si e tillë, dhe volumi i saj nuk gjykohet (V261d, V244).
  const light = useLocalQuery(async () => (await lightWeekSessions(store)).has(summary.id), [summary.id])
  // Java e vetë stërvitjes (V267e): e shënuar pas faktit për një ditë të shkuar, nuk numërohet "e sotmja" as me radhë.
  const day = summary.endedAt ? localDate(new Date(summary.endedAt)) : null
  const today = localDate(store.now())
  const monday = day && mondayOf(day)
  // Java e një viti tjetër thuhet me vit (V263c).
  const otherYear = !!monday && [monday, shiftDate(monday, 6)].some((date) => date.slice(0, 4) !== today.slice(0, 4))
  const otherWeek = monday && monday !== mondayOf(today) ? weekRangeText({ fmt }, monday, { year: otherYear }) : null
  const loggedEarlier = !!day && day < today && summary.startedAt === summary.endedAt
  // Brenda së njëjtës javë numri rendor dhe medalja mbeten; fshihet vetëm "e para".
  const uncounted = loggedEarlier && (!!otherWeek || summary.ordinal === 1)
  const heading = !uncounted ? t('session.summary.ordinal', { count: summary.ordinal }) : otherWeek && t('session.summary.otherWeek', { range: otherWeek })
  const medal = uncounted ? null : closeMedal(summary.ordinal, achievements)
  const [top, ...others] = summary.records
  const weightRecordText = useWeightRecordText()
  // Stërvitja e lirë (V231f): pa javë dhe pa numër dite, me emrin nga muskujt.
  const label = summary.free ? t('free.title') : t('session.summary.workoutLabel', { label: programWeekLabel(t, summary, summary.template), day: String(summary.dayNumber) })
  const seconds = summary.durationSeconds
  // Rreshti poshtë pllakave (V169b): ndryshimi i volumit kundrejt të njëjtit plan, me emrin e javës kur s'është
  // hera e fundit; pa të njëjtin plan thuhet "me këto përsëritje", pa minus.
  const volumeDelta = () => {
    const load = summary.load
    if (!load || load.deltaKg === null) return t(load?.hasHistory ? 'phase.volume.first' : 'session.summary.volumeFirst')
    const delta = load.deltaKg
    const week = load.week ? programWeekLabel(t, load.week, summary.template) : null
    if (delta === 0) return week ? t('phase.volume.same', { week }) : t('session.summary.volumeSame')
    const amount = formatWeight(fmt, Math.abs(delta), weightUnit, { maxDigits: 0 })
    if (week) return t(delta > 0 ? 'phase.volume.more' : 'phase.volume.less', { amount, week })
    return t(delta > 0 ? 'session.summary.volumeMore' : 'session.summary.volumeLess', { amount })
  }
  // Pllaka ka gjithë volumin; me punë shtesë (V241) krahasimi thotë që është vetëm i planit.
  const volumeLine = () => [volumeDelta(), summary.load?.planOnly ? t('extra.volume.plan') : null].filter(Boolean).join(' · ')
  const hours = seconds === null ? null : `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}`
  // Me tri pllaka "1:04 orë" nuk hyn në një të tretën e 390 px: ora mbetet "1:04", fjala e plotë është te `aria-label`.
  const duration =
    seconds === null || hours === null
      ? null
      : seconds >= 3600
        ? summary.load
          ? hours
          : t('session.summary.hours', { time: hours })
        : t('session.summary.minutes', { minutes: Math.max(1, Math.round(seconds / 60)) })

  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)]">
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <main className="flex flex-1 flex-col gap-4 px-4 pt-6 pb-4">
          <div className="flex flex-col gap-0.5">
            {heading ? <span className="type-label text-muted-foreground">{heading}</span> : null}
            <span className="type-caption text-muted-foreground">{dotted([label, light && t('lightweek.title')])}</span>
          </div>

          {medal ? <MedalHero medal={medal} earnedOn={summary.endedAt ? localDate(new Date(summary.endedAt)) : localDate(store.now())} dayName={programDayName(t, summary.dayName, summary.template)} heading={top ? 'h2' : 'h1'} /> : null}

          {top ? (
            <>
              <RecordHero record={top} />
              <Link to={`/progresi/rekordet/${top.exerciseId}/karta?seti=${top.setId}`} className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'self-center')}>
                <Icon name="ndaj" size={20} />
                {t('closing.record.title')}
              </Link>
            </>
          ) : medal ? null : (
            <div className="flex flex-col gap-1">
              <h1 className="type-display-l wrap-anywhere">{summary.free ? programDayName(t, summary.dayName, null) : t('session.summary.workout', { day: String(summary.dayNumber) })}</h1>
              {summary.free ? null : <p className="type-body text-muted-foreground">{programDayName(t, summary.dayName, summary.template)}</p>}
            </div>
          )}

          {/* Pllaka kalon në rresht tjetër kur numri i saj s'zë (shkrim i madh), në vend që të pritet. */}
          <div className="flex flex-wrap gap-2">
            {duration && seconds !== null ? (
              <StatTile className="min-w-fit flex-1" label={t('session.summary.duration')} value={duration} ariaLabel={t('session.summary.durationSpoken', { duration: spokenDuration(seconds, t) })} />
            ) : null}
            <StatTile className="min-w-fit flex-1" label={t('session.summary.workSets')} value={fmt.number(summary.workSets)} ariaLabel={t('session.summary.workSetsSpoken', { count: summary.workSets })} />
            {summary.load ? (
              <StatTile
                className="min-w-fit flex-1"
                dense
                label={t('session.summary.volume', { unit: weightUnit })}
                value={formatWeightNumber(fmt, summary.load.volumeKg, weightUnit, { maxDigits: 0 })}
                ariaLabel={t('session.summary.volumeSpoken', { volume: formatWeight(fmt, summary.load.volumeKg, weightUnit, { maxDigits: 0 }) })}
              />
            ) : null}
          </div>
          {summary.load && !summary.load.adapted && !summary.free ? <p className="type-caption text-muted-foreground tabular-nums">{volumeLine()}</p> : null}

          <SessionMusclesCard sessionId={summary.id} />

          {/* Synimi (V186c) dhe pjesa tjetër e mbylljes: ajo që ai priste vjen para fazës, trajnerit dhe arritjeve. */}
          <ReachedGoals sessionId={summary.id} />

          {/* Stërvitja që mbylli fazën ose programin (V184): pasqyra e saj, një herë, këtu. */}
          {stage ? <StageClosed stage={stage} /> : null}

          {coach ? <CoachNoteCard note={coach} /> : null}

          <HeartSummaryLine sessionId={summary.id} />

          {summary.volume ? <VolumeCard volume={summary.volume} light={!!light} range={otherWeek} /> : null}

          {others.length ? (
            <section aria-labelledby="other-records" className="flex flex-col gap-1">
              <h2 id="other-records" className="type-label text-muted-foreground">
                {t('session.summary.otherRecords')}
              </h2>
              <ul>
                {others.map((record) => (
                  <ListRow
                    key={record.exerciseId}
                    name={record.exerciseName}
                    detail={t('session.summary.otherRecord', {
                      e1rm: formatWeight(fmt, record.e1rmKg, weightUnit, { maxDigits: 1 }),
                      gain: formatWeight(fmt, record.gainKg, weightUnit, { maxDigits: 1 }),
                    })}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          {summary.weightRecords.length ? (
            <section aria-labelledby="weight-records" className="flex flex-col gap-1">
              <h2 id="weight-records" className="type-label text-muted-foreground">
                {t('session.summary.weights')}
              </h2>
              <ul>
                {summary.weightRecords.map((record) => (
                  <ListRow key={`${record.exerciseId}:${record.setNumber}`} name={record.exerciseName} detail={weightRecordText(record)} />
                ))}
              </ul>
            </section>
          ) : null}

          {/* Hapi i radhës (V78): vakti pas stërvitjes, vetëm për një seancë të mbyllur sot. */}
          {summary.endedAt && localDate(new Date(summary.endedAt)) === localDate(store.now()) ? <PostWorkoutMeal /> : null}

          {week ? <CloseWeekSection week={week} /> : null}
          {achievements ? <CloseAchievements achievements={achievements} /> : null}
        </main>
        {/* Ngjitur poshtë (V217): kartat që vijnë vonë vetëm e zgjasin faqen, "Mbaro" rri në vend. */}
        <div ref={pageFoot} className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">
          {/* Dy veprimet dytësore krah për krah. */}
          <div className="flex flex-wrap gap-2">
            <AddCardio summary={summary} />
            <StretchLink sessionId={summary.id} />
          </div>
          <Button variant="primary" size="xl" onClick={() => navigate('/', { replace: true })}>
            {t('session.summary.done')}
          </Button>
        </div>
      </div>
      {/* Jashtë rreshtit të ngjitur, që fleta të mos mbetet nën shtresën e tij. */}
      <CardioSheetHost />
    </div>
  )
}

function StageClosed({ stage }: { stage: ClosedStage }) {
  const { t } = useI18n()
  const programme = stage.kind === 'programme'
  return (
    <Link
      to={programme ? '/programi/rezultati' : `/programi/faza/${stage.blockId}`}
      className={cn(surfaceClass, 'flex min-h-row items-center gap-3 rounded-lg px-3.5 py-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <Icon name="rritje" size={24} className="shrink-0 text-ember-text" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body-strong">{programme ? t('stage.close.programme') : t('stage.close.phase', { phase: programBlockName(t, stage.name, stage.template) })}</span>
        <span className="type-caption text-muted-foreground">{t(programme ? 'stage.resultText' : 'stage.reviewText')}</span>
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}

const MEDAL_KEYS = Object.keys(SESSION_MEDALS) as (keyof typeof SESSION_MEDALS)[]

/**
 * Medalja e seancave që fitoi kjo seancë (V159): nga arritjet kur janë lexuar (e fundit nga 25, 50, 100,
 * 250); deri atëherë nga numri rendor i stërvitjes, që koka të mos lëvizë kur arritjet vijnë pas pak.
 */
function closeMedal(ordinal: number, achievements: SessionAchievements | undefined): { key: AchievementKey; count: number } | null {
  if (!achievements) {
    const key = MEDAL_KEYS.find((candidate) => SESSION_MEDALS[candidate] === ordinal)
    return key ? { key, count: ordinal } : null
  }
  const earned = achievements.earned.flatMap((entry) => {
    const count = sessionMedal(entry.key)
    return count === null ? [] : [{ key: entry.key, count }]
  })
  return earned.sort((a, b) => b.count - a.count)[0] ?? null
}

/** Medalja në krye (V159, si "Milestone" e Atoms dhe Nike Training Club): shenja e arritjeve me numrin, e mbushur me prush. */
function MedalHero({ medal, earnedOn, dayName, heading: Heading }: { medal: { key: AchievementKey; count: number }; earnedOn: string; dayName: string; heading: 'h1' | 'h2' }) {
  const { t } = useI18n()
  // E njëjta hyrje si numri i rekordit: 320 ms me kërcim; ditë e lodhur dhe lëvizje e reduktuar vetëm zbehje.
  const { number } = useRecordBurst<SVGSVGElement, HTMLSpanElement>()
  const badge = { key: medal.key, earnedOn, isNew: true, progress: { current: medal.count, target: medal.count } }
  return (
    <section aria-labelledby="close-medal" className="flex flex-col items-center gap-2 pt-1 text-center">
      <span ref={number} className="flex p-2">
        {/* Kthehet një herë me CSS (V232c): pamja e vetme 3D e këtij ekrani është trupi. */}
        <span className={cn('flex rounded-pill', !isTiredDay() && 'animate-medal-turn')}>
          <AchievementBadge achievement={badge} size="hero" filled />
        </span>
      </span>
      <Heading id="close-medal" className="type-display-s">
        {t('achievements.close.medal', { count: medal.count })}
      </Heading>
      <p className="type-body wrap-anywhere text-muted-foreground">{dayName}</p>
    </section>
  )
}

/**
 * Shënimi i trajnerit (V158; si "Athlete Intelligence" e Strava dhe shënimi i Fitbit, por nga rregullat e
 * programit): përparimi më i madh kundrejt herës së kaluar dhe pesha e herës tjetër të kësaj dite.
 */
function CoachNoteCard({ note }: { note: CoachNote }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  // Lb mbeten me një shifër, si kudo (V267b); diskat e kg kanë dy.
  const weight = (kg: number) => formatWeight(fmt, kg, weightUnit, weightUnit === 'lb' ? undefined : { maxDigits: 2 })
  const progress = (() => {
    const entry = note.progress
    if (!entry) return null
    // Java e referencës kur s'është hera e fundit (V169a).
    const week = entry.reference ? programWeekLabel(t, entry.reference, entry.reference.template ?? null) : null
    switch (entry.kind) {
      case 'weight':
        if (week) return t('phase.coach.weight', { exercise: entry.exerciseName ?? '', kg: weight(entry.deltaKg), week })
        return t('coach.weight', { exercise: entry.exerciseName ?? '', amount: weight(entry.deltaKg) })
      case 'reps':
        return t('coach.reps', { exercise: entry.exerciseName ?? '', count: entry.deltaReps, weight: weight(entry.weightKg) })
      case 'e1rm':
        if (week) return t('phase.coach.e1rm', { exercise: entry.exerciseName ?? '', kg: formatWeight(fmt, entry.deltaKg, weightUnit, { maxDigits: 1 }), week })
        return t('coach.e1rm', { exercise: entry.exerciseName ?? '', amount: formatWeight(fmt, entry.deltaKg, weightUnit, { maxDigits: 1 }) })
      case 'held':
        return week ? t('phase.coach.held', { week }) : t('coach.held')
      case 'lighter':
        return week ? t('phase.coach.lighter', { week }) : t('coach.lighter')
    }
  })()
  const next = note.next
  const range = next && !(next.target.kind === 'reps' && next.target.min === 0 && next.target.max === null) ? rangeText(next.target, fmt) : null
  return (
    <section aria-labelledby="coach-note" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-3.5')}>
      <h2 id="coach-note" className="type-title">
        {t('coach.title')}
      </h2>
      {progress ? <p className="type-body-strong tabular-nums">{progress}</p> : null}
      {next ? (
        <p className="type-body text-muted-foreground tabular-nums">
          {t(next.light ? 'lightweek.next' : 'coach.next', { exercise: next.exerciseName, load: range ? `${weight(next.weightKg)} × ${range}` : weight(next.weightKg) })}
        </p>
      ) : null}
    </section>
  )
}

/** "Shto kardio" (V112): veprim dytësor; data është dita e ushqimit e mbylljes së seancës. */
function AddCardio({ summary }: { summary: SessionSummary }) {
  const { t } = useI18n()
  const open = useOpenSheet()
  const endedAt = summary.endedAt
  const date = useLocalQuery(() => cardioDateAt(store, endedAt ? new Date(endedAt) : store.now()), [endedAt])
  return (
    <Button variant="secondary" size="lg" className="flex-auto px-3 text-lg" disabled={!date} onClick={() => date && open(CARDIO_SHEET, { [CARDIO_DATE_PARAM]: date })}>
      {t('cardio.add')}
    </Button>
  )
}

/** Shtrirja për muskujt e seancës (V191), vetëm ditën që u mbyll; pasi u bë, butoni thotë sa dhe e hap prapë. */
function StretchLink({ sessionId }: { sessionId: string }) {
  const { t } = useI18n()
  const stretch = useLocalQuery(() => sessionStretch(store, sessionId), [sessionId])
  if (!stretch) return null
  return (
    <Link to={`/shtrirja?seanca=${sessionId}`} className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'flex-auto px-3 text-lg')}>
      {stretch.heldMinutes ? t('stretch.summary.done', { minutes: stretch.heldMinutes }) : t('stretch.summary.open', { minutes: stretch.minutes })}
    </Link>
  )
}

const noon = (date: string) => new Date(`${date}T12:00:00`)

/**
 * "Këtë javë · 3 nga 4 stërvitje" (java e kalendarit, jo e programit, V250c): një segment për çdo stërvitje të qëllimit, ai i kësaj seance me unazë;
 * pastaj stërvitja e radhës dhe sa mungon për qëllimin, dhe ditët e ushqimit dhe ujit.
 */
function CloseWeekSection({ week }: { week: CloseWeek }) {
  const { t, fmt } = useI18n()
  const segments = Math.max(week.target, week.done)
  const sentences: string[] = []
  if (week.next?.date) {
    const { date } = week.next
    const weekday = fmt.weekday(noon(date))
    const day =
      date === week.today ? t('achievements.close.today') : date === shiftDate(week.today, 1) ? t('achievements.close.tomorrow') : weekday.charAt(0).toLocaleUpperCase() + weekday.slice(1)
    sentences.push(t('achievements.close.next', { day, number: week.next.dayNumber, name: programDayName(t, week.next.dayName, week.next.template) }))
  }
  if (week.target > 0) sentences.push(week.met ? t('achievements.close.goalMet') : t('achievements.close.toGo', { count: week.target - week.done }))
  const spoken = t(week.sessionIndex === null ? 'achievements.close.segments' : 'achievements.close.segmentsWithThis', { done: week.done, target: week.target })
  return (
    <section aria-labelledby="close-week" className="flex flex-col gap-2.5 border-t border-border pt-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="close-week" className="type-label text-muted-foreground">
          {t('achievements.close.thisWeek')}
        </h2>
        <p className="flex items-baseline gap-1">
          <span className="font-display text-2xl leading-none font-extrabold tabular-nums">{fmt.number(week.done)}</span>
          <span className="text-sm text-muted-foreground">{t('achievements.close.ofWorkouts', { count: week.target })}</span>
        </p>
      </div>
      {segments > 0 ? (
        <div role="img" aria-label={spoken} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}>
          {Array.from({ length: segments }, (_, index) => (
            <span
              key={index}
              data-this={index === week.sessionIndex || undefined}
              className={cn('h-2.5 rounded-pill', index < week.done ? 'bg-ember' : 'bg-track', index === week.sessionIndex && 'outline-1 outline-offset-2 outline-ember-text')}
            />
          ))}
        </div>
      ) : null}
      {sentences.length ? <p className="type-body">{sentences.join(' ')}</p> : null}
      {week.food || week.water ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 type-caption text-muted-foreground">
          {week.food ? (
            <span>
              {t('achievements.close.food')} <b className="font-semibold text-foreground tabular-nums">{fmt.number(week.food.counted)}</b> {t('achievements.close.ofDays', { goal: week.food.goal })}
            </span>
          ) : null}
          {week.water ? (
            <span>
              {t('achievements.close.water')} <b className="font-semibold text-foreground tabular-nums">{fmt.number(week.water.counted)}</b> {t('achievements.close.ofDays', { goal: week.water.goal })}
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/** "Arritje e re" (një rresht për secilën), ose arritja më e afërt me sa mungon; hap Progresi › Arritjet. */
function CloseAchievements({ achievements }: { achievements: SessionAchievements }) {
  const i18n = useI18n()
  const { t } = i18n
  const rowClass = 'flex min-h-16 items-center gap-3 border-t border-border pt-3 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'
  if (achievements.earned.length) {
    return (
      <ul aria-label={t('achievements.close.new')} className="flex flex-col">
        {achievements.earned.map((achievement) => (
          <li key={achievement.key}>
            <Link to="/progresi/arritjet" className={rowClass}>
              <AchievementBadge achievement={achievement} size="row" filled />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[13px] leading-[1.35] font-semibold text-ember-text">{t('achievements.close.new')}</span>
                <span className="type-body-strong">{achievementName(i18n, achievement.key)}</span>
              </span>
              <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    )
  }
  const { nearest } = achievements
  if (!nearest) return null
  const { current, target } = nearest.progress
  return (
    <Link to="/progresi/arritjet" className={rowClass}>
      <AchievementBadge achievement={nearest} size="row" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[15px] leading-[1.3] font-semibold tabular-nums">{t('achievements.close.nearest', { name: achievementName(i18n, nearest.key), count: target - current })}</span>
        <ProgressTrack ratio={current / target} ground="page" className="h-1" />
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}

const LEVEL_TEXT = ['session.volume.under', 'session.volume.under', 'session.volume.within', 'session.volume.over'] as const

/** "Gjoksi këtë javë": volumi kundrejt objektivit 10–20, me shiritin 0 · 10 · 20 dhe pjesën e sotme. */
function VolumeCard({ volume, light, range }: { volume: NonNullable<SessionSummary['volume']>; light: boolean; range: string | null }) {
  const { t, fmt } = useI18n()
  const { min, max } = WEEKLY_TARGET
  const name = muscleName(t, volume.groupId)
  const earlier = Math.max(0, volume.week - volume.today)
  return (
    <section aria-labelledby="week-volume" className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-lg p-3.5')}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="week-volume" className="type-title">
          {range ? t('session.volume.titleWeek', { group: name, range }) : t('session.volume.title', { group: name })}
        </h2>
        <span className="shrink-0 rounded-pill bg-surface-2 px-2.5 py-1 text-[13px] leading-[1.35] font-semibold">{t(light ? 'lightweek.title' : LEVEL_TEXT[loadLevel(volume.week)])}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-4xl leading-none font-extrabold tabular-nums">{fmt.number(volume.week)}</span>
        <span className="type-body text-muted-foreground tabular-nums">{t('session.volume.target', { min, max })}</span>
      </div>
      <div role="img" aria-label={t('session.volume.spoken', { count: volume.week, min, max })} className="flex flex-col gap-1">
        <div className="relative h-2 overflow-hidden rounded-pill bg-surface-2">
          <div className="absolute inset-y-0 left-1/2 w-1/2 bg-track" />
          <div className="absolute inset-y-0 left-0 origin-left animate-fill rounded-pill bg-data" style={{ width: `${Math.min(1, volume.week / max) * 100}%` }} />
        </div>
        <div aria-hidden className="relative h-4 text-xs leading-4 text-muted-foreground tabular-nums">
          <span className="absolute left-0">{fmt.number(0)}</span>
          <span className="absolute left-1/2 -translate-x-1/2">{fmt.number(min)}</span>
          <span className="absolute right-0">{fmt.number(max)}</span>
        </div>
      </div>
      <p className="type-caption text-muted-foreground tabular-nums">
        {earlier > 0 ? t('session.volume.todayEarlier', { count: volume.today, earlier }) : t('session.volume.today', { count: volume.today })}
      </p>
    </section>
  )
}

// Shkëndijat e bordit: tetë vija dhe tetë shenja rreth numrit, në një kuti 358 × 200.
const SPARK_LINES = [
  'M292 89L324 89',
  'M280.8 25.4L306.2 9.5',
  'M282.9 149L307.2 163',
  'M216.5 18.4L224 4.2',
  'M66 89L34 89',
  'M77.2 25.4L51.8 9.5',
  'M75.1 149L50.8 163',
  'M141.5 18.4L134 4.2',
]
const SPARK_DIAMONDS = [
  [336, 52],
  [22, 52],
  [326, 182],
  [32, 182],
]
const SPARK_DOTS = [
  [262, 8],
  [96, 8],
  [346, 120],
  [12, 120],
]

export function RecordHero({ record }: { record: SessionSummary['records'][number] }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const { sparks, number } = useRecordBurst<SVGSVGElement, HTMLSpanElement>()
  // Ditë e lodhur (V50): pa festim, ndaj pa shkëndija (as statike); numri mbetet.
  const sparkle = !isTiredDay()
  useEffect(() => {
    void recordPulse()
  }, [])
  const e1rm = formatWeight(fmt, record.e1rmKg, weightUnit, { maxDigits: 1 })
  const gain = formatWeight(fmt, record.gainKg, weightUnit, { maxDigits: 1 })
  return (
    <section aria-label={t('session.summary.recordSpoken', { exercise: record.exerciseName, e1rm, gain })} className="flex flex-col items-center gap-1 text-center">
      <h1 className="type-display-l">{t('session.summary.record')}</h1>
      <div aria-hidden className="relative h-[200px] w-full max-w-[358px]">
        {sparkle ? (
          <svg ref={sparks} viewBox="0 0 358 200" className="absolute inset-0 size-full">
            <g fill="none" strokeWidth={5} strokeLinecap="round" className="stroke-ember-text">
              {SPARK_LINES.map((path) => (
                <path key={path} d={path} />
              ))}
            </g>
            <g className="fill-ember-text">
              {SPARK_DIAMONDS.map(([x, y]) => (
                <rect key={`${x}:${y}`} x={x - 5} y={y - 5} width={10} height={10} transform={`rotate(45 ${x} ${y})`} />
              ))}
              {SPARK_DOTS.map(([x, y]) => (
                <circle key={`${x}:${y}`} cx={x} cy={y} r={4} />
              ))}
            </g>
          </svg>
        ) : null}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <span ref={number} className="type-display-hero text-ember-text">
            {formatWeightNumber(fmt, record.e1rmKg, weightUnit, { maxDigits: 1 })}
          </span>
          <span className="type-body-l text-muted-foreground">{t('session.summary.e1rmUnit', { unit: weightUnit })}</span>
        </div>
      </div>
      <span className="type-body-strong tabular-nums">
        {t('session.summary.recordSet', { exercise: record.exerciseName, set: record.setNumber, value: `${formatWeightNumber(fmt, record.weightKg, weightUnit)} × ${fmt.number(record.reps)}` })}
      </span>
      <span className="font-semibold text-data tabular-nums">{t('session.summary.gain', { gain })}</span>
    </section>
  )
}
