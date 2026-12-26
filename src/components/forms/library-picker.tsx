import { useEffect, useId, useMemo, useState } from 'react'
import { store } from '@/data/app-data'
import { CatalogFilters } from '@/components/forms/catalog-filters'
import { type ExerciseChoice, exerciseChoices } from '@/data/exercises'
import { equipmentName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { type EquipmentFilter, filterCatalog, type LibraryArea } from '@/program/exercise-catalog'
import type { LibraryExercise } from '@/program/library'

// Zgjedhja e një ushtrimi (seanca, ndërtuesi, importi), në Vrull (V2-E1-10): e njëjta listë, kërkim dhe filtra si
// te Biblioteka (V216), me ushtrimet e tua të parat. Ushtrimi në telefon mban emrin e vet; biblioteka ngarkohet vetëm
// kur hapet zgjedhja. Emrat e ushtrimeve mbeten në anglisht.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

export function LibraryPicker({ onPick, busy = false }: { onPick: (exercise: LibraryExercise) => void; busy?: boolean }) {
  const { t } = useI18n()
  const [library, setLibrary] = useState<ExerciseChoice[] | null>(null)
  const [area, setArea] = useState<LibraryArea | null>(null)
  const [equipment, setEquipment] = useState<EquipmentFilter | null>(null)
  const [query, setQuery] = useState('')
  const searchId = useId()
  useEffect(() => {
    let cancelled = false
    void exerciseChoices(store).then((items) => {
      if (!cancelled) setLibrary(items)
    })
    return () => {
      cancelled = true
    }
  }, [])
  const byKey = useMemo(() => new Map(library?.map((choice) => [choice.item.key, choice])), [library])
  const results = library ? filterCatalog(library.map((choice) => choice.item), { query, area, equipment }).slice(0, 40).map((item) => byKey.get(item.key)!) : []
  return (
    <>
      <label htmlFor={searchId} className="shrink-0 type-label text-muted-foreground">
        {t('builder.library.search')}
      </label>
      <input
        id={searchId}
        type="search"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        className={cn('h-button w-full shrink-0 appearance-none rounded-md border border-border bg-surface-2 px-3.5 text-base text-foreground', focusRing)}
      />
      <CatalogFilters area={area} equipment={equipment} onArea={setArea} onEquipment={setEquipment} />
      {library === null ? (
        <p role="status" className="type-body text-muted-foreground">
          {t('builder.library.loading')}
        </p>
      ) : results.length === 0 ? (
        <p className="type-body text-muted-foreground">{t('builder.library.none')}</p>
      ) : (
        <ul className="flex flex-col">
          {results.map((item) => (
            <li key={item.item.key} className="border-t border-border first:border-t-0">
              <button type="button" disabled={busy} className={cn('flex min-h-12 w-full items-center gap-3 text-left disabled:opacity-50', focusRing)} onClick={() => onPick(item)}>
                <span lang="en" className="flex-1 type-body-strong">
                  {item.name}
                </span>
                <span className="type-caption text-muted-foreground">{equipmentName(t, item.equipment)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
