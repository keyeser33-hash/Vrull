import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { photos, useLocalQuery } from '@/data/app-data'
import { type Pose, POSES, type PhotoDay, type PhotoRef } from '@/data/photos'
import type { Format } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useToday } from '@/lib/use-today'
import { comparablePoses, firstMissingPose } from '@/progress/photo-compare'
import { PhotoCameraScreen } from './photo-camera'
import { usePhotoUrl } from './use-photo-url'

// Fotot e progresit (SPEC §8, TH-12; në Vrull me V2-E1-16b): para, anash, mbrapa. Pozat bosh hapin
// kamerën me hijen (?kamera=<poza>, V192: `photo-camera.tsx`); një foto e bërë hapet në fletë (?foto=id) me
// "Bëj foto të re sot", që hap të njëjtën kamerë, dhe "Fshi foton". Tekstet: 'photos.*'. Mbi foto, emri i
// pozës është në `on-ink` mbi `scrim`, që të lexohet mbi çdo foto dhe në çdo temë.

/** "8 nëntor" / "8 November"; me ditën e javës te titujt e ditëve. */
const dayText = (fmt: Format, date: string, weekday = false) => fmt.date(new Date(`${date}T12:00:00`), { weekday })

function Thumb({ photo, className }: { photo: PhotoRef; className?: string }) {
  const { t } = useI18n()
  const url = usePhotoUrl(photo)
  if (url === undefined) return <span aria-hidden className={cn('block bg-surface-2', className)} />
  if (url === null) return <span className={cn('flex items-center justify-center p-2 text-center type-caption text-muted-foreground', className)}>{t('photos.waiting')}</span>
  return <img src={url} alt="" className={cn('object-cover', className)} />
}

/**
 * Fotot e fundit për çdo pozë, me shtimin e fotos së sotme, në krye të faqes së fotove (që nga 0.23
 * Progresi ka vetëm rreshtin e fotove, bordi "Progresi"). Prekja e një fotoje e hap faqja, në fletë.
 */
function PhotoSection() {
  const { t, fmt } = useI18n()
  const timeline = useLocalQuery(() => photos.timeline(), [])
  const [, setParams] = useSearchParams()
  if (!timeline) return null
  const latest = Object.fromEntries(POSES.map((pose) => [pose, timeline.find((day) => day.photos[pose])?.photos[pose]])) as Partial<Record<Pose, PhotoRef>>
  return (
    <section aria-label={t('photos.title')} className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2">
        {POSES.map((pose) => {
          const photo = latest[pose]
          const label = t(`photos.pose.${pose}`)
          return photo ? (
            <button
              key={pose}
              type="button"
              aria-label={`${label}, ${dayText(fmt, photo.date)}`}
              onClick={() => setParams({ foto: photo.id })}
              className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              <Thumb photo={photo} className="size-full" />
              <span className="absolute inset-x-0 bottom-0 bg-scrim px-2 py-1 text-left text-xs leading-4 font-semibold text-on-ink">{label}</span>
            </button>
          ) : (
            <button
              key={pose}
              type="button"
              aria-label={t('photoCamera.open', { pose: label })}
              onClick={() => setParams({ kamera: pose })}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-subtle type-caption text-muted-foreground hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              <Icon name="shto" size={22} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>
      <p className="type-caption text-muted-foreground">
        {timeline.length > 0 ? `${t('photos.latest', { date: dayText(fmt, timeline[0].date) })} ` : ''}
        {t('photos.hint')}
      </p>
    </section>
  )
}

export function PhotosPage() {
  const { t, fmt } = useI18n()
  const timeline = useLocalQuery(() => photos.timeline(), [])
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const today = useToday()
  if (!timeline) return <h1 className="sr-only">{t('photos.title')}</h1>
  const cameraPose = POSES.find((pose) => pose === params.get('kamera'))
  const missing = firstMissingPose(timeline, today)
  const opened = timeline.flatMap((day) => Object.values(day.photos)).find((photo) => photo?.id === params.get('foto'))
  return (
    <div className="flex flex-col gap-5">
      <BackHeader title={t('photos.title')} back={t('body.backToProgress')} fallback="/progresi" />
      <PhotoSection />
      {/* Veprimi i ditës së matjes: kamera te poza e parë pa foto sot, edhe kur pllakat tregojnë foto të mëparshme. */}
      {missing ? (
        <Button variant="primary" size="xl" onClick={() => setParams({ kamera: missing })}>
          {t('photoCamera.start')}
        </Button>
      ) : null}
      {/* Krahaso (V123): kur një pozë ka të paktën dy data; jo prush, s'është veprimi kryesor i faqes. */}
      {comparablePoses(timeline).length > 0 ? (
        <Link to="/progresi/fotot/krahaso" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
          {t('compare.open')}
        </Link>
      ) : null}
      {timeline.length === 0 ? <p className="type-body text-muted-foreground">{t('photos.none')}</p> : null}
      {timeline.map((day: PhotoDay) => (
        <section key={day.date} aria-label={dayText(fmt, day.date, true)} className="flex flex-col gap-2">
          <h2 className="type-body-strong first-letter:uppercase">{dayText(fmt, day.date, true)}</h2>
          <div className="grid grid-cols-3 gap-2">
            {POSES.map((pose) => {
              const photo = day.photos[pose]
              return photo ? (
                <button
                  key={pose}
                  type="button"
                  aria-label={`${t(`photos.pose.${pose}`)}, ${dayText(fmt, day.date)}`}
                  onClick={() => setParams({ foto: photo.id })}
                  className="aspect-[3/4] overflow-hidden rounded-lg bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                >
                  <Thumb photo={photo} className="size-full" />
                </button>
              ) : (
                <span key={pose} className="flex aspect-[3/4] items-center justify-center rounded-lg border border-dashed border-subtle p-2 text-center type-caption text-muted-foreground">
                  {t(`photos.missing.${pose}`)}
                </span>
              )
            })}
          </div>
        </section>
      ))}
      {opened ? (
        <PhotoViewer
          photo={opened}
          // Kamera zë vendin e fletës te historia: butoni mbrapa kthen te fotot, jo te një foto që mund të jetë zëvendësuar.
          onRetake={() => setParams({ kamera: opened.pose }, { replace: true })}
          onClose={() => navigate(-1)}
        />
      ) : null}
      {cameraPose ? <PhotoCameraScreen pose={cameraPose} timeline={timeline} /> : null}
    </div>
  )
}

function PhotoViewer({ photo, onRetake, onClose }: { photo: PhotoRef; onRetake: () => void; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const [confirm, setConfirm] = useState(false)
  return (
    <Sheet title={`${t(`photos.pose.${photo.pose}`)} · ${dayText(fmt, photo.date)}`} onClose={onClose}>
      <div className="flex justify-center overflow-hidden rounded-lg bg-surface-2">
        <Thumb photo={photo} className="max-h-[56dvh] w-full object-contain" />
      </div>
      <Button variant="outline" size="lg" onClick={onRetake}>
        {t('photos.retake')}
      </Button>
      {confirm ? (
        <div role="alert" className="flex flex-col gap-2 rounded-md border border-danger p-3">
          <p className="type-body">{t('photos.deleteText')}</p>
          <Button variant="secondary" size="lg" className="text-danger" onClick={() => void photos.remove(photo.id).then(onClose)}>
            {t('photos.confirmDelete')}
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="lg" className="text-danger" onClick={() => setConfirm(true)}>
          {t('photos.delete')}
        </Button>
      )}
    </Sheet>
  )
}
