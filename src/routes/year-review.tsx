import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Viti yt në Vrull (Vala 14, V157): skeleti i rrugës; faqja ndërtohet te tiketi W14-C.

export function YearReviewPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('year.title')} back={t('body.backToProgress')} fallback="/progresi" />
    </div>
  )
}
