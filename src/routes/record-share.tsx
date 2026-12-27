import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Karta e rekordit për t'u ndarë (V232b).

export function RecordSharePage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('closing.record.title')} fallback="/progresi/rekordet" />
}
