import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { isTrainingMode, type TodayView } from '@/data/today'
import { isAddedAfter } from '@/data/session-days'
import { settingsRow } from '@/data/settings-row'
import { programDayName, programName, weekdayInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { useSuggestionPending } from './readiness-suggestion-state'
import { useStartWorkout } from './start-workout'
import { firstWeek, type FirstWeek, type FirstWeekInput, type FirstWeekWhen, inFirstWeek } from '@/today/first-week'

// "Mirë se erdhe" (V104, bordi "Sot, dita e parë"): tri hapa për javën e parë, në krye të Sot. Ikën kur
// mbarojnë ose pas 7 ditësh. Në ditën e stërvitjes, para seancës, butoni i saj është "Fillo stërvitjen" në
// prush (V160), sepse karta e stërvitjes nuk duket pa lëvizur faqen; karta e stërvitjes e mban pa prush.

/** Çfarë i duhet kartës nga baza lokale, përveç pamjes së Sot (ora vjen nga pamja). */
async function readFirstWeek(view: TodayView): Promise<FirstWeek | null> {
  const settings = await settingsRow(store)
  const onboardedAt = typeof settings?.onboarded_at === 'string' ? settings.onboarded_at : null
  // Pas javës së parë karta s'del: stërvitjet dhe ditari nuk lexohen fare.
  if (!view.snapshot || !inFirstWeek(onboardedAt, view.now)) return null
  const [sessions, diary] = await Promise.all([store.all('workout_sessions'), store.all('diary_entries')])
  const plan = view.snapshot && !view.snapshot.completed ? view.snapshot.plan : null
  const today = isTrainingMode(view)
  const date = today ? localDate(view.now) : view.nextDate
  const time = today ? view.trainingTime : view.nextTime
  const input: FirstWeekInput = {
    onboardedAt,
    now: view.now,
    hasClosedWorkout: sessions.some((row) => row.status === 'completed' && !isAddedAfter(row)),
    hasFood: diary.length > 0,
    programmeName: view.snapshot?.programName ?? null,
    workout: plan && view.workout && date && time ? { date, time, dayName: plan.dayName, exercises: view.workout.exercises, minutes: view.workout.minutes } : null,
    nextMeal: view.food.next?.meal ?? null,
  }
  return firstWeek(input)
}

const useFirstWeek = (view: TodayView) => useLocalQuery(() => readFirstWeek(view), [view.now.getTime(), view.mode, view.nowMinutes, view.snapshot?.programId])

/** A e nis karta "Mirë se erdhe" stërvitjen e sotme (V160): dita e stërvitjes, para seancës, pa sugjerim gatishmërie. */
const startsToday = (card: FirstWeek | null | undefined, view: TodayView, quiet: boolean) =>
  Boolean(card && !quiet && view.mode === 'train' && !view.postponed && !card.steps.workout && card.workout?.when.kind === 'today' && (view.workout?.exercises ?? 0) > 0)

/** Për kartën e stërvitjes: kur karta e javës së parë e ka prushin, butoni i saj del pa prush. */
export function useWelcomeStarts(view: TodayView, quiet: boolean): boolean {
  return startsToday(useFirstWeek(view), view, quiet)
}

export function FirstWeekCard({ view }: { view: TodayView }) {
  const card = useFirstWeek(view)
  const quiet = useSuggestionPending(view)
  if (!card) return null
  return <Card card={card} starts={startsToday(card, view, quiet)} firstEver={view.firstEver} template={view.snapshot?.template ?? null} lateNight={view.date < localDate(view.now)} />
}

function Mark({ done, n }: { done: boolean; n: number }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        'flex size-[30px] shrink-0 items-center justify-center rounded-pill type-body-strong tabular-nums',
        done ? 'bg-foreground text-surface' : 'border border-subtle',
      )}
    >
      {done ? <Icon name="zgjedhur" size={16} label={t('mytraining.first.done')} /> : n}
    </span>
  )
}

function Card({ card, starts, firstEver, template, lateNight }: { card: FirstWeek; starts: boolean; firstEver: boolean; template: string | null; lateNight: boolean }) {
  const { t, fmt, lang } = useI18n()
  const starter = useStartWorkout()
  const when = (value: FirstWeekWhen) => (value.kind === 'weekday' ? weekdayInSentence(t, lang, value.weekday) : t(`mytraining.first.when.${value.kind}`))
  const { workout } = card
  // Pas mesnate dita e ushqimit është e djeshmja (V46): mëngjesi vjen po sot, ndaj "nesër" nuk thuhet.
  const foodTitle = card.meal ? t(`mytraining.first.log.${card.meal}`) : lateNight ? t('mytraining.first.log.breakfast_1') : t('mytraining.first.foodTomorrow')
  const foodPath = card.meal ? `/ushqimi?vakti=${card.meal}` : '/ushqimi'
  const rows = [
    { n: 1, done: true, title: t('mytraining.first.programme'), detail: programName(t, card.programmeName, template) },
    {
      n: 2,
      done: card.steps.workout,
      title: card.steps.workout ? t('mytraining.first.workoutDone') : workout ? (workout.when.kind === 'today' && workout.when.late ? t('mytraining.first.workoutLate') : t('mytraining.first.workout', { when: when(workout.when), time: workout.time })) : t('mytraining.first.workoutPlain'),
      detail:
        workout && !card.steps.workout
          ? t('mytraining.first.workoutMeta', {
              day: programDayName(t, workout.dayName, template),
              exercises: t('today.exercises', { count: workout.exercises }),
              minutes: t('today.minutes', { minutes: fmt.number(workout.minutes) }),
            })
          : null,
    },
    {
      n: 3,
      done: card.steps.food,
      title: card.steps.food ? t('mytraining.first.foodDone') : foodTitle,
      detail: card.steps.food ? null : t('mytraining.first.foodMeta'),
      to: card.steps.food ? null : foodPath,
    },
  ]
  return (
    <section aria-labelledby="today-first-week" className={cn(surfaceClass, 'flex shrink-0 flex-col gap-2.5 rounded-xl p-4')}>
      <h2 id="today-first-week" className="type-display-s">
        {t('mytraining.first.title')}
      </h2>
      <p className="type-body text-muted-foreground">{t('mytraining.first.intro')}</p>
      <ol aria-label={t('mytraining.first.steps')} className="flex flex-col gap-1">
        {rows.map((row) => {
          const content = (
            <>
              <Mark done={row.done} n={row.n} />
              <span className="flex min-w-0 flex-col">
                <span className="type-body-strong tabular-nums">{row.title}</span>
                {row.detail ? <span className="type-caption text-muted-foreground tabular-nums">{row.detail}</span> : null}
              </span>
            </>
          )
          return (
            <li key={row.n} className="flex min-h-12 items-center">
              {'to' in row && row.to ? (
                <Link to={row.to} className="flex min-h-12 w-full items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
                  {content}
                </Link>
              ) : (
                <span className="flex items-center gap-3">{content}</span>
              )}
            </li>
          )
        })}
      </ol>
      {starts ? (
        <>
          <Button variant="primary" size="lg" className="w-full" {...starter.buttonProps}>
            {starter.label(firstEver ? t('today.startFirst') : t('today.start'))}
          </Button>
          {starter.sheet}
        </>
      ) : (
        <Link to={card.link === 'food' ? foodPath : '/programi'} className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full')}>
          {card.link === 'food' ? foodTitle : t(`mytraining.first.link.${card.link}`)}
        </Link>
      )}
    </section>
  )
}
