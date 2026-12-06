import { foodIconFromNames } from '@/catalog/food-icon-map'
import { FOOD_ICONS, type FoodIconKey } from '@/catalog/food-icons'
import { Icon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { FoodIcon } from './food-icon'
import { useFoodPhotoUrl } from './use-food-photo'

// Pllaka e një ushqimi te listat e Ushqimit të ri (SPEC §0.3h): sfondi `surface-2` dhe ilustrimi me ngjyra i ushqimit
// (V67), i zgjedhur nga emrat e rreshtit. Kur asnjë emër nuk tregon formë, del ikona e përgjithshme e pjatës.

const SIZES = { xs: { box: 'size-6 rounded-[6px]', icon: 15, art: 18 }, sm: { box: 'size-8 rounded-lg', icon: 18, art: 24 }, md: { box: 'size-10 rounded-[10px]', icon: 24, art: 30 }, lg: { box: 'size-12 rounded-xl', icon: 28, art: 36 } } as const

/**
 * `photo`: shtegu i fotos së pjatës te `_catalog_photos` (V136), që del në vend të ikonës; `icon`: ikona që zgjodhi Admini
 * (çelës i `FOOD_ICONS`), me përparësi mbi rregullat e emrit kur çelësi ekziston.
 */
export function FoodTile({ size = 'md', names, photo, icon, className }: { size?: keyof typeof SIZES; names?: readonly (string | null | undefined)[]; photo?: string | null; icon?: string | null; className?: string }) {
  const s = SIZES[size]
  const picture = useFoodPhotoUrl(photo)
  const chosen = icon && icon in FOOD_ICONS ? (icon as FoodIconKey) : null
  const art = chosen ?? (names ? foodIconFromNames(names) : null)
  if (picture) return <img src={picture} alt="" aria-hidden className={cn('shrink-0 bg-surface-2 object-cover', s.box, className)} />
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center bg-surface-2 text-muted-foreground', s.box, className)}>
      {art ? <FoodIcon name={art} size={s.art} /> : <Icon name="pjata" size={s.icon} />}
    </span>
  )
}
