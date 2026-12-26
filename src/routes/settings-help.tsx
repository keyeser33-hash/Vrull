import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Group, Row } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { feedbackRemote, useSyncStatus } from '@/data/app-data'
import { clearSentDraft, FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_MIN, type FeedbackKind, feedbackText, readDraft, saveDraft, type SendProblem, sendFeedback } from '@/data/feedback'
import { useServerDown } from '@/data/server-state'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'

// Cilësimet › Ndihmë dhe sugjerime (V117, SPEC §0.3l): pyetjet e shpeshta (lista që hapet) dhe fleta "Dërgo një
// sugjerim ose problem" (`?ndrysho=sugjerim`, që butoni mbrapa i Android-it ta mbyllë). Dërgimi do internet: pa të,
// butoni është i çaktivizuar dhe thotë "Duhet internet". Versioni dhe sinkronizimi i fundit shtohen vetë. Teksti ruhet në
// telefon ndërsa shkruhet dhe hiqet vetëm kur dërgohet (V225i).

const FAQ = ['sync', 'export', 'delete', 'ai', 'reminders', 'friends', 'weight', 'update'] as const
const SHEET = 'sugjerim'

export function HelpPage() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('help.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      <Group title={t('help.faq.title')}>
        {FAQ.map((key) => (
          <Question key={key} id={key} open={open === key} onToggle={() => setOpen(open === key ? null : key)} />
        ))}
      </Group>
      <Group>
        <Row label={t('help.send.row')} detail={t('help.send.rowDetail')} onClick={() => setParams({ ndrysho: SHEET })} />
      </Group>
      {params.get('ndrysho') === SHEET ? <SendSheet onClose={() => navigate(-1)} /> : null}
    </div>
  )
}

function Question({ id, open, onToggle }: { id: (typeof FAQ)[number]; open: boolean; onToggle: () => void }) {
  const { t } = useI18n()
  const panel = useId()
  return (
    <div className="border-b border-border last:border-b-0">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle} className="flex min-h-[52px] w-full items-center gap-3 py-1.5 pr-3 pl-4 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground">
        <span className="min-w-0 flex-1 type-body-strong">{t(`help.faq.${id}.q`)}</span>
        <Icon name="poshte" size={18} className={cn('shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <p id={panel} className="m-0 px-4 pb-3 type-body text-muted-foreground">
          {t(`help.faq.${id}.a`)}
        </p>
      ) : null}
    </div>
  )
}

const chipClass = (selected: boolean) =>
  cn(
    'min-h-11 rounded-pill border px-3.5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
    selected ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-muted-foreground',
  )

function SendSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const online = useOnline()
  const sync = useSyncStatus()
  const down = useServerDown()
  const [{ kind, body }, setDraft] = useState(() => readDraft())
  const [state, setState] = useState<'editing' | 'sending' | 'sent' | SendProblem>('editing')
  const write = (next: { kind: FeedbackKind; body: string }) => {
    setDraft(next)
    saveDraft(next)
  }
  const length = feedbackText(body).length
  const ready = length >= FEEDBACK_MIN && length <= FEEDBACK_MAX

  async function send() {
    setState('sending')
    const last = sync.last ? { status: sync.last.status, at: sync.last.at } : null
    const result = await sendFeedback(feedbackRemote, { kind, body }, { online: navigator.onLine, version: __APP_VERSION__, lastSync: last })
    if (result.ok) clearSentDraft(body)
    setState(result.ok ? 'sent' : result.problem)
  }

  const problem = state === 'editing' || state === 'sending' || state === 'sent' ? null : state
  // Arsyeja thuhet me tekstet e faqeve të tjera, edhe para prekjes; "u ruajt" vetëm kur ka çfarë të ruhet.
  const reason = !online ? null : problem === 'signed_out' ? t('server.signedOut') : problem === 'unreachable' || down ? t('server.noAnswer') : null
  const note = !online ? (body ? t('help.send.offline') : null) : reason && body ? `${reason} ${t('help.send.saved')}` : reason

  if (state === 'sent') {
    return (
      <Sheet title={t('help.send.thanks')} description={t('help.send.thanksBody')} onClose={onClose}>
        <Button variant="secondary" size="lg" className="w-full" onClick={onClose}>
          {t('common.close')}
        </Button>
      </Sheet>
    )
  }
  return (
    <Sheet
      title={t('help.send.title')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" className="w-full" disabled={!online || !ready || state === 'sending'} onClick={() => void send()}>
          {!online ? t('help.send.needsInternet') : state === 'sending' ? t('help.send.sending') : t('help.send.submit')}
        </Button>
      }
    >
      <div role="group" aria-label={t('help.send.kind')} className="flex shrink-0 gap-2">
        {FEEDBACK_KINDS.map((item) => (
          <button key={item} type="button" aria-pressed={kind === item} onClick={() => write({ kind: item, body })} className={chipClass(kind === item)}>
            {t(`help.kind.${item}`)}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-2">
        <span className="type-label text-muted-foreground">{t('help.send.bodyLabel')}</span>
        <textarea
          value={body}
          rows={5}
          maxLength={FEEDBACK_MAX}
          onChange={(event) => {
            write({ kind, body: event.target.value })
            if (problem) setState('editing')
          }}
          className={cn(inputClass, surfaceClass, 'h-auto min-h-32 resize-none py-3')}
        />
      </label>
      <p className="m-0 type-caption text-muted-foreground tabular-nums">
        {t('help.send.count', { count: length, max: FEEDBACK_MAX })} · {t('help.send.hint')}
      </p>
      {note ? (
        <p role={problem ? 'alert' : 'status'} className={cn('m-0 type-body', problem ? 'text-danger' : 'text-muted-foreground')}>
          {note}
        </p>
      ) : problem && online ? (
        <p role="alert" className="m-0 type-body text-danger">
          {t('help.send.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}
