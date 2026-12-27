import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Gatimi: një gjellë me përbërës, peshë totale dhe porcione (V240).

export function DishPage() {
  const { t } = useI18n()
  return <BackHeader back={t('common.back')} title={t('dish.title')} fallback="/" />
}
