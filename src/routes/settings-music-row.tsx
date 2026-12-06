import { LinkRow } from '@/components/layout/list-group'
import { useI18n } from '@/i18n/use-i18n'
import { useTrackCount } from '@/music-local/hooks'

// Rreshti "Muzika ime" te Cilësimet (V137), te grupi i lidhjeve: numri i këngëve të listës.
export function MusicRow() {
  const { t } = useI18n()
  const count = useTrackCount()
  const value = count === undefined ? undefined : t('musicLocal.row.count', { count })
  return <LinkRow to="/cilesimet/muzika" label={t('musicLocal.title')} value={value} ariaLabel={value ? `${t('musicLocal.title')}, ${value}` : undefined} />
}
