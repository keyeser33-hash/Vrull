import { type ReactNode, useState } from 'react'
import { pageFoot } from '@/lib/page-foot'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { Link, useParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { ProfileButton, ScreenHeader } from '@/components/layout/screen-header'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type ProgrammeBlock, type ProgrammeDay, type ActiveProgramHome, activeProgramHome } from '@/data/programme'
import { programmeMap } from '@/data/programme-map'
import { readSchedule, trainingTimeOn, type ScheduleSettings } from '@/data/schedule-settings'
import { pastSession } from '@/data/history'
import { todayOffer } from '@/data/today-workout'
import { programView, restoreSkipped, type WorkoutPlace, workoutRecord } from '@/data/training'
import { supersetPlaces } from '@/program/supersets'
import { setsDetail } from './session-format'
import { atNoon } from './week-format'
import { clock } from './training-format'
import type { DayStatus } from '@/program/overview'
import { localDate, shiftDate } from '@/lib/calendar'
import { programBlockName, programDayName, programName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { morphFrom } from '@/lib/page-motion'
import { undoNotice } from '@/lib/undo-notice'
import { FreeWorkoutRow } from './free-workout-sheet'
import { ProgrammeLightWeek } from './light-week-parts'
import { PauseCard, PauseLink, StoredPauseCard } from './pause-parts'
import { useStartWorkout } from './start-workout'
import { DoTodayButton, PickedForToday } from './today-workout'
import { TrainingTimeButton } from './training-time'
import { editorPath } from './editor-nav'
import { WarmupAndStretch } from './program-warmup'
import { capitalize, dayShort, dotted, setsText, techniqueName, weekLabel, weekShort } from './programme-format'

// Programi (bordi "Programi", V2-E1-09): programi aktiv me blloqet dhe javët, java e treguesit me
// ditët, stërvitja e radhës me ushtrimin e parë dhe "Fillo stërvitjen" (prushi i vetëm i ekranit), dhe
// rrugët te biblioteka, editori, peshat e javës dhe programet. Datat e ditëve janë parashikim (Q3).

const AUTHORS = { shortcut_to_size: 'Jim Stoppani' } as const

export function ProgramPage() {
  const { t } = useI18n()
  const [now] = useState(() => new Date())
  const home = useLocalQuery(() => activeProgramHome(store, now), [now])

  if (home === undefined) return <h1 className="sr-only">{t('tab.programme')}</h1>
  if (home === null) {
    return (
      <div className="flex flex-col gap-3">
        <ScreenHeader eyebrow={t('tab.programme')} title={t('programme.noProgramme')} actions={<LibraryButton />} />
        <p className="type-body text-muted-foreground">{t('programme.noProgrammeText')}</p>
        <StoredPauseCard />
        <Link to="/programet" className={cn(buttonVariants({ variant: 'outline' }), 'h-12 justify-between rounded-md px-3.5')}>
          {t('programme.programmes')}
          <Icon name="hap" size={20} />
        </Link>
        <FreeWorkoutRow />
        <WarmupAndStretch />
      </div>
    )
  }

  const author = home.source === 'custom' ? null : AUTHORS[home.source]
  return (
    <div className="flex flex-col gap-3">
      {/* Kreu si te bordi: rreshti i vogël me veprimet dhe profilin, titulli në gjithë gjerësinë. */}
      <header className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 type-caption text-muted-foreground">{author ? t('programme.activeBy', { author }) : t('programme.active')}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <LibraryButton />
            <Link
              to={editorPath(home.programId)}
              aria-label={t('programme.edit')}
              className={cn(buttonVariants({ variant: 'secondary', ground: 'page', size: 'icon' }), 'rounded-md')}
            >
              <Icon name="laps" size={22} />
            </Link>
            <ProfileButton />
          </div>
        </div>
        <h1 className="type-display-m">{programName(t, home.programName, home.template)}</h1>
      </header>
      <Blocks home={home} />
      {home.paused ? <PauseCard pause={home.paused} /> : null}
      {home.completed ? (
        <>
          <p className="type-body text-muted-foreground">{t('programme.completedText')}</p>
          <Link to="/programi/rezultati" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}>
            {t('stage.result')}
          </Link>
        </>
      ) : (
        <WeekDays home={home} now={now} />
      )}
      <ProgrammeLightWeek />
      {home.review ? <WeightsLink review={home.review} /> : null}
      <Link to="/programet" className={cn(buttonVariants({ variant: 'outline' }), 'h-12 justify-between rounded-md px-3.5')}>
        {t('programme.allProgrammes')}
        <Icon name="hap" size={20} />
      </Link>
      <FreeWorkoutRow programme={!home.completed} />
      <WarmupAndStretch />
      {home.completed || home.paused ? null : <PauseLink />}
    </div>
  )
}

function LibraryButton() {
  const { t } = useI18n()
  return (
    <Link
      to="/programi/biblioteka"
      aria-label={t('programme.library')}
      className={cn(buttonVariants({ variant: 'secondary', ground: 'page', size: 'icon' }), 'rounded-md')}
    >
      <Icon name="libri" size={22} />
    </Link>
  )
}

/** Blloqet si shirita javësh: e bëra me prush, java e tanishme me vijë prushi, të tjerat gjurmë. */
function Blocks({ home }: { home: ActiveProgramHome }) {
  const { t } = useI18n()
  const label = home.completed ? t('programme.completed') : weekLabel(t, home.week, home.template)
  const spoken = [
    ...home.blocks.map((block) => t('programme.blockDone', { count: block.doneWeeks, block: programBlockName(t, block.name, home.template), total: block.weeks })),
    home.completed ? null : t('programme.now', { label }),
  ]
  const position = home.weekNumber === 0 ? t('programme.techniqueThen', { total: home.totalWeeks }) : t('programme.weekOf', { current: home.weekNumber, total: home.totalWeeks })
  return (
    <section aria-label={t('programme.blocks')} className={cn(surfaceClass, 'relative flex flex-col gap-2.5 rounded-lg px-3.5 py-3')}>
      <div className="flex items-center justify-between gap-2">
        <span className="type-title font-extrabold">{label}</span>
        {/* Gjithë karta hap hartën e programit (V183). */}
        <Link
          to="/programi/harta"
          aria-label={t('stage.map.open', { week: position })}
          className="flex shrink-0 items-center gap-1 outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foreground"
        >
          <span className="type-caption whitespace-nowrap text-muted-foreground tabular-nums">{position}</span>
          <Icon name="hap" size={18} className="text-muted-foreground" />
        </Link>
      </div>
      <div
        role="img"
        aria-label={spoken.filter(Boolean).join('. ')}
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${home.blocks.length}, minmax(0, 1fr))` }}
      >
        {home.blocks.map((block) => (
          <BlockBar key={block.id} block={block} template={home.template} />
        ))}
      </div>
    </section>
  )
}

function BlockBar({ block, template }: { block: ProgrammeBlock; template: string | null }) {
  const { t } = useI18n()
  const current = block.currentWeek !== null
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex gap-[3px]">
        {Array.from({ length: block.weeks }, (_, index) => {
          const week = index + 1
          // Javët para treguesit kanë mbaruar (të bëra ose të kapërcyera); radha nuk kthehet pas.
          const done = current ? week < block.currentWeek! : week <= block.doneWeeks
          return (
            <span
              key={week}
              className={cn(
                'h-3 flex-1 rounded-[4px]',
                week === block.currentWeek ? 'border-2 border-ember-text' : done ? 'bg-ember' : 'bg-surface-2',
              )}
            />
          )
        })}
      </div>
      <span className={cn('truncate text-xs leading-4', current ? 'font-bold text-foreground' : 'text-muted-foreground')}>{programBlockName(t, block.name, template)}</span>
    </div>
  )
}

function WeekDays({ home, now }: { home: ActiveProgramHome; now: Date }) {
  const { t } = useI18n()
  return (
    <section aria-labelledby="program-week" className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 pb-0.5">
        <h2 id="program-week" className="type-label text-muted-foreground">
          {t('programme.weekDays', { week: weekShort(t, home.week, home.template) })}
        </h2>
        <span className="type-caption text-muted-foreground tabular-nums">{t('programme.doneOf', { done: home.doneDays, total: home.days.length })}</span>
      </div>
      {home.days.map((day) =>
        home.next?.dayId === day.dayId ? <NextWorkout key={day.dayId} home={home} day={day} now={now} /> : <DayRow key={day.dayId} home={home} day={day} />,
      )}
    </section>
  )
}

const dayPath = (home: ActiveProgramHome, dayId: string) => `/programi/${home.week.blockId}/${home.week.week}/${dayId}`

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

function NextWorkout({ home, day, now }: { home: ActiveProgramHome; day: ProgrammeDay; now: Date }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const starter = useStartWorkout()
  const next = home.next!
  const first = next.first
  const when = day.date ? (sameDay(day.date, now) ? t('programme.todayOn', { date: fmt.date(day.date) }) : capitalize(fmt.date(day.date), fmt.locale)) : null
  const missed = next.missedOn ? t('programme.missedOn', { date: fmt.date(new Date(`${next.missedOn}T12:00:00`)) }) : null

  return (
    <article
      aria-label={`${t('programme.workout', { number: day.dayNumber })}, ${programDayName(t, day.name, home.template)}`}
      className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-xl p-3.5')}
    >
      <Link
        to={dayPath(home, day.dayId)}
        onClick={(event) => morphFrom(event.currentTarget.closest('article'))}
        aria-label={t('programme.dayLabel', { number: day.dayNumber, name: programDayName(t, day.name, home.template), when: dotted([missed, when, t('programme.minutes', { minutes: day.minutes })]) })}
        className="flex items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-pill border-2 border-ember-text text-sm font-bold tabular-nums">
          {day.dayNumber}
        </span>
        <span className="flex min-w-0 flex-col">
          {missed ? <span className="type-caption text-muted-foreground">{missed}</span> : null}
          <span className="type-caption text-muted-foreground tabular-nums">{dotted([when, t('programme.minutes', { minutes: day.minutes })])}</span>
          <span className="font-display text-[26px] leading-none font-extrabold">{programDayName(t, day.name, home.template)}</span>
        </span>
      </Link>
      {/* Çdo ushtrim me setet × përsëritjet dhe peshën e javës (V160); i pari më i theksuar. */}
      {first ? (
        <ol aria-label={t('programme.exercisesList')} className="flex flex-col gap-1">
          {next.exercises.map((line, index) => (
            <li key={`${line.exerciseId}-${index}`} className={cn('flex items-baseline justify-between gap-3 tabular-nums', index === 0 ? 'type-body-strong' : 'text-sm leading-5 text-muted-foreground')}>
              <span className="min-w-0">{line.name}</span>
              <span className="shrink-0 text-right whitespace-nowrap">{dotted([setsText(fmt, line.sets, line.target), line.weightKg !== null ? formatWeight(fmt, line.weightKg, weightUnit) : null])}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {/* Ora e sotme ndryshohet nga këtu (V76); një ditë tjetër e ka orën te Oraret. */}
      {day.date && sameDay(day.date, now) ? <TrainingTimeButton /> : null}
      <Button variant="primary" size="lg" className="w-full" disabled={!first} {...starter.buttonProps}>
        {starter.label(next.inProgress ? t('programme.resume') : t('programme.start'))}
      </Button>
      {/* "E bëra, po e shënoj" (V74): e gjithë stërvitja në një tabelë, pas palestrës. */}
      {first ? (
        <Link to="/programi/shenoje" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'w-full normal-case')}>
          {t('after.open')}
        </Link>
      ) : null}
      {starter.sheet}
    </article>
  )
}

function DayRow({ home, day }: { home: ActiveProgramHome; day: ProgrammeDay }) {
  const { t, fmt } = useI18n()
  const finished = day.status === 'done' || day.status === 'skipped'
  const when = day.status === 'done' ? t('programme.dayDone') : day.status === 'skipped' ? t('programme.daySkipped') : day.date ? dayShort(fmt, day.date) : null
  return (
    <Link
      to={dayPath(home, day.dayId)}
      onClick={(event) => morphFrom(event.currentTarget)}
      aria-label={
        when
          ? t('programme.dayLabel', { number: day.dayNumber, name: programDayName(t, day.name, home.template), when })
          : `${t('programme.workout', { number: day.dayNumber })}, ${programDayName(t, day.name, home.template)}`
      }
      className={cn(surfaceClass, 'flex min-h-row items-center gap-3 rounded-lg px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-pill bg-surface-2 text-sm text-muted-foreground tabular-nums">
        {finished ? <Icon name="zgjedhur" size={16} className="text-foreground" /> : day.dayNumber}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex justify-between gap-2">
          <span className="type-body-strong">{programDayName(t, day.name, home.template)}</span>
          {when ? <span className="text-[13px] leading-5 whitespace-nowrap text-muted-foreground">{when}</span> : null}
        </span>
        <span className="truncate text-sm leading-5 text-muted-foreground">{dotted(day.lead)}</span>
      </span>
    </Link>
  )
}

function WeightsLink({ review }: { review: NonNullable<ActiveProgramHome['review']> }) {
  const { t } = useI18n()
  return (
    <Link
      to="/programi/peshat"
      className={cn(surfaceClass, 'flex min-h-row items-center gap-3 rounded-lg px-3.5 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <Icon name="rritje" size={22} className="text-ember-text" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body-strong">{t('programme.weights.title')}</span>
        <span className="type-caption text-muted-foreground">{dotted([weekLabel(t, review.block, review.template), review.status === 'light' ? t('lightweek.weights') : t(`programme.weights.${review.status}`)])}</span>
      </span>
      <Icon name="hap" size={20} className="text-muted-foreground" />
    </Link>
  )
}

/** Një stërvitje e programit, në çdo javë: ushtrimet, setet, intervali dhe teknika e setit të fundit. */
export function WorkoutPage() {
  const { t, fmt } = useI18n()
  const { blockId = '', week = '1', dayId = '' } = useParams()
  const view = useLocalQuery(() => programView(store), [])
  const upcoming = useLocalQuery(async () => {
    const [home, schedule, map, offer] = await Promise.all([activeProgramHome(store, store.now()), readSchedule(store), programmeMap(store, store.now()), todayOffer(store, { blockId, week: Number(week), dayId })])
    return { home, schedule, map, offer }
  }, [blockId, week, dayId])
  const starter = useStartWorkout()
  // E bëra dhe e kapërcyera (V210): seanca e vet, jo plani i sotëm.
  const record = useLocalQuery(async () => {
    const found = await workoutRecord(store, { blockId, week: Number(week), dayId })
    return { found, past: found?.status === 'completed' ? await pastSession(store, found.sessionId!) : null }
  }, [blockId, week, dayId])
  if (view === undefined) return <h1 className="sr-only">{t('term.workout')}</h1>
  const entry = view?.overview.weeks.find((candidate) => candidate.blockId === blockId && candidate.week === Number(week))
  const day = entry?.days.find((candidate) => candidate.dayId === dayId)
  if (!view || !entry || !day) {
    return (
      <div className="flex flex-col gap-3">
        <BackHeader title={t('term.workout')} back={t('programme.backToProgramme')} fallback="/programi" />
        <p className="type-body text-muted-foreground">{t('programme.workoutMissing')}</p>
      </div>
    )
  }
  const plan = view.plan(blockId, Number(week), dayId)
  const home = upcoming?.home
  const forecast = upcoming?.map?.phases.find((phase) => phase.blockId === blockId)?.weeks.find((candidate) => candidate.week === Number(week))
  const turn = upcoming ? (
    <WorkoutTurn
      dayStatus={day.status}
      date={forecast?.days.find((candidate) => candidate.dayId === dayId)?.date ?? null}
      home={home ?? null}
      schedule={upcoming.schedule}
      starter={starter}
      picked={upcoming.offer?.kind === 'picked'}
    />
  ) : null
  const places = supersetPlaces(plan.slots, (slot) => slot.slotId)
  const blockWeeks = view.overview.weeks.filter((candidate) => candidate.blockId === blockId).length
  const header = (
    <BackHeader
      title={t('programme.workout', { number: day.dayNumber })}
      subtitle={dotted([weekLabel(t, { blockName: entry.blockName, blockWeeks, week: entry.week }, view.template), programDayName(t, day.name, view.template)])}
      back={t('programme.backToProgramme')}
      fallback="/programi"
    />
  )
  if (day.status === 'done') {
    return (
      <div className="flex flex-col gap-3">
        {header}
        {record?.past ? <DoneWorkout session={record.past} /> : null}
      </div>
    )
  }
  const skipped = day.status === 'skipped' ? record : null
  return (
    // Lartësia e plotë: rripi i veprimit rri në fund edhe me pak ushtrime, që "Zhbëj" të dalë mbi të (`pageFoot`).
    <div className="flex min-h-[calc(100dvh-var(--spacing-tab-bar)-var(--session-strip,0px)-var(--safe-top)-var(--safe-bottom)-44px)] flex-col gap-3">
      {header}
      {day.status === 'skipped' ? (
        <p className="type-body-strong">
          {skipped?.found?.status === 'skipped' && skipped.found.date ? t('programme.skippedOn', { date: fmt.date(atNoon(skipped.found.date)) }) : t('programme.daySkipped')}
        </p>
      ) : null}
      <ol className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
        {plan.slots.map((slot, index) => {
          const exercise = view.exercises[slot.exerciseId]
          const technique = techniqueName(t, slot.technique)
          const query = new URLSearchParams({ blloku: blockId, java: week, dita: dayId, slot: slot.slotId })
          // Superset-i ose qarku (V110): vija anash, emri dhe, te i fundit, pushimi pas raundit.
          const place = places.get(slot.slotId)
          const group = place ? t('superset.place', { name: t(`superset.name.${place.group.kind}`, { letter: place.group.letter }), index: place.index + 1, size: place.group.keys.length }) : null
          const closes = place && place.index === place.group.keys.length - 1
          return (
            <li key={slot.slotId} className={cn('border-b border-border last:border-b-0', place && 'border-l-2 border-l-ember-text pl-2.5')}>
              <Link
                to={`/ushtrimi/${slot.exerciseId}?${query}`}
                onClick={(event) => morphFrom(event.currentTarget)}
                className="flex min-h-row items-center gap-3 py-2 tabular-nums"
              >
                <span className="w-5 type-caption text-muted-foreground">{index + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  {group ? <span className="type-caption text-ember-text">{group}</span> : null}
                  <span className="type-body-strong">{exercise?.name}</span>
                  <span className="type-caption text-muted-foreground">
                    {dotted([setsText(fmt, slot.sets, slot.target), technique ? t('programme.lastSet', { technique }) : null, closes ? t('programs.superset.rest', { time: clock(slot.restSeconds) }) : null])}
                  </span>
                </span>
                <Icon name="hap" size={20} className="text-muted-foreground" />
              </Link>
            </li>
          )
        })}
      </ol>
      {/* "Bëje sot këtë" (V242), ose rruga pas kur është kjo e zgjedhura. */}
      {upcoming?.offer?.kind === 'picked' ? <PickedForToday offer={upcoming.offer} /> : null}
      {turn}
      {upcoming?.offer && upcoming.offer.kind !== 'picked' ? (
        <DoTodayButton offer={upcoming.offer} place={{ blockId, week: Number(week), dayId }} foot={(button) => <WorkoutFooter>{button}</WorkoutFooter>} />
      ) : null}
      {skipped?.found?.status === 'skipped' ? <RestoreTurn target={skipped.found.sessionId ?? { blockId, week: Number(week), dayId }} canRestore={skipped.found.canRestore} later={skipped.found.later} /> : null}
    </div>
  )
}

/** Stërvitja e bërë (V210): data, ushtrimet që u bënë vërtet me setet e tyre, dhe seanca te historiku. */
function DoneWorkout({ session }: { session: NonNullable<Awaited<ReturnType<typeof pastSession>>> }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  return (
    <>
      <p className="type-body-strong">{t('programme.doneOn', { date: fmt.date(atNoon(session.date)) })}</p>
      {session.exercises.length > 0 ? (
        <ol className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
          {session.exercises.map((exercise, index) => (
            <li key={exercise.exerciseId} className="flex min-h-row items-center gap-3 border-b border-border py-2 tabular-nums last:border-b-0">
              <span className="w-5 type-caption text-muted-foreground">{index + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="type-body-strong">{exercise.name}</span>
                <span className="type-caption text-muted-foreground">{setsDetail(exercise.sets, i18n)}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="type-body text-muted-foreground">{t('programme.doneNoSets')}</p>
      )}
      <Link to={`/progresi/historiku/${session.id}`} className={cn(buttonVariants({ variant: 'outline' }), 'h-12 justify-between rounded-md px-3.5')}>
        {t('programme.openSession')}
        <Icon name="hap" size={20} />
      </Link>
    </>
  )
}

/** "Ktheje te radha" (V210): te çdo stërvitje e kapërcyer e xhiros së tanishme; kur nuk mundet, me arsyen. */
function RestoreTurn({ target, canRestore, later }: { target: string | WorkoutPlace; canRestore: boolean; later: boolean }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <WorkoutFooter>
      <p className="type-caption text-muted-foreground">{t(!canRestore ? 'programme.restoreBlocked' : later ? 'programme.restoreLaterText' : 'programme.restoreText')}</p>
      <Button
        variant="secondary"
        ground="page"
        size="lg"
        className="w-full"
        disabled={busy || !canRestore}
        onClick={() => {
          setBusy(true)
          void restoreSkipped(store, target)
            // Vendi u kthye te radha: "Zhbëj" i një fshirjeje do ta mbyllte sërish (V222).
            .then((restored) => restored && undoNotice.clear())
            .finally(() => setBusy(false))
        }}
      >
        {t('programme.restore')}
      </Button>
    </WorkoutFooter>
  )
}

/**
 * Fundi i fiksuar i faqes së stërvitjes (V175d): faqja ka tab-bar, ndaj rri mbi të (dhe mbi rripin e seancës së hapur),
 * jo poshtë tij si `EditorFooter` i faqeve pa tab-bar.
 */
function WorkoutFooter({ children }: { children: ReactNode }) {
  return (
    <div ref={pageFoot} className="sticky bottom-[calc(var(--spacing-tab-bar)+var(--session-strip,0px)+var(--safe-bottom))] z-10 -mx-4 mt-auto -mb-6 flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-3">
      {children}
    </div>
  )
}

/**
 * "Fillo stërvitjen" vetëm te stërvitja e radhës sipas programit (V2-E3-30; bordi "Programi · Stërvitja 1") ose te
 * ajo e zgjedhur për sot (V242): prush në fund të ekranit, me kur vjen. Te të tjerat që s'janë bërë vetëm data e parashikuar e hartës (V214), pa
 * buton, që radha e programit të mos prishet nga një prekje e gabuar; ato të bëra nuk kanë asgjë.
 */
function WorkoutTurn({
  dayStatus,
  date: planned,
  home,
  schedule,
  starter,
  picked,
}: {
  dayStatus: DayStatus
  /** Data e parashikuar e kësaj stërvitjeje te harta. */
  date: string | null
  home: ActiveProgramHome | null
  schedule: ScheduleSettings
  starter: ReturnType<typeof useStartWorkout>
  /** E zgjedhura vetëm për sot (V242), jo e radhës së programit. */
  picked: boolean
}) {
  const { t, fmt } = useI18n()
  const next = home?.next
  if (!home || !next) return null
  if (dayStatus === 'next') {
    const day = home.days.find((candidate) => candidate.dayId === next.dayId)
    const date = day?.date
    const today = localDate(store.now())
    const iso = date ? localDate(date) : null
    const when = !date || !iso ? null : iso === today ? t('programme.next.today') : iso === shiftDate(today, 1) ? t('programme.next.tomorrow') : fmt.date(date)
    return (
      <>
        <WorkoutFooter>
          {when && iso ? <p className="type-caption text-muted-foreground tabular-nums">{t(picked ? 'extra.pick.when' : 'programme.next.when', { when: `${when}, ${trainingTimeOn(schedule, iso)}` })}</p> : null}
          <Button variant="primary" size="xl" className="w-full" {...starter.buttonProps}>
            {starter.label(next.inProgress ? t('programme.resume') : t('programme.start'))}
          </Button>
        </WorkoutFooter>
        {starter.sheet}
      </>
    )
  }
  if (dayStatus !== 'upcoming' || !planned) return null
  return <p className="type-body text-muted-foreground tabular-nums">{t('programme.planned', { date: fmt.date(atNoon(planned)) })}</p>
}
