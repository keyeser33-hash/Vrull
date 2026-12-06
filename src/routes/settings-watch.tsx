import { useState } from 'react'
import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { watchPlugin } from '@/watch/native'
import type { WatchPlugin, WatchStatus } from '@/watch/plugin'
import { useWatchStatus } from '@/watch/use-watch'
import { watchVersionNote } from '@/watch/versions'

// Cilësimet › Ora (V132): gjendja e lidhjes, çfarë bën ora, versioni i orës kundrejt telefonit, "Provo në orë" (një dridhje
// prove) dhe hapat e instalimit të APK-së së orës (pa Play Store, me ADB pa tel; përditësimi brenda app-it nuk e arrin
// orën). Në web: "Vetëm në telefon". Lidhja te Release-t e GitHub-it është e vetmja lidhje me jashtë.

const RELEASES = 'https://github.com/keyeser33-hash/Vrull/releases'
const STEPS = ['step1', 'step2', 'step3', 'step4', 'step5'] as const
const DOES = ['set', 'rest', 'heart'] as const

type Trial = 'idle' | 'busy' | 'sent' | 'failed'

export function WatchPage() {
  const { t } = useI18n()
  const [plugin] = useState(watchPlugin)
  const status = useWatchStatus(plugin)
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('watch.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      <p className="type-body text-muted-foreground">{t('watch.intro')}</p>
      {status ? <StateCard plugin={plugin} status={status} /> : null}
      <Group title={t('watch.does.title')}>
        <ul className="m-0 flex list-none flex-col p-0">
          {DOES.map((key) => (
            <li key={key} className="border-b border-border px-4 py-3 type-body last:border-b-0">
              {t(`watch.does.${key}`)}
            </li>
          ))}
        </ul>
      </Group>
      <section aria-labelledby="watch-install" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
        <h2 id="watch-install" className="type-title">
          {t('watch.install.title')}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t('watch.install.intro')}</p>
        <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 type-body marker:text-muted-foreground">
          {STEPS.map((key) => (
            <li key={key}>{t(`watch.install.${key}`, { version: __APP_VERSION__ })}</li>
          ))}
        </ol>
        <p className="m-0 type-caption text-muted-foreground">{t('watch.install.update')}</p>
        <a href={RELEASES} target="_blank" rel="noreferrer" className="inline-flex min-h-touch items-center self-start text-ember-text underline underline-offset-2">
          {t('watch.install.release')}
        </a>
      </section>
      <Group>
        <LinkRow to="/cilesimet/privatesia" label={t('privacy.title')} />
      </Group>
    </div>
  )
}

function StateCard({ plugin, status }: { plugin: WatchPlugin | null; status: WatchStatus }) {
  const { t } = useI18n()
  const [trial, setTrial] = useState<Trial>('idle')
  const note = status.state === 'connected' ? watchVersionNote(status.watchVersion, __APP_VERSION__) : null
  const ping = async () => {
    if (!plugin) return
    setTrial('busy')
    try {
      await plugin.ping()
      setTrial('sent')
    } catch {
      setTrial('failed')
    }
  }
  return (
    <section aria-labelledby="watch-state" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
      <div className="flex flex-col gap-1">
        <h2 id="watch-state" className="type-title">
          {t(`watch.state.${status.state}`)}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t(`watch.detail.${status.state}`)}</p>
      </div>
      {note ? (
        <p role={note === 'older' ? 'status' : undefined} className={cn('m-0 tabular-nums', note === 'older' ? 'type-body-strong' : 'type-body text-muted-foreground')}>
          {t(`watch.version.${note}`, { watch: status.watchVersion ?? '', phone: __APP_VERSION__ })}
        </p>
      ) : null}
      {status.state === 'connected' ? (
        <>
          <Button variant="primary" size="lg" className="w-full" disabled={trial === 'busy'} onClick={() => void ping()}>
            {t('watch.try')}
          </Button>
          {trial === 'sent' || trial === 'failed' ? (
            <p role="status" className="m-0 type-body">
              {t(trial === 'sent' ? 'watch.try.sent' : 'watch.try.failed')}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  )
}

/** Rreshti te Cilësimet › Lidhjet, me gjendjen si vlerë. */
export function WatchRow() {
  const { t } = useI18n()
  const [plugin] = useState(watchPlugin)
  const status = useWatchStatus(plugin)
  const value = status ? t(`watch.state.${status.state}`) : undefined
  return <LinkRow to="/cilesimet/ora" label={t('watch.title')} value={value} ariaLabel={value ? `${t('watch.title')}, ${value}` : undefined} />
}
