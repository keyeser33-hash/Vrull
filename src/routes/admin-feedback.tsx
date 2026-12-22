import { useCallback, useEffect, useState } from 'react'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { feedbackRemote } from '@/data/app-data'
import { type FeedbackItem, listFeedback, type ListResult, markRead } from '@/data/feedback'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'

// Cilësimet › Admin › Sugjerimet (V117, SPEC §0.3l): ide dhe probleme nga përdoruesit, më të rejat të parat, me
// versionin dhe sinkronizimin e dërguar vetë; "Shëno si të lexuar". Vetëm me internet (lista vjen nga serveri).

type State = { kind: 'loading' } | { kind: 'error'; error: 'offline' | 'forbidden' | 'failed' } | { kind: 'ready'; items: FeedbackItem[] }

const fromResult = (result: ListResult): State => (result.ok ? { kind: 'ready', items: result.items } : { kind: 'error', error: result.error })

export function AdminFeedbackPage() {
  const { t } = useI18n()
  const online = useOnline()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [markFailed, setMarkFailed] = useState(false)

  const load = useCallback(async () => setState(fromResult(await listFeedback(feedbackRemote, navigator.onLine))), [])
  useEffect(() => {
    let active = true
    void listFeedback(feedbackRemote, online).then((result) => {
      if (active) setState(fromResult(result))
    })
    return () => {
      active = false
    }
  }, [online])

  async function read(item: FeedbackItem) {
    const at = new Date()
    const done = await markRead(feedbackRemote, item.id, at)
    setMarkFailed(!done)
    if (done) setState((current) => (current.kind === 'ready' ? { kind: 'ready', items: current.items.map((row) => (row.id === item.id ? { ...row, readAt: at.toISOString() } : row)) } : current))
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={t('help.admin.title')} back={t('settings.backToSettings')} fallback="/cilesimet/admin" />
      {state.kind === 'loading' ? <div aria-hidden className="h-[240px] rounded-xl bg-surface" /> : null}
      {state.kind === 'error' ? (
        <div role="alert" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
          <p className="m-0 flex gap-2.5 type-body-l">
            {state.error === 'offline' ? <Icon name="pa-internet" size={20} className="mt-0.5 shrink-0" /> : null}
            {t(state.error === 'offline' ? 'help.admin.offline' : state.error === 'forbidden' ? 'help.admin.forbidden' : 'help.admin.failed')}
          </p>
          {state.error === 'failed' ? (
            <Button variant="secondary" className="self-start" onClick={() => void load()}>
              {t('help.admin.retry')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {state.kind === 'ready' && state.items.length === 0 ? <p className="m-0 px-1 type-body text-muted-foreground">{t('help.admin.empty')}</p> : null}
      {markFailed ? (
        <p role="alert" className="m-0 type-body text-danger">
          {t('help.admin.markFailed')}
        </p>
      ) : null}
      {state.kind === 'ready' && state.items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {state.items.map((item) => (
            <FeedbackCard key={item.id} item={item} onRead={() => void read(item)} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

const SYNC_STATUS = ['ok', 'error', 'offline', 'unreachable', 'signed_out'] as const

function FeedbackCard({ item, onRead }: { item: FeedbackItem; onRead: () => void }) {
  const { t, fmt } = useI18n()
  const when = (iso: string) => `${fmt.date(new Date(iso), { weekday: false })}, ${fmt.time(new Date(iso))}`
  const status = item.sync ? (SYNC_STATUS.find((key) => key === item.sync?.status) ?? 'other') : null
  return (
    <li className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-4', item.readAt && 'opacity-70')}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="type-label text-muted-foreground">{t(`help.kind.${item.kind}`)}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{when(item.createdAt)}</span>
      </div>
      <p className="m-0 whitespace-pre-wrap break-words type-body-l">{item.body}</p>
      <p className="m-0 type-caption text-muted-foreground tabular-nums">
        {item.appVersion ? `${t('help.admin.version', { version: item.appVersion })} · ` : ''}
        {item.sync && status ? t('help.admin.syncLine', { status: t(`help.admin.sync.${status}`), when: when(item.sync.at) }) : t('help.admin.syncNone')}
      </p>
      {item.readAt ? (
        <span className="type-caption text-muted-foreground">{t('help.admin.read')}</span>
      ) : (
        <Button variant="secondary" className="self-start" aria-label={t('help.admin.markReadFor', { text: item.body.slice(0, 40) })} onClick={onRead}>
          {t('help.admin.markRead')}
        </Button>
      )}
    </li>
  )
}
