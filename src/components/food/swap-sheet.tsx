import { useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { store, useLocalQuery } from '@/data/app-data'
import { jimFoodOptions, type MyPlanItem, pdfFoodOptions, userFoodOptions, vrullFoodOptions } from '@/data/my-plan'
import { foodName, nameInSentence, portionText } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { isProteinFood, macrosOf } from '@/nutrition/my-plan'
import { vrullKey } from '@/nutrition/vrull-plan'
import { kcalText } from '@/routes/nutrition-format'

// Fleta "Ndërro ushqimin" (V34), e njëjta te Plani im dhe te fleta e vaktit (V202). Pa artikull: "Shto ushqim".

export function SwapSheet({ item, onPick, onClose }: { item: MyPlanItem | null; onPick: (option: MyPlanItem) => void; onClose: () => void }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<MyPlanItem | null>(null)
  const yours = useLocalQuery(() => userFoodOptions(store, item, query), [item, query])
  const fold = (text: string) => text.toLocaleLowerCase(lang).normalize('NFD').replace(/\p{M}/gu, '')
  const matches = (option: MyPlanItem) => !query.trim() || fold(foodName(t, option)).includes(fold(query.trim()))
  // Zëvendësimet e PDF-së së pari (V34), pastaj ushqimet e shabllonit dhe ato të përdoruesit.
  const pdf = pdfFoodOptions(item, matches, query.trim() !== '')
  const jim = jimFoodOptions(item).filter((option) => matches(option) && !pdf.some((entry) => entry.food === option.food))
  // Artikulli i Vrullit ndërrohet me ushqime të tjera të Vrullit; pa artikull, ato dalin vetëm me kërkim (si të PDF-së).
  const vrull = (item ? (vrullKey(item.food) ? vrullFoodOptions(item) : []) : query.trim() ? vrullFoodOptions(null) : []).filter(matches)
  const base = item ? macrosOf(item) : null
  const name = item ? nameInSentence(foodName(t, item), lang) : ''
  const hint = !item || !base ? t('food.plan.addHint') : isProteinFood(item) ? t('food.plan.swapHintProtein', { grams: fmt.unit(Math.round(base.proteinG), 'g') }) : t('food.plan.swapHintKcal', { kcal: kcalText(i18n, base.kcal) })
  const chosen = selected ? nameInSentence(foodName(t, selected), lang) : ''

  const row = (option: MyPlanItem) => {
    const macros = macrosOf(option)
    const delta = base ? Math.round(macros.kcal - base.kcal) : null
    const isSelected = selected?.food === option.food
    return (
      <li key={option.food}>
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => setSelected(option)}
          className={cn(
            'flex min-h-row w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
            isSelected ? 'border-ember-text bg-surface-2' : 'border-border',
          )}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold">{`${foodName(t, option)} · ${portionText(t, fmt, { count: option.count, unit: option.unit })}`}</span>
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {t('food.plan.macros', { kcal: kcalText(i18n, macros.kcal), protein: Math.round(macros.proteinG), fat: Math.round(macros.fatG) })}
            </span>
          </span>
          {delta !== null ? (
            <span className="shrink-0 font-display text-lg font-bold tabular-nums">{`${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${fmt.number(Math.abs(delta))}`}</span>
          ) : null}
        </button>
      </li>
    )
  }

  return (
    <Sheet
      title={item ? t('food.plan.swapFood', { food: name }) : t('food.plan.addTitle')}
      description={hint}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={!selected} onClick={() => selected && onPick(selected)}>
          {selected ? t(item ? 'food.plan.swapWith' : 'food.plan.addFood', { food: chosen }) : t(item ? 'food.plan.swap' : 'food.plan.add')}
        </Button>
      }
    >
      <input type="search" aria-label={t('food.plan.search')} placeholder={t('food.plan.search')} value={query} onChange={(event) => setQuery(event.target.value)} className={cn(inputClass, 'shrink-0')} />
      {pdf.length > 0 ? (
        <section aria-labelledby="swap-pdf" className="flex flex-col gap-2">
          <h3 id="swap-pdf" className="type-label text-muted-foreground">
            {t('food.plan.fromPdf')}
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{pdf.map(row)}</ul>
        </section>
      ) : null}
      {vrull.length > 0 ? (
        <section aria-labelledby="swap-vrull" className="flex flex-col gap-2">
          <h3 id="swap-vrull" className="type-label text-muted-foreground">
            {t('food.plan.fromVrull')}
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{vrull.map(row)}</ul>
        </section>
      ) : null}
      {jim.length > 0 ? (
        <section aria-labelledby="swap-jim" className="flex flex-col gap-2">
          <h3 id="swap-jim" className="type-label text-muted-foreground">
            {t('food.plan.fromJim')}
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{jim.map(row)}</ul>
        </section>
      ) : null}
      <section aria-labelledby="swap-yours" className="flex flex-col gap-2">
        <h3 id="swap-yours" className="type-label text-muted-foreground">
          {t('food.plan.fromYours')}
        </h3>
        {yours && yours.length > 0 ? <ul className="m-0 flex list-none flex-col gap-2 p-0">{yours.map(row)}</ul> : <p className="text-sm text-muted-foreground">{t('food.plan.noFoods')}</p>}
      </section>
    </Sheet>
  )
}
