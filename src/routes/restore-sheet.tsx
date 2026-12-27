import { type ChangeEvent, type ReactNode, useRef, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import type { ExportFile } from '@/data/export'
import { parseExport, RESTORE_MAX_BYTES, type RestoreProblem, type RestoreResult, restorePreview } from '@/data/restore'
import { useI18n } from '@/i18n/use-i18n'

// Rikthimi nga një skedar JSON (V114), i përbashkët për Cilësimet › Llogaria dhe hyrjen (V166): zgjedhja e skedarit me
// kufirin e madhësisë dhe kontrollin e përmbajtjes, pastaj fleta me parapamjen dhe rezultatin. Çfarë bëhet me skedarin
// e vendos thirrësi (`onRestore`).

/**
 * Zgjedhja e skedarit: `inputProps` shkon te një `<input>` i fshehur, `choose` e hap, `file` është skedari i vlefshëm
 * (fleta), `problem` arsyeja kur nuk është (teksti: `account.restore.problem.*`, me `{app}`).
 */
export function useRestoreFile() {
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState<RestoreProblem | null>(null)
  const [file, setFile] = useState<ExportFile | null>(null)
  // Fleta rri te adresa (`kopja`): "mbrapa" e mbyll atë, jo faqen.
  const [shown, show, hide] = useSheetParam('kopja')
  const input = useRef<HTMLInputElement>(null)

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
        show()
      } else setProblem(parsed.problem)
    } catch {
      setProblem('not_json')
    } finally {
      setReading(false)
    }
  }

  return {
    file: shown ? file : null,
    reading,
    problem,
    choose: () => input.current?.click(),
    close: () => void hide(),
    inputProps: {
      ref: input,
      type: 'file',
      accept: '.json,application/json',
      hidden: true,
      'aria-hidden': true,
      tabIndex: -1,
      'data-testid': 'restore-input',
      onChange: (event: ChangeEvent<HTMLInputElement>) => void pick(event),
    } as const,
  }
}

/** Fleta e rikthimit: parapamja, shënimi (te hyrja `notice` thotë diçka tjetër), "Rikthe", pastaj rezultati. */
export function RestoreSheet({
  file,
  onRestore,
  notice,
  onClose,
}: {
  file: ExportFile
  onRestore: (file: ExportFile) => Promise<RestoreResult>
  notice?: ReactNode
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const preview = restorePreview(file)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [result, setResult] = useState<RestoreResult | null>(null)

  async function restore() {
    setBusy(true)
    setFailed(false)
    try {
      setResult(await onRestore(file))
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
      description={Number.isNaN(exportedAt.getTime()) ? undefined : t('account.restore.source', { date: fmt.date(exportedAt, { weekday: false }), version: preview.version })}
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
      {notice ?? <p className="type-caption text-muted-foreground">{t('account.restore.note')}</p>}
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('account.restore.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}
