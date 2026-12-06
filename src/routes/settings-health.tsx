import { useEffect, useState } from 'react'
import { readHealthNow, useAuth } from '@/data/app-data'
import { Group, LinkRow, Row, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { connectHealth, HEALTH_PERMISSIONS, type HealthConnection, type HealthState, readHealth } from '@/health/connection'
import { healthPlugin } from '@/health/native'
import type { HealthConnectPlugin } from '@/health/plugin'
import { useI18n } from '@/i18n/use-i18n'
import { onAppResume } from '@/lib/app-visibility'
import { cn } from '@/lib/cn'

// Cilësimet › Health Connect (V125): gjendja, "Lidhe" (dialogu i lejeve të Health Connect), lista e katër lejeve, ku
// mbeten të dhënat dhe "Shkëpute". Lejet hiqen vetëm te cilësimet e Health Connect, ndaj "Shkëpute" i hap ato. Gjendja
// lexohet sërish kur app-i kthehet përpara (nga Play ose nga cilësimet e Health Connect). Në web: "Vetëm në telefon".

type Shown = HealthState | 'web'

const AVAILABLE: readonly HealthState[] = ['off', 'partial', 'on']

/** Gjendja e lidhjes nga plugin-i, e lexuar sërish kur app-i kthehet përpara; undefined sa kohë lexon. */
function useHealthConnection(plugin: HealthConnectPlugin | null, userId: string | null) {
  const [connection, setConnection] = useState<HealthConnection | undefined>(undefined)
  useEffect(() => {
    let live = true
    const read = () =>
      void readHealth(plugin, userId).then((next) => {
        if (live) setConnection(next)
      })
    read()
    const stop = onAppResume(read)
    return () => {
      live = false
      stop()
    }
  }, [plugin, userId])
  return { connection, setConnection }
}

const shownState = (plugin: HealthConnectPlugin | null, connection: HealthConnection | undefined): Shown | undefined =>
  plugin ? connection?.state : 'web'

export function HealthConnectPage() {
  const { t } = useI18n()
  const [plugin] = useState(healthPlugin)
  const { userId } = useAuth()
  const { connection, setConnection } = useHealthConnection(plugin, userId)
  const [busy, setBusy] = useState(false)
  // "Lidhe" mbaroi pa asnjë leje: pas dy refuzimeve Android nuk e tregon më dialogun, ose dialogu u mbyll nga lidhja e privatësisë.
  const [noneGiven, setNoneGiven] = useState(false)
  const shown = shownState(plugin, connection)
  const available = shown !== undefined && shown !== 'web' && AVAILABLE.includes(shown)

  const connect = async () => {
    setBusy(true)
    try {
      const next = await connectHealth(plugin, userId)
      setConnection(next)
      setNoneGiven(next.state === 'off')
      // Hapat dhe pjesa tjetër lexohen menjëherë, jo vetëm kur app-i kthehet nga sfondi.
      if (next.state === 'on' || next.state === 'partial') void readHealthNow()
    } finally {
      setBusy(false)
    }
  }
  const openSettings = () => void plugin?.openSettings().catch(() => undefined)
  const openInstall = () => void plugin?.openInstall().catch(() => undefined)

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('health.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      <p className="type-body text-muted-foreground">{t('health.intro')}</p>

      {shown ? (
        <section aria-labelledby="health-state" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
          <div className="flex flex-col gap-1">
            <h2 id="health-state" className="type-title">
              {t(`health.state.${shown}`)}
            </h2>
            <p className="m-0 type-body text-muted-foreground">{t(`health.detail.${shown}`)}</p>
          </div>
          {shown === 'off' || shown === 'partial' ? (
            <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => void connect()}>
              {t('health.connect')}
            </Button>
          ) : null}
          {shown === 'not_installed' || shown === 'update_required' ? (
            <Button variant="primary" size="lg" className="w-full" onClick={openInstall}>
              {t(shown === 'not_installed' ? 'health.install' : 'health.update')}
            </Button>
          ) : null}
          {noneGiven && shown === 'off' ? (
            <div role="status" className="flex flex-col gap-2">
              <p className="m-0 type-body">{t('health.noneGiven')}</p>
              <Button variant="secondary" className="w-full" onClick={openSettings}>
                {t('health.openSettings')}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <Group title={t('health.permissions')}>
        <ul className="m-0 flex list-none flex-col p-0">
          {HEALTH_PERMISSIONS.map((key) => {
            const value = available && connection ? t(connection.permissions[key] ? 'health.permission.granted' : 'health.permission.denied') : null
            return (
              <li key={key} className={rowClass}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="type-body-strong">{t(`health.permission.${key}`)}</span>
                  <span className="type-caption text-muted-foreground">{t(`health.permission.${key}Detail`)}</span>
                </span>
                {value ? <span className="shrink-0 text-right type-body text-muted-foreground">{value}</span> : null}
              </li>
            )
          })}
        </ul>
      </Group>

      <p className="type-caption text-muted-foreground">{t('health.privacy')}</p>
      <Group>
        <LinkRow to="/cilesimet/privatesia" label={t('health.privacyLink')} />
        {shown === 'on' || shown === 'partial' ? <Row label={t('health.disconnect')} detail={t('health.disconnectDetail')} onClick={openSettings} action /> : null}
      </Group>
    </div>
  )
}

/** Rreshti te Cilësimet › Lidhjet, me gjendjen si vlerë. */
export function HealthConnectRow() {
  const { t } = useI18n()
  const [plugin] = useState(healthPlugin)
  const { userId } = useAuth()
  const { connection } = useHealthConnection(plugin, userId)
  const shown = shownState(plugin, connection)
  const value = shown ? t(`health.state.${shown}`) : undefined
  return <LinkRow to="/cilesimet/health-connect" label={t('health.title')} value={value} ariaLabel={value ? `${t('health.title')}, ${value}` : undefined} />
}
