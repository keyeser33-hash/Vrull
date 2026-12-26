import { useGatedQuery } from '@/components/layout/page-gate'
import { LinkRow } from '@/components/layout/list-group'
import { store } from '@/data/app-data'
import { availableReviewYear } from '@/data/year-review'
import { useI18n } from '@/i18n/use-i18n'
import { useToday } from '@/lib/use-today'

// Rreshti "Viti yt në Vrull" te Progresi (V157): nga 20 dhjetori deri më 7 janar, kur viti ka seancë të mbyllur, si
// rrethi te Sot; hap story-n e vitit. Rreshti i parë i grupit të fundit (V218a). Skedar më vete,
// që faqja e vitit (me kartën) të ngarkohet vetëm kur hapet.

export function YearReviewRow() {
  const { t } = useI18n()
  const today = useToday()
  const row = useGatedQuery(() => availableReviewYear(store), [today])
  if (!row) return null
  return <LinkRow to={`/progresi/viti/${row.year}`} label={t('year.title')} detail={t('year.row', { year: String(row.year), count: row.sessions })} />
}
