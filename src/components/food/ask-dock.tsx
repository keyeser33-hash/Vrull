import { type FormEvent, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '@/components/ui/icons'
import type { NutritionDay } from '@/data/nutrition'
import { supplementName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { addFoodPath, foodDayPath, mealNow } from '@/nutrition/food-route'
import { readsInBox } from '@/nutrition/free-text'
import { FoodToastBar } from './food-toast'
import type { FoodToast } from './use-food-toast'
import { useMealPhoto } from './use-meal-photo'

// Fusha "Çfarë hëngre?" poshtë, mbi tab-bar-in (SPEC §0.3h, Q2; bordi "Ushqimi · Dita"): Enter dhe butoni bëjnë të njëjtën
// gjë (V206): një sasi ose disa ushqime lexohen menjëherë te Kutia e AI-së, një emër i vetëm shkon te kërkimi i vaktit të
// radhës (`?q=`). Barkodi dhe fotoja punojnë për vaktin e radhës.
// Të gjitha e mbajnë ditën që tregon Ushqimi (V167a).
// Njoftimi me "Zhbëj" del mbi të.

export function AskDock({ day, toast, onClearToast }: { day: NutritionDay; toast: FoodToast | null; onClearToast: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  const meal = mealNow(day) ?? 'lunch'
  const photo = useMealPhoto(day.date, meal, day.meals)
  const value = text.trim()
  const supplements = [...day.meals, ...day.supplementHours].flatMap((slot) => slot.supplements.map((item) => supplementName(t, item.name)))
  const box = readsInBox(value, supplements)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!value) return
    if (box) navigate('/kutia', { state: { text: value, send: true, from: foodDayPath(day), ...(day.isToday ? {} : { date: day.date }) } })
    else navigate(addFoodPath(meal, day, { q: value }))
  }
  const icon = 'flex size-touch shrink-0 items-center justify-center rounded-md text-muted-foreground disabled:opacity-50'
  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+var(--session-strip,0px)+var(--safe-bottom))] z-20 flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-2.5">
      <FoodToastBar toast={toast} onClear={onClearToast} />
      <form aria-label={t('box.dock.label')} onSubmit={submit} className="mx-auto flex w-full max-w-[448px] items-center gap-2">
        <span className="relative flex min-h-[52px] min-w-0 flex-1 items-center rounded-lg border border-subtle bg-surface py-1 pr-0.5 pl-10.5">
          <Icon name="shkendija" size={18} className="absolute top-4 left-3.5 text-data" />
          <label htmlFor={id} className="sr-only">
            {t('foodday.ask.label')}
          </label>
          <input
            id={id}
            type="text"
            enterKeyHint={value && !box ? 'search' : 'send'}
            autoComplete="off"
            value={text}
            placeholder={t('foodday.ask.label')}
            onChange={(event) => setText(event.target.value)}
            className="h-11 min-w-0 flex-1 border-0 bg-transparent type-body-l text-foreground placeholder:text-muted-foreground"
          />
          <button type="button" aria-label={t('foodday.ask.barcode')} className={icon} onClick={() => navigate(addFoodPath(meal, day, { barkod: '1' }))}>
            <Icon name="barkodi-vija" size={20} />
          </button>
          <button type="button" aria-label={t('foodday.ask.photo')} className={icon} disabled={photo.disabled} onClick={photo.open}>
            <Icon name="kamera" size={20} />
          </button>
        </span>
        <button
          type="submit"
          aria-label={t(value && !box ? 'foodday.ask.search' : 'foodday.ask.send')}
          disabled={!value}
          className="flex size-[52px] shrink-0 items-center justify-center rounded-lg border border-surface-border bg-surface text-muted-foreground disabled:opacity-50"
        >
          <Icon name="dergo" size={22} />
        </button>
      </form>
      {photo.input}
    </div>
  )
}
