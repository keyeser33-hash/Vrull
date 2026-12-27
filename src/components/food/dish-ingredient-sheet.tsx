import { useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { catalogNames } from '@/catalog/names'
import { searchCatalog } from '@/catalog/search'
import { useCatalog } from '@/catalog/use-catalog'
import { store, useLocalQuery } from '@/data/app-data'
import { coveredCatalogIds, foodById, keptFoods, saveCatalogFood, searchFoods } from '@/data/foods'
import { isQuickFood } from '@/data/quick-food'
import { isSupplementSource } from '@/data/supplements'
import { foodName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { readFreeText } from '@/nutrition/free-text'

// Përbërësi i një gatimi (V240): kërkimi i ushqimeve të tua dhe i Listës së Vrullit, ose disa përbërës me tekst të lirë
// (i njëjti lexim pa AI si te kutia). Të dyja punojnë pa internet.

/** Një përbërës i zgjedhur; `grams` null kur duhet shkruar. */
export interface Picked {
  foodId: string
  grams: number | null
}

const usable = (food: { sourceId: string | null }) => !isQuickFood(food.sourceId) && !isSupplementSource(food.sourceId)

export function IngredientSearchSheet({ exclude, onPick, onNewFood, onClose }: { /** Gatimi vetë nuk hyn te vetja. */ exclude?: string; onPick: (picked: Picked[]) => void; onNewFood: (name: string) => void; onClose: () => void }) {
  const i18n = useI18n()
  const { t, lang, fmt } = i18n
  const [query, setQuery] = useState('')
  const id = useId()
  const trimmed = query.trim()
  const catalog = useCatalog()
  const own = useLocalQuery(async () => (await searchFoods(store, query, (food) => foodName(t, food))).filter((food) => food.id !== exclude && usable(food)), [query, lang])
  const listed = trimmed && catalog.index ? searchCatalog(catalog.index, query, { exclude: coveredCatalogIds(own ?? []), limit: 15 }) : []
  const row = (key: string, name: string, kcal: number, pick: () => Promise<string>) => (
    <li key={key} className="border-t border-border">
      <button type="button" onClick={async () => onPick([{ foodId: await pick(), grams: null }])} className="flex min-h-14 w-full items-center gap-3 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="type-body-strong wrap-break-word">{name}</span>
          <span className="text-[13px] text-muted-foreground tabular-nums">{t('dish.search.per100', { kcal: fmt.unit(Math.round(kcal), 'kcal') })}</span>
        </span>
        <Icon name="shto" size={20} className="shrink-0 text-muted-foreground" />
      </button>
    </li>
  )
  return (
    <Sheet title={t('dish.search.title')} onClose={onClose}>
      <label htmlFor={id} className="sr-only">
        {t('dish.search.field')}
      </label>
      <input id={id} type="search" autoFocus autoComplete="off" enterKeyHint="search" placeholder={t('dish.search.hint')} value={query} onChange={(event) => setQuery(event.currentTarget.value)} className={`${inputClass} shrink-0 appearance-none [&::-webkit-search-cancel-button]:appearance-none`} />
      {trimmed ? (
        <ul className="flex shrink-0 flex-col">
          {(own ?? []).map((food) => row(food.id, foodName(t, food), food.kcal, async () => food.id))}
          {listed.map((food) => row(food.id, catalogNames(lang, food).name, food.kcal, () => saveCatalogFood(store, food, lang)))}
        </ul>
      ) : null}
      {trimmed && own?.length === 0 && listed.length === 0 && catalog.complete ? <p className="type-caption text-muted-foreground">{t('dish.search.none', { query: trimmed })}</p> : null}
      <Button variant="outline" className="shrink-0" onClick={() => onNewFood(trimmed)}>
        <Icon name="shto" size={18} />
        {t('dish.search.newFood')}
      </Button>
    </Sheet>
  )
}

export function IngredientTextSheet({ exclude, onPick, onClose }: { exclude?: string; onPick: (picked: Picked[], note: string | null) => void; onClose: () => void }) {
  const { t, lang } = useI18n()
  const [text, setText] = useState('')
  const [nothing, setNothing] = useState(false)
  const id = useId()
  const catalog = useCatalog()

  async function read() {
    const known = (await keptFoods(store))
      .filter((food) => food.id !== exclude && usable(food))
      .map((food) => ({ ref: food.id, name: foodName(t, food), per100: food, portion: food.servingG ? { label: food.servingLabel ?? t('dish.portionLabel'), grams: food.servingG } : null }))
    const log = readFreeText(text, { language: lang, known, catalog: catalog.index?.foods ?? [], supplements: [], meals: [], ingredients: true })
    const picked: Picked[] = []
    for (const row of log.foods) {
      const foodId = row.food.kind === 'known' ? row.food.ref : await saveCatalogFood(store, row.food.food, lang)
      if (await foodById(store, foodId)) picked.push({ foodId, grams: row.grams })
    }
    const notes = [log.notUnderstood.length ? t('dish.text.missed', { parts: log.notUnderstood.join(', ') }) : null, log.water.length ? t('dish.text.water') : null].filter(Boolean).join(' ')
    if (picked.length === 0 && !notes) return setNothing(true)
    onPick(picked, notes || null)
  }

  return (
    <Sheet
      title={t('dish.text.title')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="lg" className="w-full" disabled={!text.trim() || !catalog.index} onClick={() => void read()}>
          {t('dish.text.read')}
        </Button>
      }
    >
      <label htmlFor={id} className="text-sm leading-5 font-medium">
        {t('dish.text.field')}
      </label>
      <textarea id={id} rows={4} autoFocus placeholder={t('dish.text.hint')} value={text} onChange={(event) => (setText(event.currentTarget.value), setNothing(false))} className={`${inputClass} h-auto py-2.5`} />
      {nothing ? (
        <p role="alert" className="type-caption text-danger">
          {t('dish.text.nothing')}
        </p>
      ) : null}
    </Sheet>
  )
}
