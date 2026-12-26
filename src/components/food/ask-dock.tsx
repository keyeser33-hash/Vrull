import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { buildIndex, type CatalogIndex } from '@/catalog/search'
import { commonFoods } from '@/catalog/use-catalog'
import { Icon } from '@/components/ui/icons'
import { findsDish } from '@/data/ai-box'
import { store } from '@/data/app-data'
import type { NutritionDay } from '@/data/nutrition'
import { supplementName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { addFoodPath, foodDayPath, mealNow } from '@/nutrition/food-route'
import { joinedOnly, readsInBox } from '@/nutrition/free-text'
import { pageFoot } from '@/lib/page-foot'
import { FoodToastBar } from './food-toast'
import type { FoodToast } from './use-food-toast'
import { useMealPhoto } from './use-meal-photo'

// Fusha "Çfarë hëngre?" poshtë, mbi tab-bar-in (SPEC §0.3h, Q2; bordi "Ushqimi · Dita"): Enter dhe butoni bëjnë të njëjtën
// gjë (V206): një sasi ose disa ushqime lexohen menjëherë te Kutia e AI-së, një emër i vetëm shkon te kërkimi i vaktit të
// radhës (`?q=`). Barkodi dhe fotoja punojnë për vaktin e radhës.
// Të gjitha e mbajnë ditën që tregon Ushqimi (V167a).
// Njoftimi me "Zhbëj" del mbi të.
// Kur vetëm "me"/"with" e çon te kutia dhe ushqimet e tua ose Lista e kanë si një ushqim, shkon te kërkimi (V206).

/** Sa e pret Enter përgjigjen e kërkimit para se të shkojë te kutia. */
const LOOKUP_MS = 1000

export function AskDock({ day, toast, onClearToast }: { day: NutritionDay; toast: FoodToast | null; onClearToast: () => void }) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  const meal = mealNow(day) ?? 'lunch'
  const photo = useMealPhoto(day.date, meal, day.meals)
  const value = text.trim()
  const supplements = [...day.meals, ...day.supplementHours].flatMap((slot) => slot.supplements.map((item) => supplementName(t, item.name)))
  const joined = joinedOnly(value, supplements)
  const [answer, setAnswer] = useState<{ text: string; found: boolean }>()
  const box = readsInBox(value, supplements) && !(joined && answer?.text === value && answer.found)
  // Lista ngarkohet vetëm kur teksti ka "me"/"with", jo kur hapet Ushqimi.
  const dishes = useRef<CatalogIndex | null>(null)
  const lookup = useCallback(
    async (query: string) => {
      try {
        const index = dishes.current ?? buildIndex(await commonFoods())
        // Pa Listë (ngarkimi dështoi) mbahet e hapur, që shkronja tjetër ta provojë përsëri.
        if (index.foods.length > 0) dishes.current = index
        return await findsDish(store, query, index, { lang, t })
      } catch {
        return false
      }
    },
    [lang, t],
  )
  const asked = useRef<{ text: string; found: Promise<boolean> } | null>(null)
  const ask = useCallback(
    (query: string) => {
      if (asked.current?.text !== query) asked.current = { text: query, found: lookup(query) }
      return asked.current.found
    },
    [lookup],
  )
  useEffect(() => {
    if (!joined) return
    void ask(value).then((found) => setAnswer({ text: value, found }))
  }, [joined, value, ask])
  /** Teksti i tanishëm te fusha, dhe null kur ekrani u mbyll: një Enter që pret nuk hap asgjë për një tekst të vjetër. */
  const current = useRef<string | null>(value)
  useEffect(() => {
    current.current = value
    return () => {
      current.current = null
    }
  }, [value])
  const waiting = useRef(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!value || waiting.current) return
    let inBox = box
    if (joined && answer?.text !== value) {
      waiting.current = true
      const found = await Promise.race([ask(value), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), LOOKUP_MS))])
      waiting.current = false
      if (current.current !== value) return
      inBox = !found
    }
    if (inBox) navigate('/kutia', { state: { text: value, send: true, from: foodDayPath(day), ...(day.isToday ? {} : { date: day.date }) } })
    else navigate(addFoodPath(meal, day, { q: value }))
  }
  const icon = 'flex size-touch shrink-0 items-center justify-center rounded-md text-muted-foreground disabled:opacity-50'
  return (
    <div ref={pageFoot} className="fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+var(--session-strip,0px)+var(--safe-bottom))] z-20 flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-2.5">
      <FoodToastBar toast={toast} onClear={onClearToast} />
      <form aria-label={t('box.dock.label')} onSubmit={(event) => void submit(event)} className="mx-auto flex w-full max-w-[448px] items-center gap-2">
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
