import { currentI18n, type I18n } from '@/i18n'
import type { SyncStatus } from './scheduler'

// Gjendja e sinkronizimit me fjalë, për Cilësimet (SPEC §14: gjendjet shkruhen me fjalë).
// Komponenti i jep gjuhën nga useI18n(), që teksti të ndërrohet bashkë me gjuhën.

function relative(at: Date, now: Date, { t, fmt }: I18n) {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
  if (minutes < 1) return t('sync.justNow')
  if (minutes < 60) return t('sync.minutesAgo', { minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('sync.hoursAgo', { count: hours })
  return t('sync.on', { date: fmt.numericDate(at), time: fmt.time(at) })
}

export interface SyncSummary {
  /** Ngjyra e pikës pranë gjendjes; gjendja thuhet gjithnjë edhe me fjalë. */
  tone: 'success' | 'muted' | 'danger'
  title: string
  detail: string | null
}

/** Rreshti "Sinkronizimi" te Cilësimet (bordi): "I sinkronizuar" dhe koha, ose çfarë ndodhi. */
export function syncSummary(status: SyncStatus, now: Date = new Date(), i18n: I18n = currentI18n()): SyncSummary {
  const { t } = i18n
  if (status.syncing) return { tone: 'muted', title: t('sync.syncing'), detail: null }
  const last = status.last
  if (!last) return { tone: 'muted', title: t('sync.never'), detail: null }
  /** "I sinkronizuar për herë të fundit para 3 orësh.", kur dihet: thotë sa e vjetër është kopja te serveri. */
  const withLastOk = (text: string) => (last.okAt ? `${text} ${t('sync.lastOk', { when: relative(new Date(last.okAt), now, i18n) })}` : text)
  switch (last.status) {
    case 'ok':
      return { tone: 'success', title: t('sync.okTitle'), detail: relative(new Date(last.at), now, i18n) }
    case 'offline':
      return { tone: 'muted', title: t('shell.offline'), detail: withLastOk(t('sync.offlineDetail')) }
    case 'unreachable':
      return { tone: 'muted', title: t('sync.unreachableTitle'), detail: withLastOk(t('sync.unreachableDetail')) }
    case 'signed_out':
      return { tone: 'muted', title: t('sync.signedOutTitle'), detail: withLastOk(t('sync.signedOut')) }
    case 'error':
      return { tone: 'danger', title: t('sync.errorTitle'), detail: last.rejected > 0 ? t('sync.rejected', { count: last.rejected }) : t('sync.failed') }
  }
}
