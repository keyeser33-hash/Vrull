import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { activeHabits, habitLogsBetween } from '@/data/habits'
import type { TodayView } from '@/data/today'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { habitsForDay } from '@/progress/habits'
import { HabitSheetHost } from './habit-sheets'
import { HABIT_DATE_PARAM, HABITS_SHEET, useOpenSheet } from './sheet-params'

// Rreshti i zakoneve te Sot (V122): "2 nga 3 zakone", pa prush; prekja hap fletën ku secili zakon shënohet me një prekje.
// Pa zakone për sot rreshti nuk shfaqet (shtimi është te Progresi › Zakonet).

export function TodayHabits({ view }: { view: TodayView }) {
  const { t } = useI18n()
  const open = useOpenSheet()
  const data = useLocalQuery(async () => ({ habits: await activeHabits(store), logs: await habitLogsBetween(store, view.date, view.date) }), [view.date])
  const rows = data ? habitsForDay(data.habits, view.date) : []
  const done = rows.filter((habit) => data?.logs.some((log) => log.habitId === habit.id && log.done)).length
  return (
    <>
      {rows.length > 0 ? (
        <section aria-label={t('habits.title')}>
          <button
            type="button"
            className={cn(surfaceClass, 'flex min-h-row w-full items-center gap-3 rounded-xl px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
            onClick={() => open(HABITS_SHEET, { [HABIT_DATE_PARAM]: view.date })}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="type-caption text-muted-foreground">{t('habits.title')}</span>
              <span className="type-body-strong tabular-nums">{t('habits.today.summary', { done, count: rows.length })}</span>
            </span>
            <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
          </button>
        </section>
      ) : null}
      <HabitSheetHost />
    </>
  )
}
