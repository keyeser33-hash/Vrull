import { LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Health Connect (V125): lidhja, lejet, çfarë lexohet dhe shkruhet. E ndërton pjesa 6a.

export function HealthConnectPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('health.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}

/** Rreshti te Cilësimet › Lidhjet. */
export function HealthConnectRow() {
  const { t } = useI18n()
  return <LinkRow to="/cilesimet/health-connect" label={t('health.title')} />
}
