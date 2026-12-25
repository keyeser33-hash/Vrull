import { type ReactNode, useEffect, useRef } from 'react'
import { equipmentName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { EQUIPMENT_FILTERS, type EquipmentFilter, LIBRARY_AREAS, type LibraryArea } from '@/program/exercise-catalog'
import { Chip } from '@/routes/programme-parts'

// Filtrat "Muskujt" dhe "Pajisja", të njëjtë te Biblioteka dhe te zgjedhja e ushtrimit (V216).

export function CatalogFilters({
  area,
  equipment,
  onArea,
  onEquipment,
}: {
  area: LibraryArea | null
  equipment: EquipmentFilter | null
  onArea: (area: LibraryArea | null) => void
  onEquipment: (equipment: EquipmentFilter | null) => void
}) {
  const { t } = useI18n()
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <FilterRow label={t('programme.filterMuscles')} group={t('programme.filterMusclesGroup')} selected={area}>
        <Chip type="button" selected={area === null} aria-pressed={area === null} onClick={() => onArea(null)}>
          {t('programme.allMuscles')}
        </Chip>
        {LIBRARY_AREAS.map((entry) => (
          <Chip type="button" key={entry.id} selected={area === entry.id} aria-pressed={area === entry.id} onClick={() => onArea(area === entry.id ? null : entry.id)}>
            {t(`programme.area.${entry.id}` as `programme.area.${LibraryArea}`)}
          </Chip>
        ))}
      </FilterRow>
      <FilterRow label={t('programme.filterEquipment')} group={t('programme.filterEquipment')} selected={equipment}>
        <Chip type="button" selected={equipment === null} aria-pressed={equipment === null} onClick={() => onEquipment(null)}>
          {t('programme.allEquipment')}
        </Chip>
        {EQUIPMENT_FILTERS.map((entry: EquipmentFilter) => (
          <Chip type="button" key={entry} selected={equipment === entry} aria-pressed={equipment === entry} onClick={() => onEquipment(equipment === entry ? null : entry)}>
            {equipmentName(t, entry)}
          </Chip>
        ))}
      </FilterRow>
    </div>
  )
}

/** Një rresht filtrash: etiketa majtas dhe çipat që lëvizin anash, brenda kufirit të faqes. */
function FilterRow({ label, group, selected, children }: { label: string; group: string; selected: string | null; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  // Filtri i zgjedhur (edhe kur vjen nga adresa) duket pa lëvizur rreshtin me dorë.
  useEffect(() => {
    const scroller = row.current
    const chip = scroller?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!scroller || !chip) return
    const [box, target] = [scroller.getBoundingClientRect(), chip.getBoundingClientRect()]
    // Çipi që del jashtë djathtas vjen në fillim të rreshtit.
    if (target.right > box.right) scroller.scrollLeft += target.left - box.left
  }, [selected])
  return (
    <div className="flex items-center gap-1.5">
      <span aria-hidden className="w-[62px] shrink-0 text-[13px] leading-4 text-muted-foreground">
        {label}
      </span>
      <div ref={row} role="group" aria-label={group} className="-mr-4 flex min-w-0 flex-1 gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none]">
        {children}
      </div>
    </div>
  )
}
