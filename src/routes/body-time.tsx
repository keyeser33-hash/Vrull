import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Makina e kohës (V230c).

export function BodyTimePage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('bodytime.title')} fallback="/progresi/trupi/matjet" />
}
