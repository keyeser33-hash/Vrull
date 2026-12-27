import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react'
import { formatWeightNumber, weightUnit } from '@/lib/weight-unit'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { MUSCLE_ROLE } from '@/components/body/roles'
import { ScreenHeader } from '@/components/layout/screen-header'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { applyAdaptation } from '@/data/adapt'
import { store, useLocalQuery } from '@/data/app-data'
import { isTrainingMode, type TodayView, todayView } from '@/data/today'
import { weekGoalsView } from '@/data/weekly-goals'
import { mondayOf } from '@/progress/weekly-goals'
import { postponeWorkout, unpickToday } from '@/data/day-choice'
import { setLighterFirstSession } from '@/data/welcome-back'
import { FirstWeekCard, useWelcomeStarts } from './today-first-week'
import { DayLine } from './day-line'
import { MissedDayCard } from './missed-day-card'
import { PauseCard, PauseClosedNotice } from './pause-parts'
import { ReadinessSuggestion } from './readiness-suggestion'
import { useStrengths, useSuggestionPending } from './readiness-suggestion-state'
import { strengthLine } from './readiness-suggestion-text'
import { WeeklyCheckCard } from './weekly-check-card'
import { AiBoxDock } from './ai-box-dock'
import { AUTO_CLOSED_KEY, type AutoClosed, restartProgram, restoreBlocked, restoreSkipped, sessionSummary, skipWorkout, type TrainingSnapshot } from '@/data/training'
import type { I18n } from '@/i18n'
import { muscleName, programBlockName, programDayName, programName, programWeekLabel } from '@/i18n/domain'
import { weekShort } from './programme-format'
import { restartBlock } from '@/program/engine'
import { useI18n } from '@/i18n/use-i18n'
import { facesBack } from '@/body/model-focus'
import { localDate, shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { webglAvailable } from '@/lib/webgl'
import { closeForgottenAfterDrain, onPhone } from '@/lib/close-forgotten'
import { nativeSessionPort } from '@/lib/session-notification-native'
import { restControl } from '@/lib/use-rest-timer'
import { UpdateNotice } from './app-update'
import { useStartWorkout, type WorkoutStarter } from './start-workout'
import { TrainingTimeButton } from './training-time'
import { repsText, targetLine } from './today-format'
import { atNoon, capitalize } from './week-format'
import { DayRhythm } from './day-rhythm'
import { ReadinessSheets } from './readiness-sheets'
import { TodayCardio } from './today-cardio'
import { TodayCycle } from './today-cycle'
import { TodayHabits } from './today-habits'
import { TodaySteps } from './today-steps'
import { TodayMeters } from './today-meters'
import { TodayStories } from './today-stories'
import { TodayWeek } from './today-week'
import { AdaptSheet } from './adapt-sheet'
import { ADAPT_SHEET, DAY_PARAM, SHEET, useOpenSheet } from './sheet-params'
import { untilText } from './until-text'

// Sot (V57, V63, SPEC §0.3f; bordet "Sot", "Sot · Pushim", "Sot · Diela"): titulli "Sot" me datën dhe javën e programit;
// rrathët e ditës; matësit e drejtpërdrejtë (kalori, proteina, ujë); ritmi i ditës; stërvitja e sotme (me muskujt në 3D),
// ose "Mirë se u ktheve" pas 7 ditësh pa seancë, ose në ditë pushimi stërvitja e radhës si rresht; java me tri pika nën
// datë; kutia e AI-së poshtë. "Fillo stërvitjen" është i vetmi veprim në prush dhe duhet të dukej pa lëvizur faqen në
// 390 × 844. "Kapërce këtë stërvitje" si lidhje e qetë poshtë kartës. Gjendjet e mëparshme mbeten: seanca e hapur,
// pas mbylljes, pas kapërcimit (V210: "u kapërcye" me "Ktheje" dhe stërvitja e radhës, pa prush), programi i përfunduar, pa program.

const BodyModel = lazy(() => import('@/components/body/body-model'))

const noop = () => {}

/** Gjithçka e Sot në një lexim, që karta kryesore të mos ndërrohet pas vizatimit të parë. */
async function todayScreen() {
  const view = await todayView(store)
  const open = view.mode !== 'none' && view.mode !== 'completed'
  return { view, goals: open ? await weekGoalsView(store) : null }
}

const FONTS = ['400 1em Barlow', '500 1em Barlow', '600 1em Barlow', '700 1em Barlow', '600 1em "Barlow Condensed"', '700 1em "Barlow Condensed"', '800 1em "Barlow Condensed"']
let fontsLoaded: Promise<unknown> | null = null

/** Fontet e app-it janë ngarkuar (ose kaluan 1,5 s): pa to titujt e kartave ndërrojnë rreshta kur arrijnë. */
function useFontsLoaded(): boolean {
  const [ready, setReady] = useState(() => typeof document === 'undefined' || !document.fonts)
  useEffect(() => {
    if (ready) return
    fontsLoaded ??= Promise.race([Promise.all(FONTS.map((font) => document.fonts.load(font))), new Promise((resolve) => setTimeout(resolve, 1500))]).catch(() => undefined)
    let alive = true
    void fontsLoaded.then(() => alive && setReady(true))
    return () => {
      alive = false
    }
  }, [ready])
  return ready
}

/** "Tani" e ritmit të ditës ndjek orën: një rilexim në minutë. */
function useMinuteTick() {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 60_000)
    return () => clearInterval(timer)
  }, [])
  return tick
}

export function TodayPage() {
  const tick = useMinuteTick()
  const screen = useLocalQuery(todayScreen, [tick])
  const fonts = useFontsLoaded()
  const { t } = useI18n()
  // Fontet vijnë para vizatimit të parë (V143): titulli i kartës nuk ndërron rreshta kur arrin fonti.
  if (!screen || !fonts) {
    return (
      <div className="flex flex-col gap-2.5">
        <h1 className="sr-only">{t('tab.today')}</h1>
        <div aria-hidden className="h-[132px] rounded-lg bg-surface" />
        <div aria-hidden className="h-[280px] rounded-xl bg-surface" />
      </div>
    )
  }
  const { view, goals } = screen
  const programme = view.mode !== 'none' && view.mode !== 'completed'
  const back = programme ? view.welcomeBack : null
  const upcoming = view.mode === 'rest' || view.mode === 'done' || view.postponed
  const doneRows = view.mode === 'done' || view.mode === 'completed' || view.freeDone ? view.doneToday : []
  return (
    <div className="flex flex-col gap-2.5">
      <TodayHeader view={view} />
      <FirstWeekCard view={view} />
      <TodayStories view={view} />
      <TodayMeters view={view} />
      <DayRhythm view={view} />
      {/* Vala e gatishmërisë (V50): secili vend ka skedarin e vet. */}
      <DayLine view={view} />
      <ReadinessSuggestion view={view} />
      {back ? null : <MissedDayCard view={view} />}
      {doneRows.map((id) => (
        <DoneTodayRow key={id} id={id} />
      ))}
      {doneRows.length === 0 && view.doneBefore ? <DoneTodayRow id={view.doneBefore.sessionId} yesterday /> : null}
      {/* Pas fundit të programit ose pa program, pauza e ruajtur mbyllet ende këtu (V233). */}
      {!programme && view.paused ? <PauseCard pause={view.paused} /> : null}
      {view.mode === 'none' ? (
        <NoProgramme />
      ) : view.mode === 'completed' ? (
        <ProgrammeCompleted snapshot={view.snapshot!} skipped={view.skipped} />
      ) : view.paused ? (
        <PausedCard view={view} />
      ) : view.mode === 'skipped' ? (
        <SkippedCard view={view} />
      ) : back ? (
        <WelcomeBackCard view={view} />
      ) : upcoming && view.mode !== 'session' && !view.postponed ? (
        <NextWorkoutRow view={view} />
      ) : (
        // Stërvitja e shtyrë për nesër (V50): vetëm karta "Ditë pushimi sot" te sugjerimi, si te bordi.
        view.postponed ? null : <TodayWorkout view={view} />
      )}
      {/* Njoftimet dhe kontrolli javor pas stërvitjes (V175a), që "Fillo stërvitjen" të mbetet pa lëvizur faqen (V143). */}
      <WeeklyCheckCard date={view.date} />
      <AutoClosedNotice />
      <PauseClosedNotice />
      <UpdateNotice />
      {/* Kardio (V112) nuk varet nga programi: edhe pa program ose pas tij. */}
      <TodayCardio view={view} />
      <TodaySteps view={view} />
      <TodayHabits view={view} />
      <TodayCycle view={view} />
      {programme ? <TodayWeek view={view} goals={goals} /> : null}
      <ReadinessSheets view={view} />
      {/* Vendi i kutisë së AI-së mbi tab-bar-in, që pjesa e fundit të mos mbetet poshtë saj. */}
      <div aria-hidden className="h-[76px] shrink-0" />
      <AiBoxDock />
    </div>
  )
}

function TodayHeader({ view }: { view: TodayView }) {
  const { t, fmt } = useI18n()
  const date = capitalize(fmt.date(view.now))
  // Pas mesnate kaloritë janë ende të djeshmet (V46, V207): kreu e thotë.
  const food = view.date === localDate(view.now) ? null : t(`today.lateFood.${atNoon(view.date).getDay() || 7}` as 'today.lateFood.1')
  const line = [date, view.programWeek ? programWeekLabel(t, view.programWeek, view.programWeek.template) : null, food].filter(Boolean).join(' · ')
  return <ScreenHeader title={t('tab.today')} subtitle={<span className="tabular-nums">{line}</span>} />
}

/**
 * Java e stërvitjes së radhës kur kreu mban ende javën e stërvitjeve të bëra (V214); përndryshe null. Në një fazë tjetër
 * del edhe faza (V266f), që "Java 1" të mos lexohet si kthim mbrapa.
 */
function newWeek({ snapshot, programWeek }: TodayView, t: I18n['t']): string | null {
  const plan = snapshot!.plan
  if (programWeek?.blockId === plan.blockId && programWeek.week === plan.week) return null
  if (programWeek && programWeek.blockId !== plan.blockId) return programWeekLabel(t, plan, snapshot!.template)
  return weekShort(t, { ...plan, blockName: plan.blockName ?? '' }, snapshot!.template)
}

/** Ora dhe dita e stërvitjes që tregon karta: "Sot · 17:15 · Stërvitja 1", "Nesër · 17:15 · Stërvitja 2". */
function whenLine(view: TodayView, { t, fmt }: I18n): string {
  const plan = view.snapshot!.plan
  const workout = [newWeek(view, t), t('today.workoutTitle', { day: plan.dayNumber })].filter(Boolean).join(' · ')
  if (isTrainingMode(view)) return [t('today.when.today'), view.trainingTime, workout].join(' · ')
  if (!view.nextDate) return workout
  const tomorrow = view.nextDate === shiftDate(localDate(view.now), 1)
  const when = tomorrow ? t('today.when.tomorrow') : capitalize(fmt.date(atNoon(view.nextDate)))
  return [when, ...(view.nextTime ? [view.nextTime] : []), workout].join(' · ')
}

/** Seanca e harruar që u mbyll vetë (V97a): një rresht i shkurtër, që hiqet me "Në rregull". */
function AutoClosedNotice() {
  const { t, fmt } = useI18n()
  // Seancat e harruara mbyllen kur hapet Sot (V97a), jo brenda leximeve të programit.
  useEffect(() => {
    void closeForgottenAfterDrain(store, onPhone(nativeSessionPort), restControl)
  }, [])
  const closed = useLocalQuery(async () => ((await store.readDevice(AUTO_CLOSED_KEY)) as AutoClosed[] | undefined) ?? [], [])
  const last = closed?.at(-1)
  if (!last) return null
  return (
    <div className={cn(surfaceClass, 'flex items-center justify-between gap-3 rounded-xl p-3.5')}>
      <p className="min-w-0 type-body">{t('today.autoClosed', { date: fmt.date(atNoon(last.date)) })}</p>
      <Button variant="secondary" size="lg" className="shrink-0" onClick={() => void store.writeDevice(AUTO_CLOSED_KEY, [])}>
        {t('today.autoClosed.ok')}
      </Button>
    </div>
  )
}

/** Karta e stërvitjes dhe dy lidhjet e qeta poshtë saj; një nisës i vetëm, që "Fillo kështu" (V181) të nisë njësoj si karta. */
function TodayWorkout({ view }: { view: TodayView }) {
  const starter = useStartWorkout()
  return (
    <>
      <WorkoutCard view={view} starter={starter} />
      {/* Me seancë të hapur "Kapërce" mbetet deri te seti i parë (V251b). */}
      {view.mode === 'session' && view.workout!.loggedSets > 0 ? null : (
        <div className="-my-2 -ml-2 flex flex-wrap items-center gap-x-3">
          {view.mode === 'session' ? null : <AdaptWorkout starter={starter} />}
          <SkipWorkout view={view} />
        </div>
      )}
      {starter.sheet}
    </>
  )
}

const QUIET_LINK =
  'min-h-touch rounded-md px-2 text-sm font-semibold text-muted-foreground underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-foreground'

/** "Përshtate për sot" (V181): koha, vendi ose një dhimbje, para nisjes. "Fillo kështu" hap seancën dhe e përshtat. */
function AdaptWorkout({ starter }: { starter: WorkoutStarter }) {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const openSheet = useOpenSheet()
  const navigate = useNavigate()
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => openSheet(ADAPT_SHEET)} className={QUIET_LINK}>
        {t('adapt.title')}
      </button>
      {params.get(SHEET) === ADAPT_SHEET ? (
        <AdaptSheet
          busy={starter.busy}
          action={(changed) => starter.label(t(changed ? 'adapt.start' : 'today.start'))}
          onApply={({ options, library }) => void starter.start(() => applyAdaptation(store, library, options))}
          onClose={() => navigate(-1)}
        />
      ) : null}
    </>
  )
}

function WorkoutCard({ view, starter }: { view: TodayView; starter: WorkoutStarter }) {
  const i18n = useI18n()
  const { t } = i18n
  const quiet = useSuggestionPending(view)
  // Java e parë (V160): kur "Mirë se erdhe" ka "Fillo stërvitjen" në prush, ky buton del pa prush.
  const welcome = useWelcomeStarts(view, quiet)
  const strength = useStrengths(view.date)
  const { mode, workout } = view
  const plan = view.snapshot!.plan
  if (!workout) return null
  const upcoming = mode === 'rest' || mode === 'done'
  const meta = mode === 'session' ? `${whenLine(view, i18n)} · ${t('today.setsLogged', { done: workout.loggedSets - workout.extraSets, count: workout.sets })}` : whenLine(view, i18n)
  const model = webglAvailable() && workout.focus !== null
  // "Pas 3 orë 30 min" deri në orën e stërvitjes (bordi "Sot"); pas saj pa pilulë.
  const [hours, minutes] = view.trainingTime.split(':').map(Number)
  const wait = hours * 60 + minutes - (view.now.getHours() * 60 + view.now.getMinutes())
  const until = mode === 'train' && wait > 0 ? untilText(t, wait) : null
  const action = mode === 'session' ? t('today.resume') : view.firstEver ? t('today.startFirst') : t('today.start')

  return (
    <section
      id="sot-workout"
      aria-label={t(upcoming ? 'today.nextLabel' : 'today.workoutLabel')}
      className={cn(surfaceClass, 'relative flex min-h-[280px] shrink-0 scroll-mt-4 flex-col gap-1.5 overflow-hidden rounded-xl p-4')}
    >
      {model ? (
        <>
          <WorkoutModel primary={workout.primary} focus={workout.focus!.keys} />
          {/* Teksti mbi model: karta zbehet drejt së tejdukshmes me ngjyrën e vet (DESIGN.md › Rregullat e temave). */}
          <div aria-hidden className="absolute inset-0 bg-linear-to-r from-surface from-42% to-surface/0 to-72%" />
          <Link
            to="/progresi/trupi"
            aria-label={t('today.openBody')}
            className="absolute top-0 right-0 h-[190px] w-32 rounded-tr-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
          />
        </>
      ) : null}
      {upcoming ? <p className="relative type-label text-muted-foreground">{t(mode === 'rest' ? 'today.restTitle' : 'today.doneTitle')}</p> : null}
      <span className="relative flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-muted-foreground tabular-nums">
        {meta}
        {until ? <span className="rounded-pill border border-subtle bg-surface px-2 py-0.5 text-foreground">{t('sot.workout.in', { until })}</span> : null}
      </span>
      <h2 className="relative max-w-[216px] type-display-s">{programDayName(t, plan.dayName, view.snapshot!.template)}</h2>
      {mode === 'session' ? null : (
        <span className="relative type-caption text-muted-foreground tabular-nums">
          {t('today.exercises', { count: workout.exercises })} · {t('today.minutes', { minutes: workout.minutes })}
        </span>
      )}
      {workout.first ? <p className="relative max-w-[210px] type-body text-foreground tabular-nums">{targetLine(i18n, workout.first)}</p> : null}
      {plan.light ? <p className="relative max-w-[210px] type-caption text-muted-foreground tabular-nums">{t('lightweek.today')}</p> : null}
      {workout.focus && workout.recovery ? (
        <p className="relative flex items-center gap-1.5 type-caption text-muted-foreground">
          <span aria-hidden className={cn('size-2 shrink-0 rounded-pill', workout.recovery === 'gati' ? 'bg-success' : 'bg-sand')} />
          {t('today.recovery', {
            group: muscleName(t, workout.focus.group.id),
            status: t(`today.recovery.${workout.recovery}`),
          })}
        </p>
      ) : null}
      {strength && !upcoming ? <p className="relative type-caption text-muted-foreground tabular-nums">{strengthLine(i18n, strength.percent, strength.strengths)}</p> : null}
      {/* Ora e sotme ndryshohet nga karta (V76), vetëm para se të nisë stërvitja; në rresht me butonin (V143). */}
      <div className="relative mt-auto flex flex-wrap items-center gap-2">
        <Button variant={upcoming || quiet || welcome ? 'secondary' : 'primary'} size="lg" className="h-auto min-h-button flex-auto py-2 leading-tight whitespace-normal" disabled={workout.exercises === 0} {...starter.buttonProps}>
          {starter.label(action)}
        </Button>
        {mode === 'train' ? <TrainingTimeButton time={view.trainingTime} className="shrink-0 px-1" /> : null}
      </div>
    </section>
  )
}

/**
 * "Mirë se u ktheve" (V43, bordi "Kthimi"): pa faj, stërvitja e radhës dhe çelësi "Seanca e parë më e
 * lehtë" (i ndezur), që i jep seancës së parë 90% të peshës së javës; ruhet vetëm në telefon për sot.
 */
function WelcomeBackCard({ view }: { view: TodayView }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const starter = useStartWorkout()
  const [saving, setSaving] = useState(false)
  const back = view.welcomeBack!
  const { workout, mode } = view
  const plan = view.snapshot!.plan
  const today = isTrainingMode(view)
  const first = workout?.first
  const example =
    first && first.weightKg !== null && first.weekKg !== null
      ? t('today.back.lighterExample', { exercise: first.name, weight: formatWeightNumber(fmt, first.weightKg, weightUnit.get()), reps: repsText(first.target), week: formatWeightNumber(fmt, first.weekKg, weightUnit.get()) })
      : null
  const detail = back.lighter ? (example ?? t('today.back.lighterOn')) : t('today.back.lighterOff')

  return (
    <>
      <section id="sot-workout" aria-labelledby="today-back" className={cn(surfaceClass, 'relative flex shrink-0 flex-col gap-3 overflow-hidden rounded-xl p-4')}>
        <h2 id="today-back" className="type-display-m">
          {t('today.back.title')}
        </h2>
        <p className="type-body-l text-foreground">{t(back.restarted ? (back.programmeOnly ? 'pause.welcomeRestarted' : 'today.back.textRestarted') : back.programmeOnly ? 'pause.welcome' : 'today.back.text', { count: back.days })}</p>
        <div className="flex flex-col gap-1">
          <span className="type-caption text-muted-foreground tabular-nums">{whenLine(view, i18n)}</span>
          <span className="type-title">{programDayName(t, plan.dayName, view.snapshot!.template)}</span>
          {workout ? (
            <span className="type-caption text-muted-foreground tabular-nums">
              {t('today.exercises', { count: workout.exercises })} · {t('today.minutes', { minutes: workout.minutes })}
            </span>
          ) : null}
        </div>
        {/* Te një javë e lehtë (V234) pesha është 90% tashmë: çelësi nuk do të ndryshonte gjë. */}
        {plan.light ? <p className="type-caption text-muted-foreground tabular-nums">{t('lightweek.today')}</p> : null}
        <label hidden={plan.light} className="flex min-h-[52px] cursor-pointer items-center gap-3 border-t border-border pt-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong">{t('today.back.lighter')}</span>
            <span className="type-caption text-muted-foreground tabular-nums">{detail}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={back.lighter}
            disabled={saving}
            onChange={(event) => {
              setSaving(true)
              void setLighterFirstSession(store, event.currentTarget.checked).finally(() => setSaving(false))
            }}
            className="peer sr-only"
          />
          {/* Si çelësat e Cilësimeve: i ndezur në bojë, me dorezën në ngjyrën e kartës (150 ms). */}
          <span
            aria-hidden
            className="flex h-8 w-[52px] shrink-0 items-center rounded-pill border-2 border-muted-foreground p-[3px] transition-colors duration-150 ease-out peer-checked:justify-end peer-checked:border-foreground peer-checked:bg-foreground peer-checked:*:bg-surface"
          >
            <span className="size-5 rounded-pill bg-muted-foreground" />
          </span>
        </label>
        <Button variant={today ? 'primary' : 'secondary'} size="lg" className="w-full" disabled={!workout || workout.exercises === 0} {...starter.buttonProps}>
          {starter.label(mode === 'session' ? t('today.resume') : t('today.start'))}
        </Button>
      </section>
      {starter.sheet}
    </>
  )
}

// Drejtimi A (05.12.2026): stërvitja si kartë, jo si rresht pa sfond, që të duket si gjëja kryesore e ditës.
const ROW_CLASS = cn(surfaceClass, 'flex min-h-row items-center gap-3 rounded-xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')

// Brenda kartës së kapërcimit (V210): pjesë e saj, jo kartë më vete.
const EMBEDDED_ROW_CLASS = 'flex min-h-row items-center gap-3 border-t border-border pt-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

function WorkoutRowBody({ caption, title, detail, done }: { caption: string; title: string; detail: string; done?: boolean }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="type-caption text-muted-foreground tabular-nums">{caption}</span>
        {/* E bëra rri më e qetë se e radhës: titulli i saj nuk konkurron me stërvitjen që vjen. */}
        <span className={done ? 'type-body-strong' : 'type-display-s'}>{title}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{detail}</span>
      </span>
      {done ? <Icon name="zgjedhur" size={20} className="shrink-0 text-muted-foreground" /> : null}
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </>
  )
}

/** "Ktheje" (V210): e bën stërvitjen e kapërcyer sërish të radhës; dy prekje nuk bëjnë dy kthime. */
function RestoreButton({ sessionId }: { sessionId: string }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const blocked = useLocalQuery(() => restoreBlocked(store, sessionId), [sessionId])
  return (
    <>
      {blocked ? <p className="type-caption text-muted-foreground">{t('programme.restoreBlocked')}</p> : null}
      <Button
        variant="secondary"
        size="lg"
        className="w-full"
        disabled={busy || blocked}
        onClick={() => {
          setBusy(true)
          void restoreSkipped(store, sessionId).finally(() => setBusy(false))
        }}
      >
        {t('today.undoSkip')}
      </Button>
    </>
  )
}

/**
 * Pas kapërcimit, deri në fund të ditës (V210): karta kryesore thotë çfarë u kapërcye, me "Ktheje", dhe poshtë
 * stërvitjen e radhës me datën e saj. Pa prush: sot nuk ka veprim kryesor për stërvitjen.
 */
function SkippedCard({ view }: { view: TodayView }) {
  const { t } = useI18n()
  const { sessionId, plan } = view.skipped!
  return (
    <section id="sot-workout" aria-labelledby="today-skipped" className={cn(surfaceClass, 'flex shrink-0 scroll-mt-4 flex-col gap-3 rounded-xl p-4')}>
      <div className="flex flex-col gap-1">
        <h2 id="today-skipped" className="type-display-s">
          {t('today.skippedTitle', { day: plan.dayNumber })}
        </h2>
        <p className="type-caption text-muted-foreground">{programDayName(t, plan.dayName, view.skipped!.template)}</p>
      </div>
      <RestoreButton sessionId={sessionId} />
      <NextWorkoutRow view={view} embedded />
    </section>
  )
}

/** Pauza (V233) në vend të kartës së stërvitjes: deri kur, dhe ku vazhdon programi. Pa prush: sot nuk ka stërvitje. */
function PausedCard({ view }: { view: TodayView }) {
  const { t } = useI18n()
  const { plan, template } = view.snapshot!
  const workout = [t('today.workoutTitle', { day: plan.dayNumber }), programDayName(t, plan.dayName, template)].filter(Boolean).join(' · ')
  return (
    <PauseCard pause={view.paused!}>
      <p className="type-body">{t('pause.next', { workout })}</p>
    </PauseCard>
  )
}

/** "E bërë sot" (V175b): një seancë e mbyllur e sotme (`doneToday`), ose "E bërë dje" pas mesnate (V251f); hap mbylljen e saj. */
function DoneTodayRow({ id, yesterday = false }: { id: string; yesterday?: boolean }) {
  const { t } = useI18n()
  const summary = useLocalQuery(() => sessionSummary(store, id), [id])
  if (!summary) return null
  // Pa kohëzgjatje të matur (V74) vetëm setet.
  const minutes = summary.durationSeconds === null ? null : t('comeback.doneMinutes', { minutes: Math.max(1, Math.round(summary.durationSeconds / 60)) })
  return (
    <Link to={`/seanca/mbyllja/${summary.id}`} className={ROW_CLASS}>
      <WorkoutRowBody
        done
        caption={t(yesterday ? 'today.doneYesterday' : 'comeback.done')}
        title={programDayName(t, summary.dayName, summary.template) || t('term.workout')}
        detail={[minutes, t('comeback.doneSets', { count: summary.workSets })].filter(Boolean).join(' · ')}
      />
    </Link>
  )
}

/**
 * Ditë pushimi ose stërvitja e sotme u bë (bordet "Sot · Pushim", "Sot · Diela"): stërvitja e radhës si rresht me datën,
 * emrin dhe ushtrimet; prekja hap fletën e ditës së saj (vetëm për t'u parë).
 */
function NextWorkoutRow({ view, embedded = false }: { view: TodayView; embedded?: boolean }) {
  const { t, fmt } = useI18n()
  const [, setParams] = useSearchParams()
  const { workout, snapshot, nextDate } = view
  if (!snapshot || snapshot.completed || !workout) return null
  const plan = snapshot.plan
  const tomorrow = nextDate === shiftDate(localDate(view.now), 1)
  const sameWeek = !nextDate || mondayOf(nextDate) === mondayOf(localDate(view.now))
  // Java e re e programit nis me stërvitjen e radhës (bordi "Sot · e diel"): peshat e saj që presin vendimin
  // dalin në rresht; brenda të njëjtës javë rreshti mbetet si te "Sot · Pushim".
  const pending = sameWeek ? 0 : view.pendingWeights
  const line = [
    nextDate ? (tomorrow ? t('today.when.tomorrow') : null) : null,
    nextDate ? fmt.date(atNoon(nextDate)) : null,
    // Java e vet, kur java tjetër kalendarike e nis ose kur kreu mban ende javën e stërvitjeve të bëra (V214).
    newWeek(view, t) ?? (sameWeek ? null : weekShort(t, { ...plan, blockName: plan.blockName ?? '' }, snapshot.template)),
    t('today.workoutTitle', { day: plan.dayNumber }),
  ]
    .filter(Boolean)
    .join(' · ')
  const body = (
    <WorkoutRowBody
      caption={capitalize(line)}
      title={programDayName(t, plan.dayName, snapshot.template)}
      detail={
        pending > 0
          ? [workout.first ? t('today.repsRange', { reps: repsText(workout.first.target) }) : null, t('today.weightsWaiting', { count: pending })].filter(Boolean).join(' · ')
          : `${t('today.exercises', { count: workout.exercises })} · ${t('today.minutes', { minutes: workout.minutes })}`
      }
    />
  )
  const className = embedded ? EMBEDDED_ROW_CLASS : ROW_CLASS
  // Peshat e reja pret vendimin (bordi "Sot · e diel"): i gjithë rreshti hap peshat e javës.
  if (pending > 0) {
    return (
      <Link to="/programi/peshat" className={className}>
        {body}
      </Link>
    )
  }
  return nextDate ? (
    <button
      type="button"
      className={className}
      onClick={() =>
        setParams((current) => {
          const next = new URLSearchParams(current)
          next.set(DAY_PARAM, nextDate)
          return next
        })
      }
    >
      {body}
    </button>
  ) : (
    <Link to="/programi" className={className}>
      {body}
    </Link>
  )
}

/**
 * Modeli 3D i trupit si figurë e kartës (bordi "Sot"): muskujt kryesorë të stërvitjes në prush,
 * kamera te grupi kryesor, i prerë në të djathtë pas tekstit. Vetëm zbukurim: nuk lexohet (fjalët e
 * kartës e thonë); prekja e tij hap Trupin (lidhja sipër tij). Tekstet e ngarkimit nuk shfaqen këtu.
 */
function WorkoutModel({ primary, focus }: { primary: string[]; focus: string[] }) {
  const { t } = useI18n()
  const primaryKey = primary.join(',')
  const keys = useMemo(() => new Set(primaryKey.split(',')), [primaryKey])
  const paint = useCallback((key: string) => (keys.has(key) ? MUSCLE_ROLE.primary.tone : null), [keys])
  return (
    <div aria-hidden className="pointer-events-none absolute -top-2.5 -right-[76px] size-[276px] [&_span]:hidden">
      <Suspense fallback={null}>
        <BodyModel
          className="h-full"
          paint={paint}
          face={focus}
          focus={focus}
          back={facesBack(focus)}
          onBackChange={noop}
          onPick={noop}
          label={t('today.muscles')}
        />
      </Suspense>
    </div>
  )
}

/**
 * "Kapërce këtë stërvitje" (SPEC §4): lidhje e qetë poshtë kartës, vetëm me dorë. Fleta ka dy zgjedhje me nga një fjali
 * (V210): "Shtyje për nesër" (vetëm në ditë stërvitjeje, para setit të parë) dhe "Kapërce".
 */
function SkipWorkout({ view }: { view: TodayView }) {
  const { t, fmt } = useI18n()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const open = params.get('veprim') === 'kaperce'
  const close = () => navigate(-1)
  // Vetëm para setit të parë; e shtyra nuk shtyhet dy herë (karta e saj s'e ka lidhjen).
  const canPostpone = (view.mode === 'train' || (view.mode === 'session' && view.date === localDate(view.now))) && !view.postponed
  const run = (work: () => Promise<unknown>) => {
    setBusy(true)
    void work()
      .then(close)
      .finally(() => setBusy(false))
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setParams({ veprim: 'kaperce' })} className={QUIET_LINK}>
        {t('today.skip')}
      </button>
      {open ? (
        <Sheet title={t('today.skip')} onClose={close}>
          <div className="flex flex-col gap-4">
            {view.snapshot?.picked ? (
              // E zgjedhur vetëm për sot (V242): nesër vjen radha e programit, ndaj kthehet ajo dhe jo shtyrja.
              <SkipChoice label={t('extra.pick.undo')} text={t('extra.pick.undoText')} disabled={busy} onClick={() => run(() => unpickToday(store))} />
            ) : canPostpone ? (
              <SkipChoice
                label={t('today.skip.postpone')}
                text={t('today.skip.postponeText', { date: fmt.date(atNoon(shiftDate(localDate(view.now), 1))) })}
                disabled={busy}
                onClick={() => run(() => postponeWorkout(store, localDate(view.now)))}
              />
            ) : null}
            <SkipChoice label={t('today.skipConfirm')} text={t('today.skipText')} disabled={busy} onClick={() => run(() => skipWorkout(store))} />
            <Button variant="ghost" size="lg" className="w-full" onClick={close}>
              {t('common.cancel')}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  )
}

function SkipChoice({ label, text, disabled, onClick }: { label: string; text: string; disabled: boolean; onClick: () => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" size="lg" className="w-full" disabled={disabled} aria-describedby={id} onClick={onClick}>
        {label}
      </Button>
      <p id={id} className="type-caption text-muted-foreground">
        {text}
      </p>
    </div>
  )
}

/** Pas stërvitjes së fundit (SPEC §4, V185): rezultati i programit, rinisja nga Faza 1, ose një program tjetër. */
function ProgrammeCompleted({ snapshot, skipped }: { snapshot: TrainingSnapshot; skipped: TodayView['skipped'] }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const restartFrom = restartBlock(snapshot.blocks)
  const block = programBlockName(t, restartFrom.name, snapshot.template)
  return (
    <section aria-labelledby="today-completed" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
      <span className="type-caption text-muted-foreground">{programName(t, snapshot.programName, snapshot.template)}</span>
      <h2 id="today-completed" className="type-display-s">
        {t('today.completedTitle')}
      </h2>
      <p className="type-body-l text-foreground">{t('today.completedText', { block })}</p>
      {/* Kapërcimi që e mbylli programin kthehet edhe këtu (V210). */}
      {skipped ? (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="type-body-strong">{t('today.skippedTitle', { day: skipped.plan.dayNumber })}</p>
          <RestoreButton sessionId={skipped.sessionId} />
        </div>
      ) : null}
      {/* Fillimisht çfarë ndryshoi (V185), pastaj çfarë vjen. */}
      <Link to="/programi/rezultati" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}>
        {t('stage.result')}
      </Link>
      <Button
        variant="outline"
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          // Butoni lirohet vetëm kur dështon: pas suksesit karta ikën, dhe një prekje e dytë s'ka ç'të bëjë.
          void restartProgram(store, restartFrom.id).catch(() => setBusy(false))
        }}
      >
        {t('today.restart', { block })}
      </Button>
      <Link to="/programet" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
        {t('today.otherProgramme')}
      </Link>
    </section>
  )
}

function NoProgramme() {
  const { t } = useI18n()
  return (
    <section aria-labelledby="today-no-programme" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
      <h2 id="today-no-programme" className="type-display-s">
        {t('today.noProgrammeTitle')}
      </h2>
      <p className="type-body text-muted-foreground">{t('today.noProgrammeText')}</p>
      <Link to="/programet" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}>
        {t('today.chooseProgramme')}
      </Link>
    </section>
  )
}
