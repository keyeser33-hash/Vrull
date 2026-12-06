import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Cikli (V124): i fikur për të gjithë, privat. E ndërton pjesa 5d.

export function CyclePage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('cycle.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}
