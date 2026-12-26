import { useGatedQuery } from '@/components/layout/page-gate'
import { surfaceClass } from '@/components/ui/surface'
import { store } from '@/data/app-data'
import { strengthAgainstNorms } from '@/data/strength-norms'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { BAND_EDGES, NORM_SOURCE, type NormBand, type NormGroup } from '@/progress/strength-norms'
import { useToday } from '@/lib/use-today'

// Progresi › Forca kundrejt garuesve (V121, SPEC §0.3m): pas Forcës, një rresht për Squat, Bench Press dhe
// Deadlift me e1RM-në e 8 javëve ÷ peshën e trupit dhe brezin kundrejt garuesve pa pajisje (van den Hoek et al.
// 2024), me shiritin e brezave dhe pikën. Pa peshë trupi ose pa asnjë nga tri ushtrimet seksioni nuk del.
// Tekstet: 'strength.*'.

/** "Nën 10% e garuesve", "10–30%", "Mbi 90%". */
function bandText({ t }: Pick<I18n, 't'>, band: Pick<NormBand, 'from' | 'to'>) {
  if (band.from === null) return t('strength.band.below', { edge: band.to! })
  if (band.to === null) return t('strength.band.above', { edge: band.from })
  return t('strength.band.between', { from: band.from, to: band.to })
}

/** "18–35" me lidhës fjalësh (U+2060) rreth vizës, që grupi të mos ndahet në dy rreshta në 390 px. */
const AGE_DASH = '⁠–⁠'
const groupText = ({ t }: Pick<I18n, 't'>, group: NormGroup) => t(`strength.group.${group.sex}`, { age: group.age.replace('-', AGE_DASH) })

/** Rreshti që thotë me kë krahasohet, dhe çfarë mungonte te profili. */
function groupLine(i18n: Pick<I18n, 't'>, group: NormGroup) {
  const text = groupText(i18n, group)
  if (group.assumedSex && group.assumedAge) return i18n.t('strength.assumed.both', { group: text })
  if (group.assumedSex) return i18n.t('strength.assumed.sex', { group: text })
  if (group.assumedAge) return i18n.t('strength.assumed.age', { group: text })
  return null
}

/** Pjesët e shiritit sipas kufijve (përqindje 0–100); pika rri në mes të brezit, jo në një përqindje të shpikur. */
const SEGMENTS = [0, ...BAND_EDGES].map((from, index, edges) => ({ from, to: edges[index + 1] ?? 100 }))

function BandStrip({ band }: { band: NormBand }) {
  const segment = SEGMENTS[band.index]
  const middle = (segment.from + segment.to) / 2
  return (
    <div aria-hidden className="relative flex h-3 items-center gap-0.5" data-band={band.index}>
      {SEGMENTS.map((part, index) => (
        <span key={part.from} className={cn('h-1.5 basis-0 rounded-pill', index === band.index ? 'bg-muted-foreground' : 'bg-surface-2')} style={{ flexGrow: part.to - part.from }} />
      ))}
      <span className="absolute top-0 size-3 -translate-x-1/2 rounded-pill bg-foreground ring-2 ring-surface" style={{ left: `${middle}%` }} />
    </div>
  )
}

export function StrengthNormsSection() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const unit = useWeightUnit()
  const today = useToday()
  const norms = useGatedQuery(() => strengthAgainstNorms(store, new Date()), [today])
  if (!norms) return null
  const assumed = groupLine(i18n, norms.group)
  return (
    <section aria-labelledby="strength-norms-title" className="flex flex-col gap-2">
      <h2 id="strength-norms-title" className="type-label text-muted-foreground">
        {t('strength.title')}
      </h2>
      <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
        {norms.rows.map((row) => (
          <li key={row.lift} className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 type-body-strong">{row.name}</span>
              <span className="shrink-0 type-body-strong whitespace-nowrap tabular-nums">{bandText(i18n, row.band)}</span>
            </span>
            <BandStrip band={row.band} />
            <span className="type-caption text-muted-foreground tabular-nums">
              {t('strength.row.detail', { e1rm: formatWeight(fmt, row.e1rmKg, unit, { maxDigits: 1 }), ratio: fmt.number(row.ratio, { minDigits: 2, maxDigits: 2 }) })}
            </span>
          </li>
        ))}
      </ul>
      <p className="type-caption text-muted-foreground">{t('strength.compared', { group: groupText(i18n, norms.group) })}</p>
      {assumed ? <p className="type-caption text-muted-foreground">{assumed}</p> : null}
      <p className="type-caption text-muted-foreground">
        {t('strength.note')} {t('strength.source', { source: NORM_SOURCE })}
      </p>
    </section>
  )
}
