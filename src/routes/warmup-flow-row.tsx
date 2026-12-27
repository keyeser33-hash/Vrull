import { Link } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { warmupPlan } from '@/data/warmup-flow'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { warmupMinutes } from '@/program/warmup-moves'

/**
 * Te seanca, para setit të parë (V229): rreshti mbi setet e ngrohjes; lartësia e njëjtë edhe sa lexohet koha.
 * Është 44 px dhe me `joined` bën një kartë me rreshtin poshtë (`-mb-3` heq hapësirën e `main`), që butonat e
 * peshës dhe të përsëritjeve të setit të parë të mos bien nën "Ruaj setin".
 */
export function WarmupFlowRow({ sessionId, joined = false }: { sessionId: string; joined?: boolean }) {
  const { t } = useI18n()
  const plan = useLocalQuery(() => warmupPlan(store, sessionId), [sessionId])
  return (
    <Link
      to={`/ngrohja?seanca=${sessionId}`}
      className={cn(
        surfaceClass,
        'flex min-h-touch shrink-0 items-center justify-between gap-3 rounded-lg px-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        joined && '-mb-3 rounded-b-none border-b-0',
      )}
    >
      <span className="type-body-strong tabular-nums">{plan ? t('warmflow.row', { minutes: warmupMinutes(plan.moves.length) }) : t('warmflow.title')}</span>
      <Icon name="chevron-djathtas" size={20} className="text-muted-foreground" />
    </Link>
  )
}
