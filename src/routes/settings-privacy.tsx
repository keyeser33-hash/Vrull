import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Privatësia (V118, SPEC §0.3l). Skeleti i Valës 4; e ndërton tiketi W4-02.

export function PrivacyPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('privacy.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}
