import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Admin › Sugjerimet (V117, SPEC §0.3l). Skeleti i Valës 4; e ndërton tiketi W4-02.

export function AdminFeedbackPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('help.admin.title')} back={t('settings.backToSettings')} fallback="/cilesimet/admin" />
    </div>
  )
}
