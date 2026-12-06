import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Progresi › Zakonet (V122): lista, vargu i ditëve dhe java me pika. E ndërton pjesa 5c.

export function HabitsPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('habits.title')} back={t('body.backToProgress')} fallback="/progresi" />
    </div>
  )
}

/** Rreshti te Progresi që hap këtë faqe. */
export function HabitsRow() {
  return null
}
