import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Ndihmë dhe sugjerime (V117, SPEC §0.3l). Skeleti i Valës 4; e ndërton tiketi W4-02.

export function HelpPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('help.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}
