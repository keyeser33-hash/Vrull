import { useRef } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { store, useLocalQuery } from '@/data/app-data'
import { moveDiaryEntries, sameMealOn } from '@/data/meal-move'
import { currentFoodDate, type MealSlot, type NutritionDay } from '@/data/nutrition'
import { mealName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import type { ShowToast } from './meal-sheet'

// "Zhvendos" (V73): një vakt i shënuar gabim shkon te një vakt tjetër i ditës, te dita para saj ose (nga një ditë e
// kaluar) te e sotmja, me një prekje; njoftimi e kthen me "Zhbëj".

export function MoveMealSheet({ day, meal, onClose, onMoved, onToast }: { day: NutritionDay; meal: MealSlot; onClose: () => void; onMoved: () => void; onToast: ShowToast }) {
  const { t, fmt } = useI18n()
  const label = mealName(t, meal.meal, day.meals)
  // Prekja e dytë do t'i lëvizte sërish ushqimet nga vakti i ri, dhe "Zhbëj" i saj nuk do të kthente asgjë.
  const busy = useRef(false)
  const move = (to: { date: string; meal: MealSlot['meal'] }, target: string) => {
    if (busy.current) return
    busy.current = true
    void (async () => {
      const { undo } = await moveDiaryEntries(store, meal.entries.map((entry) => entry.id), to)
      onMoved()
      onToast(t('foodday.move.toast', { meal: label, target }), undo)
    })()
  }
  const today = useLocalQuery(() => currentFoodDate(store, store.now()), [])
  // "Sot" dhe "dje" janë ato të kalendarit; çdo ditë tjetër thuhet me datë, që "Dje" të mos nënkuptojë pardje (V252).
  const calendar = localDate(store.now())
  const dated = (date: string) => fmt.date(new Date(`${date}T12:00:00`))
  const toDay = (date: string) => {
    if (busy.current) return
    busy.current = true
    void (async () => {
      // I njëjti vakt, ose vakti i planit të asaj dite më afër në kohë kur ajo nuk e ka.
      const target = await sameMealOn(store, date, meal)
      const { undo } = await moveDiaryEntries(store, meal.entries.map((entry) => entry.id), { date, meal: target })
      onMoved()
      const when = date === calendar ? t('foodday.move.todayTarget') : date === shiftDate(calendar, -1) ? t('foodday.move.yesterdayTarget') : dated(date)
      onToast(t('foodday.move.toast', { meal: label, target: target === meal.meal ? when : t('foodday.move.dated', { day: when, meal: mealName(t, target, day.meals) }) }), undo)
    })()
  }
  const dayLabel = (date: string) => {
    if (date === calendar) return t('foodday.move.today', { meal: label })
    if (date === shiftDate(calendar, -1)) return t('foodday.move.yesterday', { meal: label })
    const text = dated(date)
    return t('foodday.move.dated', { day: text.charAt(0).toLocaleUpperCase() + text.slice(1), meal: label })
  }
  const previous = shiftDate(day.date, -1)
  // Një ditë e kaluar ofron edhe ditën e sotme të ushqimit.
  const days = today !== undefined && day.date < today ? [today, previous] : [previous]
  return (
    <Sheet title={t('foodday.move.title', { meal: label })} description={t('foodday.move.intro')} onClose={onClose}>
      <ul className="flex shrink-0 flex-col gap-2">
        {day.meals
          .filter((entry) => entry.meal !== meal.meal)
          .map((entry) => {
            const name = mealName(t, entry.meal, day.meals)
            return (
              <li key={entry.meal}>
                <Button variant="secondary" size="lg" className="w-full justify-between normal-case" onClick={() => move({ date: day.date, meal: entry.meal }, name)}>
                  <span>{name}</span>
                  <span className="font-text text-sm font-medium tracking-normal text-muted-foreground tabular-nums">{entry.time}</span>
                </Button>
              </li>
            )
          })}
        {days.map((date) => (
          <li key={date}>
            <Button variant="outline" size="lg" className="h-auto min-h-14 w-full justify-between py-2 text-left whitespace-normal normal-case" onClick={() => toDay(date)}>
              <span>{dayLabel(date)}</span>
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
