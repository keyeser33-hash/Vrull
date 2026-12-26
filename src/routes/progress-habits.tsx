import { useGatedQuery } from '@/components/layout/page-gate'
import { BackHeader } from '@/components/layout/page'
import { LinkRow } from '@/components/layout/list-group'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { activeHabits, habitLogsUpTo } from '@/data/habits'
import { currentFoodDate } from '@/data/nutrition'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { type Habit, type HabitDayState, type HabitLog, habitStreak, habitWeek, MAX_HABITS } from '@/progress/habits'
import { mondayOf } from '@/progress/weekly-goals'
import { Examples, HabitSheetHost } from './habit-sheets'
import { HABIT_ID_PARAM, HABIT_SHEET, useOpenSheet } from './sheet-params'

// Progresi › Zakonet (V122): për çdo zakon emri, vargu i ditëve rresht dhe java me 7 pika; prekja hap fletën e ndryshimit.
// Pa zakone: gjendja bosh me 4 shembuj dhe "Shto zakon" si prushi i vetëm; përndryshe butoni është outline.

async function readHabits(): Promise<{ habits: Habit[]; logs: HabitLog[]; today: string }> {
  const today = await currentFoodDate(store, store.now())
  return { habits: await activeHabits(store), logs: await habitLogsUpTo(store, today), today }
}

const STATE_KEY = {
  done: 'habits.week.done',
  missed: 'habits.week.missed',
  off: 'habits.week.off',
  pending: 'habits.week.pending',
  upcoming: 'habits.week.upcoming',
} as const satisfies Record<HabitDayState, string>

const dotClass: Record<HabitDayState, string> = {
  done: 'bg-foreground text-background',
  missed: 'border border-subtle text-muted-foreground',
  off: 'text-muted-foreground opacity-50',
  pending: 'border-2 border-foreground text-foreground',
  upcoming: 'border border-border text-muted-foreground',
}

export function HabitsPage() {
  const { t, fmt } = useI18n()
  const openSheet = useOpenSheet()
  const openHabit = (id?: string) => openSheet(HABIT_SHEET, id ? { [HABIT_ID_PARAM]: id } : {})
  const data = useLocalQuery(readHabits, [])
  const habits = data?.habits ?? []
  const full = habits.length >= MAX_HABITS
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('habits.title')} back={t('body.backToProgress')} fallback="/progresi" />
      {data && habits.length === 0 ? (
        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-col gap-3">
            <h2 className="type-display-l">{t('habits.empty.title')}</h2>
            <p className="type-body text-muted-foreground">{t('habits.empty.intro')}</p>
          </div>
          <Examples />
          <Button variant="primary" size="xl" onClick={() => openHabit()}>
            {t('habits.add')}
          </Button>
        </div>
      ) : null}
      {data && habits.length > 0 ? (
        <>
          <ul className="flex flex-col gap-3">
            {habits.map((habit) => {
              const streak = habitStreak(habit, data.logs, data.today)
              const week = habitWeek(habit, data.logs, mondayOf(data.today), data.today)
              return (
                <li key={habit.id}>
                  <button
                    type="button"
                    onClick={() => openHabit(habit.id)}
                    className={cn(surfaceClass, 'flex min-h-row w-full flex-col gap-2.5 rounded-xl px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
                  >
                    <span className="flex flex-col">
                      <span className="type-body-strong">{habit.name}</span>
                      <span className="type-caption text-muted-foreground tabular-nums">{streak > 0 ? t('habits.streak', { count: streak }) : t('habits.streak.none')}</span>
                    </span>
                    <span className="grid grid-cols-7 gap-1.5">
                      {week.map((day) => {
                        const label = fmt.weekday(new Date(`${day.date}T12:00:00`))
                        return (
                          <span key={day.date} role="img" aria-label={t(STATE_KEY[day.state], { day: label })} className="flex flex-col items-center gap-1">
                            <span className={cn('flex size-7 items-center justify-center rounded-pill', dotClass[day.state])}>
                              {day.state === 'done' ? <Icon name="zgjedhur" size={16} /> : null}
                            </span>
                            <span aria-hidden className={cn('type-caption tabular-nums', day.today ? 'text-foreground' : 'text-muted-foreground')}>
                              {fmt.number(Number(day.date.slice(8)))}
                            </span>
                          </span>
                        )
                      })}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Button variant="outline" size="xl" disabled={full} onClick={() => openHabit()}>
            {t('habits.add')}
          </Button>
          {full ? <p className="type-caption text-muted-foreground">{t('habits.limit', { count: MAX_HABITS })}</p> : null}
        </>
      ) : null}
      <HabitSheetHost />
    </div>
  )
}

/** Rreshti te Progresi që hap këtë faqe: "3 zakone · 5 ditë rresht", ose "Shto zakonin e parë". */
export function HabitsRow() {
  const { t } = useI18n()
  const data = useGatedQuery(readHabits, [])
  if (!data) return null
  if (data.habits.length === 0) return <LinkRow to="/progresi/zakonet" label={t('habits.title')} detail={t('habits.row.first')} />
  const best = Math.max(...data.habits.map((habit) => habitStreak(habit, data.logs, data.today)))
  const count = t('habits.count', { count: data.habits.length })
  return <LinkRow to="/progresi/zakonet" label={t('habits.title')} detail={best > 0 ? `${count} · ${t('habits.streak', { count: best })}` : count} />
}
