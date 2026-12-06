import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Progresi › Fotot › Krahaso (V123): dy data krah për krah dhe rrëshqitësi. E ndërton pjesa 5b.

export function PhotosComparePage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('compare.title')} back={t('body.backToProgress')} fallback="/progresi" />
    </div>
  )
}
