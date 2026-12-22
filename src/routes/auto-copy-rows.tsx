import { useEffect, useState } from 'react'
import { Row, SwitchRow } from '@/components/layout/list-group'
import { store, useAuth, useLocalQuery } from '@/data/app-data'
import { AUTO_COPY_KEY, AUTO_COPY_OFF_KEY, type CopyState } from '@/data/auto-copy'
import { copyNow } from '@/data/auto-copy-hook'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { copyFiles } from '@/lib/copy-files'

// Cilësimet › Llogaria, grupi "Të dhënat" (V165): çelësi i kopjes automatike, kopja e fundit dhe "Ruaj një kopje tani".
// Pa mbështetje (web, Android nën 11) rreshtat nuk dalin fare.

export function AutoCopyRows() {
  const [supported, setSupported] = useState(false)
  useEffect(() => {
    let cancelled = false
    void copyFiles.supported().then((value) => {
      if (!cancelled) setSupported(value)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return supported ? <Rows /> : null
}

function Rows() {
  const { t, fmt } = useI18n()
  const { userId } = useAuth()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const view = useLocalQuery(
    async () => ({
      off: (await store.readDevice(AUTO_COPY_OFF_KEY)) === true,
      state: (await store.readDevice(AUTO_COPY_KEY)) as CopyState | undefined,
    }),
    [],
  )
  if (!view) return null
  // Kopja e një llogarie tjetër (telefon i përbashkët) nuk tregohet si e imja.
  const state = view.state?.userId === userId ? view.state : undefined

  async function save() {
    setSaving(true)
    setSaved(false)
    const outcome = await copyNow()
    setSaved(outcome === 'saved')
    setSaving(false)
  }

  const at = state?.at ? new Date(state.at) : null
  const when = at
    ? localDate(at) === localDate(store.now())
      ? t('copy.today', { time: fmt.time(at) })
      : `${fmt.date(at)}, ${fmt.time(at)}`
    : null
  // Një sukses e pastron `failedAt`, ndaj kur është, dështimi është prova e fundit.
  const failed = state?.failedAt ? (state.reason ?? 'unknown') : null
  const label = saving ? t('copy.saving') : saved && !failed ? t('copy.saved') : t('copy.save')
  return (
    <>
      <SwitchRow label={t('copy.auto')} detail={t('copy.autoDetail')} checked={!view.off} onChange={(on) => void store.writeDevice(AUTO_COPY_OFF_KEY, !on)} />
      <p role={failed ? 'alert' : undefined} className={cn('border-b border-border px-4 py-3 type-caption tabular-nums', failed ? 'text-danger' : 'text-muted-foreground')}>
        {failed ? t('copy.failed', { reason: t(`copy.reason.${failed}`) }) : when ? t('copy.last', { when }) : t('copy.none')}
      </p>
      <Row label={label} action disabled={saving} onClick={() => void save()} />
    </>
  )
}
