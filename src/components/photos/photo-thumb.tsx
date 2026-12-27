import { type PhotoRef } from '@/data/photos'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { usePhotoUrl } from '@/routes/use-photo-url'

// Fotoja e progresit si imazh, e përbashkët për faqen e fotove dhe Makinën e kohës. Gjatë leximit një
// vend bosh; kur skedari nuk ka ardhur ende nga telefoni tjetër, e thotë me fjalë. Pa tekst
// alternativ: emrin (poza, data) e thotë elementi që e mban.

export function PhotoThumb({ photo, className }: { photo: PhotoRef; className?: string }) {
  const { t } = useI18n()
  const url = usePhotoUrl(photo)
  if (url === undefined) return <span aria-hidden className={cn('block bg-surface-2', className)} />
  if (url === null) return <span className={cn('flex items-center justify-center p-2 text-center type-caption text-muted-foreground', className)}>{t('photos.waiting')}</span>
  return <img src={url} alt="" className={cn('object-cover', className)} />
}
