import { templateOf } from '@/data/program-template'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router'
import { FoodTile } from '@/components/food/food-tile'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { readDailyChoice } from '@/data/daily-state'
import { readMissedInput } from '@/data/missed-day'
import { type MealSlot, type NutritionDay, type SupplementHour, logTemplateMeal, sessionsOfDay } from '@/data/nutrition'
import { readSchedule, setMealSkipped, trainingTimeOn } from '@/data/schedule-settings'
import { setSupplementTaken } from '@/data/supplements'
import { isFree } from '@/data/session-days'
import type { LocalRow } from '@/data/tables'
import { freeDayName, trainingSnapshot } from '@/data/training'
import { foodName, mealName, nameInSentence, portionText, programDayName, programWeekLabel, supplementName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { kcalText, relativeTime } from '@/routes/nutrition-format'
import { shiftDate } from '@/lib/calendar'
import { foodDate, minutesInFoodDay } from '@/nutrition/food-day'
import type { MealKey } from '@/nutrition/meals'
import { isMissed, isTrainingDay } from '@/program/missed-day'
import { clockText } from '@/today/rhythm'
import { logWithUndo } from './meal-actions'
import { planNames } from './plan-names'
import type { ShowToast } from './meal-sheet'
import { SupplementChip } from './supplement-chip'

// Vija e kohës "Dita" (SPEC §0.3h, bordet "Ushqimi · Dita", "Mbrëmje", "Regjistruar"): çdo vakt në një rresht me orën dhe
// shenjën në shinë. Të regjistruarat janë të ngjeshura (emri, një pllakë për çdo regjistrim deri në 5, kcal dhe proteina);
// "Pa regjistruar" ka artikujt e planit dhe "Si në plan" dytësor; i radhësi është i hapur (karta me prushin e vetëm të
// ekranit); ato që vijnë janë të zbehta me artikujt në një rresht; në ditë stërvitjeje vjen rreshti i stërvitjes, dhe
// çdo stërvitje e lirë e ditës ka të vetin (V231).

const MAX_TILES = 5

function Row({ time, strong = false, marker, children }: { time: string; strong?: boolean; marker: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-1.5">
      <span className={cn('w-10 shrink-0 pt-5 text-[13px] leading-[1.35] tabular-nums', strong ? 'font-bold text-foreground' : 'font-medium text-muted-foreground')}>{time}</span>
      <span aria-hidden className="relative flex w-6 shrink-0 justify-center self-stretch">
        <span className="absolute inset-y-0 w-0.5 bg-border" />
        <span className="relative mt-[18px] flex h-[22px] items-center">{marker}</span>
      </span>
      {children}
    </li>
  )
}

const dot = {
  done: (
    <span className="flex size-[18px] items-center justify-center rounded-pill bg-foreground text-background">
      <Icon name="zgjedhur" size={12} />
    </span>
  ),
  missed: <span className="size-3.5 rounded-pill border-2 border-dashed border-muted-foreground bg-background" />,
  next: <span className="size-3.5 rounded-pill border-[3px] border-ember-text bg-background" />,
  todo: <span className="size-2.5 rounded-pill border-2 border-muted-foreground bg-background" />,
  skipped: <span className="size-2.5 rounded-pill bg-muted-foreground" />,
  workout: (
    <span className="flex size-[22px] items-center justify-center rounded-pill bg-surface-2 text-muted-foreground">
      <Icon name="programi" size={14} />
    </span>
  ),
}

export function DayTimeline({
  day,
  now,
  onOpen,
  onToast,
  after,
}: {
  day: NutritionDay
  now: Date
  onOpen: (meal: MealKey) => void
  onToast: ShowToast
  /** "A e dije?" pas regjistrimit (§0.3e): karta poshtë vaktit ku u regjistrua ushqimi. */
  after?: { meal: MealKey; node: ReactNode } | null
}) {
  const i18n = useI18n()
  const { t } = i18n
  const workouts = useLocalQuery(() => dayWorkouts(day), [day.date, day.dayType, day.isToday]) ?? []
  // Sipas orës: vaktet, orët e suplementeve jashtë planit (V198) dhe stërvitjet. Në të njëjtën orë vakti del i pari; karta
  // "A e dije?" rri me vaktin e saj.
  const rows = [
    ...day.meals.map((meal) => ({
      minutes: meal.minutes,
      nodes: [
        <MealRow key={meal.meal} day={day} meal={meal} now={now} onOpen={onOpen} onToast={onToast} />,
        ...(after && after.meal === meal.meal
          ? [
              <li key="fact" className="py-2">
                {after.node}
              </li>,
            ]
          : []),
      ],
    })),
    ...day.supplementHours.map((hour) => ({ minutes: hour.minutes, nodes: [<SupplementRow key={hour.meal} date={day.date} hour={hour} onToast={onToast} />] })),
    ...workouts.map((workout) => ({ minutes: workout.minutes, nodes: [<WorkoutRow key={workout.key} day={day} now={now} workout={workout} />] })),
  ]
    .sort((a, b) => a.minutes - b.minutes)
    .flatMap((entry) => entry.nodes)
  return (
    <section aria-labelledby="day-title" className="flex flex-col">
      <h2 id="day-title" className="type-label text-muted-foreground">
        {t('food.day')}
      </h2>
      <ol className="mt-1 flex list-none flex-col p-0">{rows}</ol>
    </section>
  )
}

/** Ora e suplementeve që nuk është vakt (V198): pa ushqim; çipat i shënojnë aty. */
function SupplementRow({ date, hour, onToast }: { date: string; hour: SupplementHour; onToast: ShowToast }) {
  const { t } = useI18n()
  const name = mealName(t, hour.meal)
  const done = hour.supplements.every((item) => item.taken)
  const take = (id: string, taken: boolean) => setSupplementTaken(store, { date, supplementId: id, meal: hour.meal }, taken)
  return (
    <Row time={hour.time} marker={done ? dot.done : dot.todo}>
      <div role="group" aria-label={t('foodday.supp.group', { meal: name, time: hour.time })} className="flex min-w-0 flex-1 flex-col gap-1.5 py-3">
        <span className="text-[15px] leading-5 font-medium text-muted-foreground">{name}</span>
        <span className="flex flex-wrap gap-2">
          {hour.supplements.map((item) => (
            <SupplementChip
              key={item.id}
              item={item}
              onToggle={() => {
                void take(item.id, !item.taken)
                if (!item.taken) onToast(t('foodday.supp.toast', { name: supplementName(t, item.name) }), () => take(item.id, false))
              }}
            />
          ))}
        </span>
      </div>
    </Row>
  )
}

function MealRow({ day, meal, now, onOpen, onToast }: { day: NutritionDay; meal: MealSlot; now: Date; onOpen: (meal: MealKey) => void; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, lang } = i18n
  const name = mealName(t, meal.meal, day.meals)
  if (meal.status === 'done') {
    const kcal = kcalText(i18n, meal.totals.kcal)
    const protein = Math.round(meal.totals.proteinG)
    return (
      <Row time={meal.time} marker={dot.done}>
        <button
          type="button"
          aria-label={t('foodday.row.logged', { meal: name, time: meal.time, kcal, protein })}
          onClick={() => onOpen(meal.meal)}
          className="flex min-h-[60px] min-w-0 flex-1 items-center gap-2.5 py-3 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[15px] leading-5 font-semibold">{name}</span>
            <span aria-hidden className="flex gap-1">
              {meal.entries.slice(0, MAX_TILES).map((entry) => (
                <FoodTile key={entry.id} size="xs" names={[entry.name]} />
              ))}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
            <span className="text-[15px] leading-5 font-semibold">{kcal} kcal</span>
            <span className="text-[13px] leading-[1.35] text-muted-foreground">{t('foodday.protein', { protein })}</span>
          </span>
        </button>
      </Row>
    )
  }
  // Dita e sotme: vakti i radhës është karta në krye të faqes (V149); këtu mbetet rresht i thjeshtë me shenjën.
  if (meal.status === 'next' && day.isToday) {
    const names = meal.template.length > 0 ? planNames(t, lang, meal) : ''
    return (
      <Row time={meal.time} strong marker={dot.next}>
        <button type="button" aria-label={t('foodday.row.next', { meal: name, time: meal.time })} onClick={() => onOpen(meal.meal)} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2.5 text-left">
          <span className="text-[15px] leading-5 font-semibold">{name}</span>
          <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{names ? `${t('food.status.next')} · ${names}` : t('food.status.next')}</span>
        </button>
      </Row>
    )
  }
  if (meal.status === 'next') return <NextMeal day={day} meal={meal} now={now} onOpen={onOpen} onToast={onToast} />
  if (meal.status === 'skipped') {
    return (
      <Row time={meal.time} marker={dot.skipped}>
        <span className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2.5">
          <button type="button" aria-label={t('foodday.row.skipped', { meal: name, time: meal.time })} onClick={() => onOpen(meal.meal)} className="flex min-h-touch min-w-0 flex-1 flex-col justify-center gap-0.5 text-left">
            <span className="text-[15px] leading-5 font-medium text-muted-foreground">{name}</span>
            <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{t('foodday.skipped')}</span>
          </button>
          <Button variant="ghost" className="px-3 text-sm" aria-label={t('foodday.unskipFor', { meal: name })} onClick={() => void setMealSkipped(store, day.date, meal.meal, false)}>
            {t('foodday.unskip')}
          </Button>
        </span>
      </Row>
    )
  }
  const names = meal.template.length > 0 ? planNames(t, lang, meal) : ''
  if (meal.status === 'missed') {
    return (
      <Row time={meal.time} marker={dot.missed}>
        <span className="flex min-h-16 min-w-0 flex-1 items-center gap-2.5 py-2.5">
          <button type="button" aria-label={t('foodday.row.unlogged', { meal: name, time: meal.time })} onClick={() => onOpen(meal.meal)} className="flex min-h-touch min-w-0 flex-1 flex-col justify-center gap-0.5 text-left">
            <span className="text-[15px] leading-5 font-semibold">{name}</span>
            <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{names ? t('foodday.unloggedWith', { items: names }) : t('food.status.missed')}</span>
          </button>
          {meal.template.length > 0 ? (
            <AsPlanButton
              name={name}
              log={async () => {
                const { kcal, undo } = await logWithUndo(store, day.date, meal.meal, () => logTemplateMeal(store, day.date, meal.meal))
                onToast(t('foodday.added', { meal: name, kcal: Math.round(kcal) }), undo)
                return kcal
              }}
            />
          ) : null}
        </span>
      </Row>
    )
  }
  return (
    <Row time={meal.time} marker={dot.todo}>
      <button type="button" aria-label={t('foodday.row.upcoming', { meal: name, time: meal.time })} onClick={() => onOpen(meal.meal)} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2.5 text-left">
        <span className="text-[15px] leading-5 font-medium text-muted-foreground">{name}</span>
        {names ? <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{names}</span> : null}
      </button>
    </Row>
  )
}

/**
 * "Si në plan" i një vakti të kaluar pa shënuar. Drejtimi A (05.12.2026): buton i qetë (i mbushur, pa shkronja të mëdha),
 * që prushi i vaktit të radhës të mbetet i vetmi veprim i fortë i ditës. Mbetet i ndalur derisa rreshti të ndërrohet, që
 * prekja e dytë të mos e shënojë vaktin dy herë; hapet përsëri vetëm kur s'u shkrua gjë.
 */
function AsPlanButton({ name, log }: { name: string; log: () => Promise<number> }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="secondary"
      ground="page"
      className="px-3 font-text text-sm font-semibold tracking-normal normal-case"
      aria-label={t('foodday.asPlanFor', { meal: name })}
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void log().then(
          (kcal) => {
            if (kcal === 0) setBusy(false)
          },
          () => setBusy(false),
        )
      }}
    >
      {t('food.quick.plan')}
    </Button>
  )
}

/** Vakti i radhës i hapur: artikujt e planit me porcionin, suplementet e vaktit, "Si në plan" (prushi) dhe "Ndrysho". */
function NextMeal({ day, meal, now, onOpen, onToast }: { day: NutritionDay; meal: MealSlot; now: Date; onOpen: (meal: MealKey) => void; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const [busy, setBusy] = useState(false)
  const name = mealName(t, meal.meal, day.meals)
  const heading = day.isToday ? t('foodday.nextIn', { span: relativeTime(i18n, meal.minutes, minutesInFoodDay(now, day.date)) }) : t('food.status.next')
  const supplements = [...new Set(meal.supplements.map((item) => supplementName(t, item.name)))]
  return (
    <Row time={meal.time} strong marker={dot.next}>
      <section aria-labelledby="next-meal" className={cn(surfaceClass, 'my-1.5 mb-2 flex min-w-0 flex-1 flex-col gap-2.5 rounded-xl p-3.5')}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] leading-[1.35] font-semibold text-ember-text">{heading}</span>
          {meal.template.length > 0 ? (
            <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{t('foodday.nextTotals', { kcal: kcalText(i18n, meal.templateTotals.kcal), protein: Math.round(meal.templateTotals.proteinG) })}</span>
          ) : null}
        </div>
        <h2 id="next-meal" className="-mt-1 type-display-s">
          {name}
        </h2>
        {meal.template.length > 0 ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {meal.template.map((line, index) => (
              <li key={`${line.food}-${index}`} className="flex min-h-10 items-center gap-2.5">
                <FoodTile size="sm" names={[line.name]} />
                <span className="min-w-0 flex-1 text-[15px] leading-5">{foodName(t, { name: line.name, sourceId: line.sourceId })}</span>
                <span className="shrink-0 text-sm leading-5 whitespace-nowrap text-muted-foreground">{portionText(t, fmt, line.portion)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 type-caption text-muted-foreground">{t('food.noTemplate')}</p>
        )}
        {supplements.length > 0 ? (
          <span className="text-[13px] leading-[1.35] text-muted-foreground">{t('foodday.with', { names: supplements.map((item) => nameInSentence(item, lang)).join(', ') })}</span>
        ) : null}
        <div className="flex gap-2">
          <Button
            variant="primary"
            size="lg"
            className="min-w-0 flex-1 px-3"
            disabled={busy || meal.template.length === 0}
            onClick={() => {
              setBusy(true)
              void (async () => {
                const { kcal, undo } = await logWithUndo(store, day.date, meal.meal, () => logTemplateMeal(store, day.date, meal.meal))
                onToast(t('foodday.added', { meal: name, kcal: Math.round(kcal) }), undo)
              })().finally(() => setBusy(false))
            }}
          >
            {t('food.quick.plan')}
          </Button>
          <Button variant="outline" size="lg" className="px-4" onClick={() => onOpen(meal.meal)}>
            {t('food.edit')}
          </Button>
        </div>
      </section>
    </Row>
  )
}

interface DayWorkout {
  /** `programme`, ose id-ja e një stërvitjeje të lirë. */
  key: string
  time: string
  /** Minutat nga mesnata e ditës së ushqimit. */
  minutes: number
  /** Pa seancë, ditë stërvitjeje e humbur po të ketë mbaruar (V38, me një program të hapur). */
  missable: boolean
  /** Seanca e asaj date (e mbyllur e fundit, ose e hapura); null kur s'ka. */
  session: { id: string; done: boolean; dayNumber: number | null; dayName: string | null; template: string | null } | null
  /** Stërvitja e kapërcyer atë ditë (V210): numri i saj; null kur s'ka. */
  skipped: number | null
  /** Stërvitja e radhës së programit; vlen vetëm për sot pa seancë. */
  next: (Parameters<typeof programWeekLabel>[1] & { dayNumber: number; template: string | null }) | null
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Sa larg nisjes mund të shkruhet seti i parë që ora e nisjes të jetë e matur. */
const SET_NEAR_START_MS = 6 * 3_600_000

/** Kur nisi një seancë, për rreshtin e saj; ora e planit kur `started_at` nuk është e matur. */
async function workoutTime(schedule: Awaited<ReturnType<typeof readSchedule>>, date: string, row?: LocalRow): Promise<Pick<DayWorkout, 'time' | 'minutes'>> {
  const at = row?.started_at ? new Date(String(row.started_at)) : null
  const done = row?.status === 'completed'
  const ended = done && row.ended_at ? new Date(String(row.ended_at)) : null
  // Nisja e barabartë me mbylljen: e shënuar pas palestrës ("E bëra, po e shënoj").
  const noted = !!at && !!ended && ended.getTime() === at.getTime()
  // `started_at` është orë e vërtetë vetëm kur setet u shkruan afër saj. Për një datë tjetër ajo sajohet (12:00) dhe
  // setet shkruhen orë më vonë; kur mbyllet stërvitja nuk ka rëndësi.
  const written = at && row ? (await store.where('set_logs', 'session_id', row.id)).map((set) => Date.parse(String(set.created_at))).sort((a, b) => a - b) : []
  const set = noted ? written.at(-1) : written[0]
  const real = !!at && foodDate(at, schedule.wakeTime) === date && (set === undefined || Math.abs(set - at.getTime()) < SET_NEAR_START_MS) && (!done || (!!ended && ended >= at))
  const planTime = trainingTimeOn(schedule, date)
  let planMinutes = toMinutes(planTime)
  if (planMinutes < toMinutes(schedule.wakeTime) - 60) planMinutes += 1440
  // Një stërvitje e shënuar sot ndodhi para shënimit: ora e planit, ose ajo e shënimit kur është më herët.
  const started = real && (!noted || minutesInFoodDay(at, date) < planMinutes) ? at : null
  return started ? { time: clockText(started.getHours() * 60 + started.getMinutes()), minutes: minutesInFoodDay(started, date) } : { time: planTime, minutes: planMinutes }
}

/**
 * Stërvitjet e një date te "Dita" (V207): ajo e programit, dhe çdo e lirë me rreshtin e vet (V231). E lira nuk e zë vendin e
 * asaj të programit, që te Sot mbetet për më vonë. Në ditë pushimi një rresht del vetëm për një seancë të bërë.
 */
async function dayWorkouts({ date, dayType, isToday }: Pick<NutritionDay, 'date' | 'dayType' | 'isToday'>): Promise<DayWorkout[]> {
  const [schedule, sessions] = await Promise.all([readSchedule(store), sessionsOfDay(store, date)])
  const trainingDay = dayType === 'training'
  const free = sessions.filter((row) => isFree(row) && (row.status === 'completed' || (row.status === 'in_progress' && trainingDay)))
  const rows = await Promise.all(
    free.map(async (row): Promise<DayWorkout> => ({
      key: row.id,
      ...(await workoutTime(schedule, date, row)),
      missable: false,
      session: { id: row.id, done: row.status === 'completed', dayNumber: null, dayName: await freeDayName(store, row.id), template: null },
      skipped: null,
      next: null,
    })),
  )
  const own = await programmeWorkout(schedule, date, sessions.filter((row) => !isFree(row)), { trainingDay, isToday, freeDay: free.length > 0 })
  return own ? [...rows, own] : rows
}

/** Rreshti i stërvitjes së programit; null kur dita s'e ka. `sessions`: vetëm ato të programit. */
async function programmeWorkout(
  schedule: Awaited<ReturnType<typeof readSchedule>>,
  date: string,
  sessions: readonly LocalRow[],
  { trainingDay, isToday, freeDay }: { trainingDay: boolean; isToday: boolean; freeDay: boolean },
): Promise<DayWorkout | null> {
  const ended = (status: string) => sessions.filter((row) => row.status === status).sort((a, b) => String(a.ended_at).localeCompare(String(b.ended_at))).at(-1)
  const done = ended('completed')
  const row = done ?? sessions.find((entry) => entry.status === 'in_progress')
  const missed = await readMissedInput(store)
  // E lira e bën ditën stërvitjeje te ushqimi (V231c), ndaj me të ditën e programit e thotë plani, si te Sot.
  if (!done && !(freeDay && !row ? isTrainingDay(missed, date) : trainingDay)) return null
  // E kapërcyer atë ditë (V210): Sot s'ofron tjetrën për të njëjtën mbrëmje, ndaj as ky rresht.
  const skipped = row ? undefined : ended('skipped')
  const of = row ?? skipped
  const snapshot = of ? null : await trainingSnapshot(store)
  const open = !!snapshot && !snapshot.completed
  // Pas një të lire mbetet vetëm stërvitja e sotme që pritet ende; ajo që nuk u bë atë ditë s'ka çfarë të shtojë.
  if (freeDay && !of && !(isToday && open)) return null
  const days = of?.program_id ? [...(await store.where('program_days', 'program_id', String(of.program_id)))].sort((a, b) => Number(a.position) - Number(b.position)) : []
  const index = days.findIndex((entry) => entry.id === of?.day_id)
  const program = of?.program_id ? await store.get('programs', String(of.program_id)) : undefined
  return {
    key: 'programme',
    ...(await workoutTime(schedule, date, row)),
    // `date` e ka mbaruar apo jo e vendos rreshti; këtu pyetet si e shihte dita pas saj.
    missable: open && isMissed(missed, date, shiftDate(date, 1)) && (await readDailyChoice(store, date))?.choice !== 'tomorrow',
    session: row ? { id: row.id, done: row === done, dayNumber: index >= 0 ? index + 1 : null, dayName: index >= 0 ? String(days[index].name) : null, template: templateOf(program) } : null,
    skipped: skipped ? index + 1 : null,
    next: open ? { ...snapshot.plan, template: snapshot.template } : null,
  }
}

function WorkoutRow({ day, now, workout }: { day: NutritionDay; now: Date; workout: DayWorkout }) {
  const i18n = useI18n()
  const { t } = i18n
  const { time, minutes, session, skipped } = workout
  const nowMinutes = minutesInFoodDay(now, day.date)
  // Një ditë e humbur (V38) e mbaruar: stërvitja nuk u bë. Një ditë që vjen nuk e merr stërvitjen e radhës.
  const missed = workout.missable && !day.isToday && nowMinutes >= 1440
  const plan = !session && skipped === null && day.isToday ? workout.next : null
  const number = session ? session.dayNumber : (plan?.dayNumber ?? null)
  const title = skipped
    ? t('today.skippedTitle', { day: skipped })
    : missed
      ? t('foodday.workout.missed')
      : number === null
        ? t('foodday.workout')
        : t('today.workoutTitle', { day: number })
  const detail = (
    skipped !== null
      ? []
      : session
      ? [programDayName(t, session.dayName, session.template), t(session.done ? 'foodday.workout.done' : 'foodday.workout.open')]
      : [plan ? programWeekLabel(t, plan, plan.template) : null, day.isToday && minutes > nowMinutes ? relativeTime(i18n, minutes, nowMinutes) : null]
  )
    .filter(Boolean)
    .join(' · ')
  const body = (
    <>
      <span className="text-[15px] leading-5 font-medium text-muted-foreground">{title}</span>
      {detail ? <span className="truncate text-[13px] leading-[1.35] text-muted-foreground">{detail}</span> : null}
    </>
  )
  const box = 'flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2.5'
  return (
    <Row time={time} marker={session?.done ? dot.done : dot.workout}>
      {session ? (
        <Link to={session.done ? `/seanca/mbyllja/${session.id}` : '/seanca'} className={box}>
          {body}
        </Link>
      ) : (
        <span className={box}>{body}</span>
      )}
    </Row>
  )
}
