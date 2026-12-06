import { type ReactNode, useMemo, useState } from 'react'
import type { FormState } from '@/catalog/admin-form'
import { FOOD_ICONS, type FoodIconKey } from '@/catalog/food-icons'
import { type CatalogIndex, searchCatalog } from '@/catalog/search'
import type { CatalogFood } from '@/catalog/types'
import { FoodIcon } from '@/components/food/food-icon'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import type { MessageKey } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Pjesët e redaktorit të ushqimit (V135, V136): seksionet, çipat, rrjeta e ikonave dhe fletët e udhëzuesit e të përbërësve.

export type Errors = Record<string, string>
export type SetForm = (patch: Partial<FormState>) => void

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="type-label text-muted-foreground">{title}</h2>
      <div className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>{children}</div>
    </section>
  )
}

export function TextField({ label, value, onChange, error, hint, numeric, area, readOnly }: { label: string; value: string; onChange: (value: string) => void; error?: string; hint?: string; numeric?: boolean; area?: boolean; readOnly?: boolean }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(props) =>
        area ? (
          <textarea {...props} rows={3} readOnly={readOnly} aria-readonly={readOnly || undefined} className={cn(inputClass, 'h-auto min-h-touch py-2.5')} value={value} onChange={(event) => onChange(event.target.value)} />
        ) : (
          <input {...props} type="text" readOnly={readOnly} aria-readonly={readOnly || undefined} inputMode={numeric ? 'decimal' : undefined} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} />
        )
      }
    </Field>
  )
}

/** Çip për një zgjedhje të vetme: `radio` me `aria-checked`, jo `aria-pressed`. */
export function Chip({ selected, onSelect, children, label }: { selected: boolean; onSelect: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={onSelect}
      className={cn(
        'inline-flex h-touch items-center justify-center rounded-md border px-3.5 type-body-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        selected ? 'border-foreground bg-foreground text-background' : 'border-surface-border bg-surface-2 text-foreground',
      )}
    >
      {children}
    </button>
  )
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-touch cursor-pointer items-center gap-3">
      <input type="checkbox" role="switch" className="size-6 shrink-0 accent-foreground" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="flex min-w-0 flex-col">
        <span className="type-body-strong">{label}</span>
        {hint ? <span className="type-caption text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  )
}

/** Emri i lexueshëm i ikonës nga çelësi ("fruit-bowl" → "Fruit bowl"); ikonat nuk kanë tekst tjetër për lexuesin e ekranit. */
const iconName = (key: string) => key.replace(/-/g, ' ').replace(/^./, (first) => first.toUpperCase())

/** Ikona nga `FOOD_ICONS`: rrjetë me pllaka 48, emri për lexuesin e ekranit; "Automatike" kthen rregullat e listës. */
export function IconGrid({ value, onChange, error }: { value: string | null; onChange: (value: string | null) => void; error?: string }) {
  const { t } = useI18n()
  const keys = Object.keys(FOOD_ICONS) as FoodIconKey[]
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('adminFoods.icon.group')} className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          onClick={() => onChange(null)}
          className={cn('col-span-2 flex h-12 items-center justify-center rounded-md border px-2 type-caption', value === null ? 'border-foreground bg-foreground text-background' : 'border-surface-border bg-surface-2')}
        >
          {t('adminFoods.icon.auto')}
        </button>
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            aria-label={iconName(key)}
            onClick={() => onChange(key)}
            className={cn('flex size-12 items-center justify-center rounded-md border-2 bg-surface-2', value === key ? 'border-foreground' : 'border-transparent')}
          >
            <FoodIcon name={key} size={32} />
          </button>
        ))}
      </div>
      {error ? <p className="m-0 type-caption text-danger">{error}</p> : null}
    </div>
  )
}

/** Udhëzuesi para kamerës (V136): kornizë 4:3 e errët me pjatën në dy të tretat e gjerësisë dhe pesë rregullat. */
export function GuideSheet({ onClose, onOpen }: { onClose: () => void; onOpen: () => void }) {
  const { t } = useI18n()
  const rules: MessageKey[] = ['adminFoods.guide.angle', 'adminFoods.guide.background', 'adminFoods.guide.light', 'adminFoods.guide.size', 'adminFoods.guide.clean']
  return (
    <Sheet
      title={t('adminFoods.guide.title')}
      description={t('adminFoods.guide.description')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" onClick={onOpen}>
          {t('adminFoods.guide.open')}
        </Button>
      }
    >
      <div role="img" aria-label={t('adminFoods.guide.frame')} className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-surface-border bg-background">
        <span aria-hidden className="absolute top-1/2 left-1/2 aspect-square w-2/3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground" />
        <span aria-hidden className="absolute top-1/2 left-1/2 aspect-square w-1/3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-subtle" />
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 type-body">
        {rules.map((key) => (
          <li key={key} className="flex gap-2">
            <Icon name="kyc" size={18} className="mt-0.5 shrink-0" />
            {t(key)}
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/** Kërkimi i një përbërësi te Lista e telefonit. */
export function IngredientSheet({ index, onPick, onClose }: { index: CatalogIndex | null; onPick: (food: CatalogFood) => void; onClose: () => void }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const hits = useMemo(() => (index && query.trim() !== '' ? searchCatalog(index, query, { limit: 20 }) : []), [index, query])
  return (
    <Sheet title={t('adminFoods.ingredient.title')} onClose={onClose}>
      <Field label={t('adminFoods.ingredient.search')}>{(props) => <input {...props} type="search" className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} />}</Field>
      {query.trim() !== '' && hits.length === 0 ? <p className="m-0 type-body text-muted-foreground">{t('adminFoods.search.none')}</p> : null}
      <ul className="m-0 flex list-none flex-col p-0">
        {hits.map((food) => (
          <li key={food.id} className="border-b border-border last:border-b-0">
            <button type="button" onClick={() => onPick(food)} className="flex min-h-[52px] w-full flex-col justify-center py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
              <span className="type-body-strong">{food.nameSq || food.nameEn}</span>
              <span className="type-caption text-muted-foreground">{food.nameSq ? food.nameEn : food.group}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
