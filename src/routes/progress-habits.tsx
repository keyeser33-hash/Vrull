import { useGatedQuery } from '@/components/layout/page-gate'
import { BackHeader } from '@/components/layout/page'
import { LinkRow } from '@/components/layout/list-group'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { activeHabits, habitLogsUpTo, setHabitDone } from '@/data/habits'
import { currentFoodDate } from '@/data/nutrition'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { useToday } from '@/lib/use-today'
import { cn } from '@/lib/cn'
import { type Habit, type HabitDayState, type HabitLog, habitStreak, habitWeek, MAX_HABITS } from '@/progress/habits'
import { mondayOf } from '@/progress/weekly-goals'
import { Examples, HabitSheetHost } from './habit-sheets'
import { HABIT_ID_PARAM, HABIT_SHEET, useOpenSheet } from './sheet-params'

// Progresi › Zakonet (V122): për çdo zakon emri, vargu i ditëve rresht dhe java me 7 pika; emri hap fletën e ndryshimit,
// dhe rrathët e sotëm dhe të djeshëm e shënojnë ditën (V222).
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
  const { t, fmt, lang } = useI18n()
  const openSheet = useOpenSheet()
  const openHabit = (id?: string) => openSheet(HABIT_SHEET, id ? { [HABIT_ID_PARAM]: id } : {})
  const day = useToday()
  const data = useLocalQuery(readHabits, [day])
  const habits = data?.habits ?? []
  const full = habits.length >= MAX_HABITS
  const yesterday = data ? shiftDate(data.today, -1) : ''
  // Java nga e hëna; të hënën nis nga e diela, që dita e djeshme të preket.
  const from = data ? [mondayOf(data.today), yesterday].sort()[0] : ''
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('habits.title')} back={t('body.backToProgress')} fallback="/progresi" />
      {habits.length > 0 && data?.logs.length === 0 ? <p className="type-caption text-muted-foreground">{t('habits.mark.hint')}</p> : null}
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
              const week = habitWeek(habit, data.logs, from, data.today)
              return (
                <li key={habit.id} aria-label={habit.name} className={cn(surfaceClass, 'flex flex-col gap-1 rounded-xl px-2 py-2')}>
                  <button
                    type="button"
                    onClick={() => openHabit(habit.id)}
                    className="flex min-h-touch w-full items-center gap-3 rounded-md px-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="type-body-strong">{habit.name}</span>
                      <span className="type-caption text-muted-foreground tabular-nums">{streak > 0 ? t('habits.streak', { count: streak }) : t('habits.streak.none')}</span>
                    </span>
                    <Icon name="edito" size={18} label={t('habits.edit')} className="shrink-0 text-muted-foreground" />
                  </button>
                  <div className="grid grid-cols-7">
                    {week.map((day) => {
                      const date = new Date(`${day.date}T12:00:00`)
                      // Vetëm sot dhe dje preken, dhe jo dita kur zakoni nuk vlen.
                      const markable = (day.date === data.today || day.date === yesterday) && day.state !== 'off'
                      const done = day.state === 'done'
                      const spoken = fmt.date(date)
                      const face = (
                        <>
                          <span className={cn('flex size-7 items-center justify-center rounded-pill', markable && !done ? dotClass.pending : dotClass[day.state])}>
                            {done ? <Icon name="zgjedhur" size={16} /> : null}
                          </span>
                          <span aria-hidden className={cn('type-caption tabular-nums', day.today ? 'text-foreground' : 'text-muted-foreground')}>
                            {fmt.number(date.getDate())}
                          </span>
                        </>
                      )
                      return markable ? (
                        <button
                          key={day.date}
                          type="button"
                          aria-pressed={done}
                          aria-label={t(done ? 'habits.mark.done' : 'habits.mark.notDone', { day: spoken.charAt(0).toLocaleUpperCase(lang) + spoken.slice(1) })}
                          onClick={() => void setHabitDone(store, habit.id, day.date, !done)}
                          className="flex min-h-touch min-w-touch flex-col items-center justify-center gap-1 rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                        >
                          {face}
                        </button>
                      ) : (
                        <span key={day.date} role="img" aria-label={t(STATE_KEY[day.state], { day: fmt.weekday(date) })} className="flex flex-col items-center justify-center gap-1">
                          {face}
                        </span>
                      )
                    })}
                  </div>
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
  const day = useToday()
  const data = useGatedQuery(readHabits, [day])
  if (!data) return null
  if (data.habits.length === 0) return <LinkRow to="/progresi/zakonet" label={t('habits.title')} detail={t('habits.row.first')} />
  const best = Math.max(...data.habits.map((habit) => habitStreak(habit, data.logs, data.today)))
  const count = t('habits.count', { count: data.habits.length })
  return <LinkRow to="/progresi/zakonet" label={t('habits.title')} detail={best > 0 ? `${count} · ${t('habits.streak', { count: best })}` : count} />
}
