import { useEffect, useId, useState } from 'react'
import { BackHeader } from '@/components/layout/page'
import { Icon } from '@/components/ui/icons'
import { inputClass } from '@/components/ui/field-styles'
import { surfaceClass } from '@/components/ui/surface'
import { photos, store, useLocalQuery } from '@/data/app-data'
import type { PhotoRef, Pose } from '@/data/photos'
import { metricHistory } from '@/data/progress'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { type ComparedPhoto, comparePair, photoWeekWeight, poseDates } from '@/progress/photo-compare'

// Progresi › Fotot › Krahaso (V123, SPEC §0.3m): zgjedhja e pozës (vetëm pozat me ≥ 2 data), dy data (parazgjedhja
// e para dhe e fundit), dy fotot krah për krah me datën dhe peshën e asaj jave poshtë secilës, dhe "Para · Pas":
// fotoja e dytë mbi të parën, me rrëshqitësin që lëviz kufirin. Fotot lexohen nga telefoni si te Fotot, pa rrjet
// dhe pa ndarje. Tekstet: 'compare.*' (emrat e pozave dhe "Pret ngarkimin": 'photos.*').

type Choice = { pose?: Pose; before?: string; after?: string }

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

/** URL-ja e skedarit të fotos nga telefoni (si te Fotot); null kur skedari s'ka ardhur ende. */
function usePhotoUrl(photo: PhotoRef) {
  const [state, setState] = useState<{ id: string; url: string | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    let created: string | null = null
    void photos.data(photo).then((data) => {
      if (cancelled) return
      created = data ? URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })) : null
      setState({ id: photo.id, url: created })
    })
    return () => {
      cancelled = true
      if (created) URL.revokeObjectURL(created)
    }
  }, [photo])
  return state?.id === photo.id ? state.url : undefined
}

function Photo({ photo, alt, className }: { photo: PhotoRef; alt: string; className?: string }) {
  const { t } = useI18n()
  const url = usePhotoUrl(photo)
  if (url === undefined) return <span aria-hidden className={cn('block bg-surface-2', className)} />
  if (url === null) return <span className={cn('flex items-center justify-center bg-surface-2 p-2 text-center type-caption text-muted-foreground', className)}>{t('photos.waiting')}</span>
  return <img src={url} alt={alt} className={cn('object-cover', className)} />
}

function DateSelect({ label, value, options, onChange, withYear }: { label: string; value: string; options: string[]; onChange: (date: string) => void; withYear: boolean }) {
  const { fmt } = useI18n()
  const id = useId()
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="type-caption text-muted-foreground">
        {label}
      </label>
      <span className="relative flex">
        <select id={id} value={value} onChange={(event) => onChange(event.currentTarget.value)} className={cn(inputClass, 'appearance-none truncate pr-8')}>
          {options.map((date) => (
            <option key={date} value={date}>
              {fmt.date(atNoon(date), { weekday: false, year: withYear })}
            </option>
          ))}
        </select>
        <Icon name="chevron-poshte" size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground" />
      </span>
    </span>
  )
}

/** Zgjedhja e pozës si segmente 44 px; e zgjedhura mbushje `foreground` me tekst `background`. */
function PosePicker({ poses, value, onChange }: { poses: Pose[]; value: Pose; onChange: (pose: Pose) => void }) {
  const { t } = useI18n()
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1 type-caption text-muted-foreground">{t('compare.pose')}</legend>
      <div className={cn(surfaceClass, 'grid gap-1 rounded-[14px] p-1')} style={{ gridTemplateColumns: `repeat(${poses.length}, minmax(0, 1fr))` }}>
        {poses.map((pose) => (
          <label
            key={pose}
            className={cn(
              'flex h-touch cursor-pointer items-center justify-center rounded-[10px] font-display text-[16px] leading-none font-bold transition-colors duration-250 ease-out has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground',
              pose === value ? 'bg-foreground text-background' : 'text-muted-foreground',
            )}
          >
            <input type="radio" name="compare-pose" value={pose} checked={pose === value} onChange={() => onChange(pose)} className="sr-only" />
            {t(`photos.pose.${pose}`)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function PhotosComparePage() {
  const i18n = useI18n()
  const { t } = i18n
  const timeline = useLocalQuery(() => photos.timeline(), [])
  const weights = useLocalQuery(() => metricHistory(store, 'weight_kg'), [])
  const [choice, setChoice] = useState<Choice>({})
  // Kreu mbetet i njëjti element gjatë leximit dhe pas tij (nuk rivendoset kur vijnë të dhënat).
  const header = <BackHeader key="header" title={t('compare.title')} back={t('compare.backToPhotos')} fallback="/progresi/fotot" />
  if (!timeline || !weights) return <div className="flex flex-col gap-[18px]">{header}</div>
  const pair = comparePair(timeline, choice)
  if (!pair) {
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <p className="type-body text-muted-foreground">{t('compare.none')}</p>
      </div>
    )
  }
  const dates = poseDates(timeline, pair.pose)
  const withYear = dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4)
  const kg = weights.map((point) => ({ date: point.date, kg: point.value }))
  const sides = [pair.before, pair.after].map((side) => ({ ...side, weightKg: photoWeekWeight(kg, side.date) }))
  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      {pair.poses.length > 1 ? <PosePicker poses={pair.poses} value={pair.pose} onChange={(pose) => setChoice({ pose })} /> : null}
      <div className="grid grid-cols-2 gap-2">
        <DateSelect label={t('compare.beforeDate')} value={pair.before.date} options={pair.beforeOptions} withYear={withYear} onChange={(before) => setChoice({ pose: pair.pose, before, after: pair.after.date })} />
        <DateSelect label={t('compare.afterDate')} value={pair.after.date} options={pair.afterOptions} withYear={withYear} onChange={(after) => setChoice({ pose: pair.pose, before: pair.before.date, after })} />
      </div>
      <section aria-label={t('compare.sideBySide')} className="grid grid-cols-2 gap-2">
        {sides.map((side) => (
          <SidePhoto key={side.date} i18n={i18n} pose={pair.pose} side={side} withYear={withYear} />
        ))}
      </section>
      <BeforeAfter key={`${pair.pose}|${pair.before.date}|${pair.after.date}`} pose={pair.pose} before={pair.before} after={pair.after} withYear={withYear} />
    </div>
  )
}

const dateText = ({ fmt }: Pick<I18n, 'fmt'>, date: string, withYear: boolean) => fmt.date(atNoon(date), { weekday: false, year: withYear })

function SidePhoto({ i18n, pose, side, withYear }: { i18n: I18n; pose: Pose; side: ComparedPhoto & { weightKg: number | null }; withYear: boolean }) {
  const { t, fmt } = i18n
  const unit = useWeightUnit()
  const date = dateText(i18n, side.date, withYear)
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <Photo photo={side.photo} alt={t('compare.photoAlt', { pose: t(`photos.pose.${pose}`), date })} className="aspect-[3/4] w-full overflow-hidden rounded-lg" />
      <figcaption className="flex flex-col">
        <span className="type-body-strong tabular-nums">{date}</span>
        {side.weightKg !== null ? <span className="type-caption text-muted-foreground tabular-nums">{t('compare.weekWeight', { weight: formatWeight(fmt, side.weightKg, unit, { maxDigits: 1 }) })}</span> : null}
      </figcaption>
    </figure>
  )
}

/**
 * "Para · Pas": fotoja e parë poshtë, e dyta sipër e prerë nga e majta deri te kufiri. Rrëshqitësi (input range,
 * 44 px) e lëviz kufirin; majtas tij del fotoja e parë, djathtas e dyta.
 */
function BeforeAfter({ pose, before, after, withYear }: { pose: Pose; before: ComparedPhoto; after: ComparedPhoto; withYear: boolean }) {
  const i18n = useI18n()
  const { t } = i18n
  const [edge, setEdge] = useState(50)
  const id = useId()
  const poseName = t(`photos.pose.${pose}`)
  const beforeDate = dateText(i18n, before.date, withYear)
  const afterDate = dateText(i18n, after.date, withYear)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="type-label text-muted-foreground">
        {t('compare.overlay')}
      </h2>
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-surface-2">
        <Photo photo={before.photo} alt={t('compare.photoAlt', { pose: poseName, date: beforeDate })} className="absolute inset-0 size-full" />
        <div data-testid="compare-after" className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${edge}%)` }}>
          <Photo photo={after.photo} alt={t('compare.photoAlt', { pose: poseName, date: afterDate })} className="size-full" />
        </div>
        <span aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-on-ink" style={{ left: `${edge}%` }} />
        <span aria-hidden className="absolute top-2 left-2 rounded-sm bg-scrim px-2 py-1 text-xs leading-4 font-semibold text-on-ink tabular-nums">
          {beforeDate}
        </span>
        <span aria-hidden className="absolute top-2 right-2 rounded-sm bg-scrim px-2 py-1 text-xs leading-4 font-semibold text-on-ink tabular-nums">
          {afterDate}
        </span>
      </div>
      <div className="relative h-touch">
        <span aria-hidden className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 rounded-pill bg-track" />
        <span aria-hidden className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-foreground" style={{ left: `calc(0.5rem + (100% - 1rem) * ${edge / 100})` }} />
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={edge}
          aria-label={t('compare.slider')}
          aria-valuetext={t('compare.sliderValue', { percent: 100 - edge })}
          onChange={(event) => setEdge(Number(event.currentTarget.value))}
          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
        />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground" />
      </div>
      <div aria-hidden className="flex justify-between type-caption text-muted-foreground tabular-nums">
        <span>{t('compare.before')}</span>
        <span>{t('compare.after')}</span>
      </div>
    </section>
  )
}
