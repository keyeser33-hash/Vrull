import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Pajisjet e palestrës (V227c).

export function GymPage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('gym.title')} fallback="/cilesimet" />
}
