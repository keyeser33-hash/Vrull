import { Link } from 'react-router'
import { TrendChart } from '@/components/charts/trend-chart'
import { buttonVariants } from '@/components/ui/button-variants'
import { store, useLocalQuery } from '@/data/app-data'
import { type BodyFatView, bodyFatView } from '@/data/body'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { oneDecimal } from './body-format'

// Yndyra e trupit (V239): vlera e fundit, masa pa yndyrë dhe vija. Te "Trupi sipas matjeve" si seksion; te faqja e
// matjes "Yndyra", ku grafiku është tashmë, vetëm masa pa yndyrë.

function Lean({ kg }: { kg: number }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  return <p className="type-body-strong tabular-nums">{t('tape.lean', { weight: formatWeight(fmt, kg, unit, { maxDigits: 0 }) })}</p>
}

export function LeanMass() {
  const view = useLocalQuery(() => bodyFatView(store), [])
  return view && view.leanKg !== null ? <Lean kg={view.leanKg} /> : null
}

export function BodyFatSection({ view }: { view: BodyFatView }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const latest = view.points.at(-1)
  if (!latest) return null
  const pct = (value: number) => `${oneDecimal(i18n, value)}%`
  return (
    <section aria-labelledby="body-fat" className="flex flex-col gap-2 pt-1">
      <h2 id="body-fat" className="type-label text-muted-foreground">
        {t('tape.title')}
      </h2>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="type-display-s tabular-nums">{pct(latest.value)}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{fmt.date(new Date(`${latest.date}T12:00:00`), { weekday: false })}</span>
      </div>
      {view.leanKg !== null ? <Lean kg={view.leanKg} /> : null}
      {view.points.length > 1 ? <TrendChart ground="page" line={view.points} points={[]} label={t('tape.chart', { count: view.points.length })} format={pct} /> : null}
      <Link to="/progresi/body_fat_pct" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>
        {t('tape.history')}
      </Link>
    </section>
  )
}
