import type { TodayView } from '@/data/today'
import { useHealthDays } from '@/health/store'
import { useI18n } from '@/i18n/use-i18n'

// Hapat e ditës te Sot (V126): një rresht i vogël "6 240 hapa", pa prush, vetëm kur Health Connect ka një vlerë për sot.
// Prekja nuk bën asgjë (nuk ka faqe hapash), ndaj rreshti është tekst, jo buton.

export function TodaySteps({ view }: { view: TodayView }) {
  const { t } = useI18n()
  const days = useHealthDays()
  const steps = days?.find((day) => day.date === view.date)?.steps
  if (steps === undefined) return null
  return <p className="m-0 px-1 type-caption text-muted-foreground tabular-nums">{t('health.steps.row', { count: steps })}</p>
}
