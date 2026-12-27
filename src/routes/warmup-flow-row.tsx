import { Link } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { warmupPlan } from '@/data/warmup-flow'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { warmupMinutes } from '@/program/warmup-moves'

/** Te seanca, para setit të parë (V229): rreshti mbi setet e ngrohjes; lartësia e njëjtë edhe sa lexohet koha. */
export function WarmupFlowRow({ sessionId }: { sessionId: string }) {
  const { t } = useI18n()
  const plan = useLocalQuery(() => warmupPlan(store, sessionId), [sessionId])
  return (
    <Link
      to={`/ngrohja?seanca=${sessionId}`}
      className={cn(
        surfaceClass,
        'flex min-h-row shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
      )}
    >
      <span className="type-body-strong tabular-nums">{plan ? t('warmflow.row', { minutes: warmupMinutes(plan.moves.length) }) : t('warmflow.title')}</span>
      <Icon name="chevron-djathtas" size={20} className="text-muted-foreground" />
    </Link>
  )
}
