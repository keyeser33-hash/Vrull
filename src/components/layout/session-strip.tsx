import { Link } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { Ring } from '@/components/ui/ring'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { useRestTimer } from '@/lib/use-rest-timer'
import { clockText, stripState } from '@/lib/session-strip'
import { useNow } from './use-now'

// Rripi i seancës së hapur (V148): 56 px mbi tab-bar-in, një lidhje e tërë te `/seanca`. Pushimi lexohet nga i njëjti timer si
// seanca dhe njoftimi (`restTimer`), pa kopje. Pa prush si sfond: "Vazhdo" është `ember-text`.
export const SESSION_STRIP_HEIGHT = 56

export function SessionStrip({ session }: { session: { id: string; startedAt: string | null; dayName: string | null; template: string | null } }) {
  const { t } = useI18n()
  const rest = useRestTimer(session.id)
  const now = useNow(30_000)
  const state = stripState({ restRunning: rest.running, restRemaining: rest.remaining, restTotal: rest.total, startedAt: session.startedAt, now })
  const day = programDayName(t, session.dayName, session.template)
  const time = state.kind === 'rest' ? clockText(state.remaining) : ''
  const detail = state.kind === 'rest' ? t('shell.strip.ariaRest', { time }) : t('shell.strip.ariaMinutes', { count: state.minutes })
  const label = [t('shell.strip.open'), day, detail, t('shell.strip.continue')].filter(Boolean).join('. ')
  return (
    <Link
      to="/seanca"
      aria-label={label}
      data-session-strip
      style={{ height: SESSION_STRIP_HEIGHT }}
      className="fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom))] z-20 border-t border-border bg-surface"
    >
      <span className="mx-auto flex h-full min-h-touch w-full max-w-[480px] items-center gap-3 px-4">
        {state.kind === 'rest' ? (
          <span className="flex shrink-0 items-center gap-2">
            <Ring ratio={state.ratio} size={36} stroke={4} ground="page" />
            <span className="flex flex-col">
              <span className="type-caption leading-tight text-muted-foreground">{t('shell.strip.rest')}</span>
              <span className="type-body-l leading-tight tabular-nums text-foreground">{time}</span>
            </span>
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-2">
            <Icon name="programi" size={22} className="text-foreground" />
            <span className="flex flex-col">
              <span className="type-caption leading-tight text-muted-foreground">{t('shell.strip.open')}</span>
              <span className="type-body-l leading-tight tabular-nums text-foreground">{t('shell.strip.minutes', { count: state.minutes })}</span>
            </span>
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-center type-body text-foreground">{day}</span>
        <span className="shrink-0 type-label text-ember-text">{t('shell.strip.continue')}</span>
      </span>
    </Link>
  )
}
