import { LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Uji dhe moti (V127): qyteti për motin dhe si llogaritet shtesa. E ndërton pjesa 6c.

export function WaterSettingsPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('weather.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}

/** Rreshti te Cilësimet › Lidhjet. */
export function WeatherRow() {
  const { t } = useI18n()
  return <LinkRow to="/cilesimet/uji" label={t('weather.title')} />
}
