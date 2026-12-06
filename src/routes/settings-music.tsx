import { useEffect, useRef, useState } from 'react'
import { EmptyState } from '@/components/layout/empty-state'
import { Group } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { ListRow } from '@/components/ui/list-row'
import type { MusicTrack } from '@/data/db'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { localLibrary, localPlayer } from '@/music-local'
import { useLocalPlayer, useMusicTracks } from '@/music-local/hooks'
import { nativeLocalMusic } from '@/music-local/native'
import { clock } from './training-format'

// Cilësimet › Muzika ime (V137, SPEC §0.3p): skedarët audio të telefonit që luan Vrull me Media3 (njoftimi i medias dhe
// ekrani i kyçur vijnë nga shërbimi). "Shto skedarë" dhe "Shto një dosje" hapin zgjedhësin e sistemit; lista ruhet vetëm
// në telefon. Këngën që luan e dallon pika e prushit dhe fjala "Po luan"; skedari që mungon del "Nuk gjendet" dhe
// kapërcehet; "Hiq" ka "Zhbëj" si te Ushqimi.

const UNDO_MS = 6000

interface Notice {
  text: string
  undo?: () => Promise<void>
}

const length = (track: MusicTrack) => (track.durationMs ? clock(Math.round(track.durationMs / 1000)) : null)

export function MusicLibraryPage() {
  const { t } = useI18n()
  const tracks = useMusicTracks()
  const { state, session } = useLocalPlayer(true)
  const available = localPlayer.available()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const timer = useRef<number | undefined>(undefined)

  // Skedarët që u fshinë ose u zhvendosën që nga hera e fundit.
  useEffect(() => {
    void localLibrary.checkFiles()
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = (next: Notice) => {
    window.clearTimeout(timer.current)
    setNotice(next)
    timer.current = window.setTimeout(() => setNotice(null), UNDO_MS)
  }

  async function pick(kind: 'pickFiles' | 'pickFolder') {
    setBusy(true)
    try {
      const { tracks: picked } = await nativeLocalMusic[kind]()
      const added = await localLibrary.add(picked)
      // Anulimi kthen listë bosh: asnjë mesazh.
      if (picked.length > 0) show({ text: added.length > 0 ? t('musicLocal.added', { count: added.length }) : t('musicLocal.addedNone') })
    } catch {
      show({ text: t('musicLocal.failed') })
    } finally {
      setBusy(false)
    }
  }

  async function remove(track: MusicTrack) {
    const removed = await localLibrary.remove([track.uri])
    // Kënga që po luan hiqet edhe nga luajtësi: radha ndalet.
    if (state?.uri === track.uri) await localPlayer.stop()
    show({ text: t('musicLocal.removed', { song: track.title }), undo: removed.length ? () => localLibrary.restore(removed) : undefined })
  }

  const rows = tracks ?? []
  const playing = session?.status === 'playing' || session?.status === 'buffering'
  const shuffle = state?.shuffle ?? false
  const playFrom = (uri?: string, shuffled?: boolean) => void localPlayer.playList(rows, { startUri: uri, shuffle: shuffled })
  const toggleShuffle = () => (session ? void localPlayer.setShuffle(!shuffle) : playFrom(undefined, true))

  const actions = (primary: boolean) => (
    <div className="flex flex-col gap-2.5">
      <Button variant={primary ? 'primary' : 'secondary'} size="lg" disabled={!available || busy} onClick={() => void pick('pickFiles')}>
        <Icon name="plus" size={18} />
        {t('musicLocal.add')}
      </Button>
      <Button variant="outline" size="lg" disabled={!available || busy} onClick={() => void pick('pickFolder')}>
        <Icon name="skedari" size={18} />
        {t('musicLocal.addFolder')}
      </Button>
      {available ? null : <p className="type-caption text-muted-foreground">{t('musicLocal.unavailable')}</p>}
    </div>
  )

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('musicLocal.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      {tracks === undefined ? null : rows.length === 0 ? (
        <EmptyState
          title={t('musicLocal.empty.title')}
          intro={t('musicLocal.empty.intro')}
          items={[
            { title: t('musicLocal.empty.stay'), text: t('musicLocal.empty.stayText') },
            { title: t('musicLocal.empty.list'), text: t('musicLocal.empty.listText') },
            { title: t('musicLocal.empty.beat'), text: t('musicLocal.empty.beatText') },
          ]}
          action={actions(true)}
        />
      ) : (
        <>
          <p className="type-body text-muted-foreground">{t('musicLocal.intro')}</p>
          {actions(false)}
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="icon" className="rounded-pill" aria-label={t(playing ? 'musicLocal.pause' : 'musicLocal.resume')} disabled={!available} onClick={() => (session ? void localPlayer.control(playing ? 'pause' : 'play') : playFrom())}>
              <Icon name={playing ? 'pauze' : 'luaj'} size={22} />
            </Button>
            <Button variant="secondary" size="icon" className="rounded-pill" aria-label={t('musicLocal.next')} disabled={!available || !session} onClick={() => void localPlayer.control('next')}>
              <Icon name="kenga-para" size={22} />
            </Button>
            <Button
              variant={shuffle ? 'primary' : 'secondary'}
              size="icon"
              className="rounded-pill"
              aria-label={t(shuffle ? 'musicLocal.shuffleOn' : 'musicLocal.shuffle')}
              aria-pressed={shuffle}
              disabled={!available}
              onClick={toggleShuffle}
            >
              <Icon name="nderro" size={22} />
            </Button>
          </div>
          <Group title={t('musicLocal.list')}>
            <ul className="flex flex-col px-4">
              {rows.map((track) => {
                const current = session !== null && state?.uri === track.uri
                const detail = [track.missing ? t('musicLocal.missing') : null, track.artist, length(track)].filter(Boolean).join(' · ')
                return (
                  <ListRow
                    key={track.uri}
                    name={
                      <span className="flex items-center gap-2">
                        {current ? <span data-current aria-hidden className="size-2 shrink-0 rounded-pill bg-ember-text" /> : null}
                        <span className={cn('truncate', current && 'text-ember-text')}>{track.title}</span>
                      </span>
                    }
                    detail={current ? [t(playing ? 'musicLocal.playing' : 'musicLocal.paused'), detail].filter(Boolean).join(' · ') : detail}
                    onSelect={available && !track.missing ? () => playFrom(track.uri, shuffle) : undefined}
                    action={
                      <Button variant="ghost" size="icon" className="rounded-pill text-muted-foreground" aria-label={t('musicLocal.remove', { song: track.title })} onClick={() => void remove(track)}>
                        <Icon name="mbyll-vrull" size={20} />
                      </Button>
                    }
                    className={cn(track.missing && 'text-muted-foreground')}
                  />
                )
              })}
            </ul>
          </Group>
        </>
      )}
      {notice ? (
        <div role="status" className="mx-auto flex min-h-button w-full max-w-[448px] items-center justify-between gap-3 rounded-md bg-foreground py-1 pr-1.5 pl-4 text-background">
          <span className="min-w-0 text-[15px] leading-5 font-semibold tabular-nums">{notice.text}</span>
          {notice.undo ? (
            <Button
              variant="ghost"
              className="text-background underline underline-offset-[3px]"
              onClick={() => {
                const undo = notice.undo
                setNotice(null)
                void undo?.()
              }}
            >
              {t('musicLocal.undo')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
