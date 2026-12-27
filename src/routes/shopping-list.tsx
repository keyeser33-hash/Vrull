import { useState } from 'react'
import { useCatalog } from '@/catalog/use-catalog'
import { FoodTile } from '@/components/food/food-tile'
import { Group, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { loadChecked, type ShoppingData, saveChecked, shoppingData } from '@/data/shopping'
import { foodName, portionText } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { shareText } from '@/lib/share-text'
import { SHOP_AISLES, type ShoppingLine, shoppingText } from '@/nutrition/shopping'
import { isVrullRaw, VRULL_FOODS, vrullKey } from '@/nutrition/vrull-plan'

// Ushqimi › Lista e blerjeve (V107): Plani im për 7 ditët që vijnë, e grupuar sipas dyqanit. "E mora" ruhet vetëm në
// telefon për javën; rreshtat e marrë zbehen dhe zbresin në fund të grupit. "Ndaj listën" jep tekstin pa shenjat.

export function ShoppingListPage() {
  const { t } = useI18n()
  // Ushqimet e shtuara nga Lista marrin raftin e grupit të tyre (V252).
  const catalog = useCatalog()
  const data = useLocalQuery(() => shoppingData(store, catalog.index?.foods), [catalog.index])
  const header = <BackHeader title={t('shopping.title')} back={t('food.plan.title')} fallback="/ushqimi/plani" subtitle={data ? t('shopping.subtitle', { training: data.training, rest: data.rest }) : undefined} />
  if (!data) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <div aria-hidden className="h-64 rounded-lg bg-surface" />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      {header}
      <ShoppingBody data={data} />
    </div>
  )
}

function ShoppingBody({ data }: { data: ShoppingData }) {
  const { t, fmt, lang } = useI18n()
  const [checked, setChecked] = useState(() => loadChecked(data.start))
  const [status, setStatus] = useState<'copied' | 'failed' | null>(null)

  const amountText = (line: ShoppingLine) => {
    const { amount } = line
    if (amount.kind === 'count') return portionText(t, fmt, { count: amount.count, unit: amount.unit })
    if (amount.kind === 'loaf') return t('shopping.loaf', { count: amount.loaves, slices: amount.slices })
    const mass = amount.grams >= 1000 ? fmt.unit(amount.grams / 1000, 'kg') : fmt.unit(amount.grams, 'g')
    return line.cooked ? t('shopping.cooked', { amount: mass }) : mass
  }
  // Orizi, fasulet dhe mishi blihen të papërpunuara: emri i dyqanit, jo ai i planit ("Oriz i bardhë, i zier").
  const nameOf = (line: ShoppingLine) => {
    const key = vrullKey(line.food)
    return line.raw && isVrullRaw(key) ? t(`shopping.raw.${key}`) : foodName(t, { name: line.name, sourceId: line.sourceId })
  }
  const toggle = (food: string) => {
    const next = new Set(checked)
    if (!next.delete(food)) next.add(food)
    setChecked(next)
    saveChecked(data.start, next)
  }
  const share = async () => {
    setStatus(null)
    const text = shoppingText(data.lines, { title: t('shopping.shareTitle'), aisle: (aisle) => t(`shopping.aisle.${aisle}`), line: (line) => `${nameOf(line)}: ${amountText(line)}` })
    try {
      const result = await shareText(t('shopping.shareTitle'), text)
      setStatus(result === 'copied' ? 'copied' : null)
    } catch {
      setStatus('failed')
    }
  }

  if (data.lines.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="type-display-l">{t('shopping.empty.title')}</h2>
        <p className="type-body text-muted-foreground">{t('shopping.empty.text')}</p>
      </div>
    )
  }
  return (
    <>
      <div role="list" aria-label={t('shopping.list')} className="flex flex-col gap-5">
        {SHOP_AISLES.map((aisle) => {
          const lines = data.lines.filter((line) => line.aisle === aisle)
          if (lines.length === 0) return null
          // Të marrat zbresin në fund të grupit; brenda secilës pjesë radha e listës mbetet.
          // Radha alfabetike sipas emrit në gjuhën e ekranit.
          const sorted = [...lines].sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang))
          const ordered = [...sorted.filter((line) => !checked.has(line.food)), ...sorted.filter((line) => checked.has(line.food))]
          return (
            <Group key={aisle} title={t(`shopping.aisle.${aisle}`)}>
              {ordered.map((line) => {
                const done = checked.has(line.food)
                const key = vrullKey(line.food)
                return (
                  <label key={line.food} className={cn(rowClass, 'min-h-[56px] cursor-pointer transition-opacity has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-foreground', done && 'opacity-50')}>
                    <FoodTile size="sm" names={[key ? VRULL_FOODS[key].nameEn : null, line.name]} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={cn('type-body-strong', done && 'line-through')}>{nameOf(line)}</span>
                      <span className="type-caption text-muted-foreground tabular-nums">{amountText(line)}</span>
                    </span>
                    <input type="checkbox" checked={done} onChange={() => toggle(line.food)} aria-label={t('shopping.got', { name: nameOf(line) })} className="peer sr-only" />
                    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center">
                      <span className={cn('flex size-6 items-center justify-center rounded-sm border-2', done ? 'border-foreground bg-foreground text-background' : 'border-muted-foreground')}>
                        {done ? <Icon name="zgjedhur" size={16} /> : null}
                      </span>
                    </span>
                  </label>
                )
              })}
            </Group>
          )
        })}
      </div>
      <Button variant="primary" size="xl" onClick={() => void share()}>
        {t('shopping.share')}
      </Button>
      <p role="status" className="type-caption text-muted-foreground">
        {status === 'copied' ? t('shopping.copied') : status === 'failed' ? t('shopping.shareFailed') : null}
      </p>
      <p className="type-caption text-muted-foreground">{t('shopping.note')}</p>
    </>
  )
}
