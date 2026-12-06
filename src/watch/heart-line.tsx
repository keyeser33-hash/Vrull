import { useI18n } from '@/i18n/use-i18n'
import { useLiveHeartRate } from './use-watch'
import { useSessionHr } from './store'

// Rreshtat e zemrës (V131), pa ngjyrë alarmi: ritmi i fundit gjatë seancës dhe përmbledhja te mbyllja e historiku.

/** "142 bpm" nën kreun e seancës; asgjë pa ritëm të freskët nga ora. */
export function HeartRateLine() {
  const { t, fmt } = useI18n()
  const bpm = useLiveHeartRate()
  if (bpm === null) return null
  return (
    <p className="m-0 -mt-1.5 mb-1 text-center type-caption text-muted-foreground tabular-nums" aria-label={t('watch.heart.liveSpoken', { bpm })}>
      {t('watch.heart.live', { bpm: fmt.number(bpm) })}
    </p>
  )
}

/** "Zemra: mesatarisht 128 bpm, maksimumi 161" kur seanca ka përmbledhje; asgjë pa të. */
export function HeartSummaryLine({ sessionId, className }: { sessionId: string; className?: string }) {
  const { t, fmt } = useI18n()
  const summary = useSessionHr(sessionId)
  if (!summary) return null
  return <p className={className ?? 'm-0 type-body text-muted-foreground tabular-nums'}>{t('watch.heart.summary', { avg: fmt.number(summary.avg), max: fmt.number(summary.max) })}</p>
}
