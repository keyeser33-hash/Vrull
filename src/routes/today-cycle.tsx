import { Link } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { cyclePhase } from '@/cycle/cycle'
import { store, useLocalQuery } from '@/data/app-data'
import { cycles, cycleTracking } from '@/data/cycle'
import type { TodayView } from '@/data/today'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Rreshti i vogël i ciklit te Sot (V124): vetëm kur është i ndezur dhe ka të paktën një cikël; "Dita 12 · folikulare" hap
// Cilësimet › Cikli. Pa prush (prushi është i stërvitjes). Kur faza është e panjohur, thotë të shënosh fillimin.

export function TodayCycle({ view }: { view: TodayView }) {
  const { t } = useI18n()
  const status = useLocalQuery(async () => ((await cycleTracking(store)) ? cyclePhase(await cycles(store), view.date) : null), [view.date])
  if (!status) return null
  const text =
    status.phase === 'unknown' ? t('cycle.unknown') : t('cycle.today', { day: status.day, phase: t(`cycle.phase.${status.phase}`) })
  return (
    <Link
      to="/cilesimet/cikli"
      className={cn(surfaceClass, 'flex min-h-row w-full items-center gap-3 rounded-xl px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <span className="min-w-0 flex-1 type-body-strong tabular-nums">{text}</span>
      <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}
