import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Progresi › Muaji (V120): raporti i muajit dhe "Ndaj si PDF". E ndërton pjesa 5a.

export function MonthPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('report.title')} back={t('body.backToProgress')} fallback="/progresi" />
    </div>
  )
}

/** Rreshti te Progresi që hap këtë faqe. */
export function MonthReportRow() {
  return null
}
