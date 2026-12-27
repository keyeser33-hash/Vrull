import { useId, useState } from 'react'
import { Group, LinkRow, Row, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import type { DeleteAccountResult } from '@/data/account'
import { deleteMyAccount, restoreFromExport, store, useAuth, useLocalQuery } from '@/data/app-data'
import { AUTO_COPY_KEY, type CopyState } from '@/data/auto-copy'
import { shareCsv, shareExport } from '@/data/share-export'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { AutoCopyRows } from './auto-copy-rows'
import { RestoreSheet, useRestoreFile } from './restore-sheet'

// Cilësimet › Llogaria (V113, V114, SPEC §0.3l): emaili, kopja automatike, eksporti dhe rikthimi nga një eksport, fshirja e llogarisë.

export function AccountPage() {
  const { t } = useI18n()
  const session = useAuth()
  const [deleting, openDelete, closeDelete] = useSheetParam('llogaria')
  const [exporting, setExporting] = useState(false)
  const [exportProblem, setExportProblem] = useState(false)
  const [csvBusy, setCsvBusy] = useState(false)
  const [csvProblem, setCsvProblem] = useState(false)
  const restore = useRestoreFile()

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

  async function exportCsv() {
    setCsvBusy(true)
    setCsvProblem(false)
    try {
      await shareCsv()
    } catch {
      setCsvProblem(true)
    } finally {
      setCsvBusy(false)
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
        <AutoCopyRows />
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
          label={csvBusy ? t('settings.exporting') : t('files.csv.row')}
          detail={t('files.csv.hint')}
          disabled={csvBusy}
          onClick={() => void exportCsv()}
        />
        {csvProblem ? (
          <p role="alert" className="border-t border-border px-4 py-3 type-caption text-danger">
            {t('files.csv.failed')}
          </p>
        ) : null}
        <LinkRow to="/cilesimet/importo" label={t('files.import.row')} detail={t('files.import.rowHint')} />
        <Row
          label={restore.reading ? t('account.restore.reading') : t('account.restore.row')}
          detail={t('account.restore.hint')}
          disabled={restore.reading}
          onClick={restore.choose}
        />
        {restore.problem ? (
          <p role="alert" className="border-t border-border px-4 py-3 type-caption text-danger">
            {t(`account.restore.problem.${restore.problem}`, { app: APP_NAME })}
          </p>
        ) : null}
        <input {...restore.inputProps} />
      </Group>

      <Group title={t('account.group.danger')}>
        <button type="button" className={cn(rowClass, 'text-danger')} onClick={() => openDelete()}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong">{t('account.delete.row')}</span>
            <span className="type-caption text-muted-foreground">{t('account.delete.hint')}</span>
          </span>
        </button>
      </Group>

      {restore.file ? <RestoreSheet file={restore.file} onRestore={restoreFromExport} onClose={restore.close} /> : null}
      {deleting ? <DeleteSheet admin={session.admin} onExport={exportData} onClose={() => void closeDelete()} /> : null}
    </div>
  )
}

const ITEMS = ['server', 'phone', 'media', 'card', 'challenges'] as const

function DeleteSheet({ admin, onExport, onClose }: { admin: boolean; onExport: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n()
  const online = useOnline()
  const fieldId = useId()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Extract<DeleteAccountResult, { ok: false }>['error'] | null>(null)
  // Kopjet te Documents/Vrull (V165) mbeten pas fshirjes: thuhet vetëm kur ka pasur një të tillë.
  const copies = useLocalQuery(async () => Boolean(((await store.readDevice(AUTO_COPY_KEY)) as CopyState | undefined)?.at), [])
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

  const note = admin ? t('account.delete.admin') : !online ? t('account.delete.offline') : error === 'signed_out' ? t('account.delete.signInFirst') : error === 'unreachable' ? t('account.delete.unreachable') : error ? t('account.delete.failed') : null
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
      {copies ? <p className="type-caption text-muted-foreground">{t('copy.delete.stays')}</p> : null}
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
