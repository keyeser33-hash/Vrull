import type { CatalogFoodPhoto } from '@/catalog/types'
import { useI18n } from '@/i18n/use-i18n'
import { useFoodPhotoUrl } from './use-food-photo'

// Fotoja e pjatës te fleta e sasisë (V136): 4:3 sipër recetës, me kreditimin "Foto: {burimi} · {licenca}", autorin dhe lidhjen kur ka.
// Pa foto të shkarkuar (ende, ose pa internet që nga fillimi) nuk del asgjë.

const LICENSE_KEYS: Record<string, string> = { own: 'foodsearch.photo.license.own', 'CC0-1.0': 'foodsearch.photo.license.cc0', 'CC-BY-4.0': 'foodsearch.photo.license.ccby', 'CC-BY-SA-4.0': 'foodsearch.photo.license.ccbysa' }
const link = 'inline-flex min-h-touch items-center text-ember-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

export function FoodPhoto({ photo, name }: { photo: CatalogFoodPhoto; name: string }) {
  const { t } = useI18n()
  const url = useFoodPhotoUrl(photo.path)
  if (!url) return null
  const license = LICENSE_KEYS[photo.license] ? t(LICENSE_KEYS[photo.license] as 'foodsearch.photo.license.own') : photo.license
  return (
    <figure className="flex shrink-0 flex-col gap-1.5">
      <img src={url} alt={t('foodsearch.photo.alt', { food: name })} className="aspect-[4/3] w-full rounded-lg object-cover" />
      <figcaption className="flex flex-col type-caption text-muted-foreground">
        <span>{t('foodsearch.photo.credit', { source: photo.source, license })}</span>
        {photo.author ? <span>{t('foodsearch.photo.author', { author: photo.author })}</span> : null}
        {photo.url ? (
          <a href={photo.url} target="_blank" rel="noreferrer" className={link}>
            {t('foodsearch.photo.open', { source: photo.source })}
          </a>
        ) : null}
      </figcaption>
    </figure>
  )
}
