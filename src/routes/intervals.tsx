import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Intervalet (V235).

export function IntervalsPage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('intervals.title')} fallback="/" />
}
