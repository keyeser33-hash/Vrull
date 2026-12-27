import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Importi nga Hevy dhe Strong (V236b).

export function WorkoutImportPage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('files.import.title')} fallback="/cilesimet/llogaria" />
}
