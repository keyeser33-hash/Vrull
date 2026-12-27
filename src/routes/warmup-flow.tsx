import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Ngrohja me hapa (V229).

export function WarmupFlowPage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('warmflow.title')} fallback="/programi" />
}
