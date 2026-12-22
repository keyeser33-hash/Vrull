import { type ChangeEvent, useId, useRef, useState } from 'react'
import { Group, Row, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { deleteMyAccount, restoreFromExport, useAuth } from '@/data/app-data'
import { type ParsedExport, parseExport, RESTORE_MAX_BYTES, type RestoreProblem, type RestoreResult, restorePreview } from '@/data/restore'
import { shareExport } from '@/data/share-export'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'

// Cilësimet › Llogaria (V113, V114, SPEC §0.3l): emaili, eksporti dhe rikthimi nga një eksport, fshirja e llogarisë.

type Dialog = 'restore' | 'delete' | null

export function AccountPage() {
  const { t } = useI18n()
  const session = useAuth()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [exporting, setExporting] = useState(false)
  const [exportProblem, setExportProblem] = useState(false)
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState<RestoreProblem | null>(null)
  const [file, setFile] = useState<Extract<ParsedExport, { ok: true }>['file'] | null>(null)
  const input = useRef<HTMLInputElement>(null)

  async function exportData() {
    setExporting(true)
    setExportProblem(false)
    try {
      await shareExport()
    } catch {
      setExportProblem(true)
    } finally {
      setExporting(false)
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    setProblem(null)
    if (chosen.size > RESTORE_MAX_BYTES) {
      setProblem('too_big')
      return
    }
    setReading(true)
    try {
      const parsed = parseExport(await chosen.text())
      if (parsed.ok) {
        setFile(parsed.file)
        setDialog('restore')
      } else {
        setProblem(parsed.problem)
      }
    } catch {
      setProblem('not_json')
    } finally {
      setReading(false)
    }
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('account.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />

      <Group title={t('account.group.signIn')}>
        <div className={cn(rowClass, 'min-h-16 py-2.5')}>
          <span className="type-body-strong">{t('account.email')}</span>
          <span className="min-w-0 flex-1 truncate text-right type-body text-muted-foreground">{session.email ?? t('account.emailMissing')}</span>
        </div>
      </Group>

      <Group title={t('account.group.data')}>
        <Row
          label={exporting ? t('settings.exporting') : t('settings.export')}
          ariaLabel={exporting ? t('settings.exporting') : t('settings.export')}
          detail={t('settings.exportHint')}
          value="JSON"
          disabled={exporting}
          onClick={() => void exportData()}
        />
        {exportProblem ? (
          <p role="alert" className="border-t border-border px-4 py-3 type-caption text-danger">
            {t('settings.exportFailed')}
          </p>
        ) : null}
        <Row
          label={reading ? t('account.restore.reading') : t('account.restore.row')}
          detail={t('account.restore.hint')}
          disabled={reading}
          onClick={() => input.current?.click()}
        />
        {problem ? (
          <p role="alert" className="border-t border-border px-4 py-3 type-caption text-danger">
            {t(`account.restore.problem.${problem}`, { app: APP_NAME })}
          </p>
        ) : null}
        <input ref={input} type="file" accept=".json,application/json" hidden aria-hidden tabIndex={-1} data-testid="restore-input" onChange={(event) => void pick(event)} />
      </Group>

      <Group title={t('account.group.danger')}>
        <button type="button" className={cn(rowClass, 'text-danger')} onClick={() => setDialog('delete')}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong">{t('account.delete.row')}</span>
            <span className="type-caption text-muted-foreground">{t('account.delete.hint')}</span>
          </span>
        </button>
      </Group>

      {dialog === 'restore' && file ? <RestoreSheet file={file} onClose={() => setDialog(null)} /> : null}
      {dialog === 'delete' ? <DeleteSheet admin={session.admin} onExport={exportData} onClose={() => setDialog(null)} /> : null}
    </div>
  )
}

function RestoreSheet({ file, onClose }: { file: Extract<ParsedExport, { ok: true }>['file']; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const preview = restorePreview(file)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [result, setResult] = useState<RestoreResult | null>(null)

  async function restore() {
    setBusy(true)
    setFailed(false)
    try {
      setResult(await restoreFromExport(file))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <Sheet title={t('account.restore.doneTitle')} onClose={onClose}>
        <p className="type-body tabular-nums">
          {[t('account.restore.added', { count: result.added }), t('account.restore.updated', { count: result.updated }), t('account.restore.skipped', { count: result.skipped })].join(', ')}
        </p>
        <p className="type-caption text-muted-foreground">{t('account.restore.doneNote')}</p>
      </Sheet>
    )
  }

  const exportedAt = new Date(preview.exportedAt)
  return (
    <Sheet
      title={t('account.restore.title')}
      description={Number.isNaN(exportedAt.getTime()) ? undefined : t('account.restore.source', { date: fmt.date(exportedAt), version: preview.version })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void restore()}>
          {busy ? t('account.restore.restoring') : t('account.restore.confirm')}
        </Button>
      }
    >
      <ul className="flex flex-col gap-1 type-body tabular-nums">
        <li>{t('account.restore.workouts', { count: preview.workouts })}</li>
        <li>{t('account.restore.sets', { count: preview.sets })}</li>
        <li>{t('account.restore.foodDays', { count: preview.foodDays })}</li>
        <li>{t('account.restore.measurements', { count: preview.measurements })}</li>
      </ul>
      <p className="type-caption text-muted-foreground">{t('account.restore.note')}</p>
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('account.restore.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}

const ITEMS = ['server', 'phone', 'media', 'card', 'challenges'] as const

function DeleteSheet({ admin, onExport, onClose }: { admin: boolean; onExport: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n()
  const online = useOnline()
  const fieldId = useId()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'failed' | 'offline' | 'signed_out' | 'admin' | null>(null)
  const word = t('account.delete.word')
  // Fjala krahasohet pa dallim shkronjash; etiketa e tregon fjalën ashtu si në katalog.
  const ready = typed.trim().toLocaleLowerCase() === word.toLocaleLowerCase() && online && !admin && !busy

  async function remove() {
    setBusy(true)
    setError(null)
    const result = await deleteMyAccount()
    // Pas suksesit app-i kthehet te hyrja vetë: sesioni mbyllet dhe porta ndërron ekranin.
    if (!result.ok) {
      setError(result.error)
      setBusy(false)
    }
  }

  const note = admin ? t('account.delete.admin') : !online ? t('account.delete.offline') : error === 'signed_out' ? t('account.delete.signInFirst') : error ? t('account.delete.failed') : null
  return (
    <Sheet
      title={t('account.delete.title')}
      onClose={onClose}
      footer={
        <Button variant="danger" size="xl" disabled={!ready} onClick={() => void remove()}>
          {busy ? t('account.delete.deleting') : !online ? t('account.delete.needsInternet') : t('account.delete.confirm')}
        </Button>
      }
    >
      <p className="type-body">{t('account.delete.intro')}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5 type-body">
        {ITEMS.map((item) => (
          <li key={item}>{t(`account.delete.item.${item}`)}</li>
        ))}
      </ul>
      <p className="type-body-strong">{t('account.delete.irreversible')}</p>
      <Button variant="outline" size="lg" disabled={busy} onClick={() => void onExport()}>
        {t('account.delete.exportFirst')}
      </Button>
      <label htmlFor={fieldId} className="type-label text-muted-foreground">
        {t('account.delete.typeLabel', { word })}
      </label>
      <input
        id={fieldId}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        disabled={busy || admin}
        className={cn(inputClass, 'h-button text-[17px]')}
      />
      {note ? (
        <p role="alert" className="type-caption text-danger">
          {note}
        </p>
      ) : null}
    </Sheet>
  )
}
