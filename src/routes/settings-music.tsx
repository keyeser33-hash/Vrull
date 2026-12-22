import { useEffect, useRef, useState } from 'react'
import { FoodToastBar } from '@/components/food/food-toast'
import { useFoodToast } from '@/components/food/use-food-toast'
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
// kapërcehet; "Hiq" ka "Zhbëj" si te Ushqimi (`FoodToastBar` mbi tab-bar-in). Lejet e skedarit të hequr lirohen vetëm kur
// "Zhbëj" skadon, kur hiqet një këngë tjetër ose kur largohesh nga faqja; para kësaj "Zhbëj" e kthen me leje.

const length = (track: MusicTrack) => (track.durationMs ? clock(Math.round(track.durationMs / 1000)) : null)

export function MusicLibraryPage() {
  const { t } = useI18n()
  const titleOf = (track: MusicTrack) => track.title.trim() || t('musicLocal.untitled')
  const tracks = useMusicTracks()
  const { state, session } = useLocalPlayer(true)
  const available = localPlayer.available()
  const [busy, setBusy] = useState(false)
  const { toast, show, clear } = useFoodToast()
  // Skedarët e hequr që presin "Zhbëj": lejet lirohen kur ai skadon.
  const pending = useRef<string[]>([])
  const releasePending = () => {
    const uris = pending.current
    pending.current = []
    if (uris.length) void localLibrary.release(uris)
  }

  // Skedarët që u fshinë ose u zhvendosën që nga hera e fundit.
  useEffect(() => {
    void localLibrary.checkFiles()
  }, [])
  // "Zhbëj" skadoi (ose u zëvendësua): lejet lirohen. Largimi nga faqja bën të njëjtën.
  useEffect(() => {
    if (!toast) releasePending()
  }, [toast])
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
      releasePending()
    }
  }, [])

  // Mesazhet pa "Zhbëj" (shtimi, gabimi) dalin në të njëjtin vend dhe zhduken pas 6 sekondash.
  const [info, setInfo] = useState<string | null>(null)
  useEffect(() => {
    if (!info) return
    const timer = window.setTimeout(() => setInfo(null), 6000)
    return () => window.clearTimeout(timer)
  }, [info])

  async function pick(kind: 'pickFiles' | 'pickFolder') {
    setBusy(true)
    try {
      const { tracks: picked } = await nativeLocalMusic[kind]()
      const added = await localLibrary.add(picked)
      // Anulimi kthen listë bosh: asnjë mesazh.
      if (picked.length > 0) setInfo(added.length > 0 ? t('musicLocal.added', { count: added.length }) : t('musicLocal.addedNone'))
    } catch {
      setInfo(t('musicLocal.failed'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(track: MusicTrack) {
    // Heqja e re zëvendëson njoftimin e vjetër: lejet e asaj të vjetrës lirohen tani.
    releasePending()
    const removed = await localLibrary.remove([track.uri])
    // Kënga që po luan hiqet edhe nga luajtësi: radha ndalet.
    if (state?.uri === track.uri) await localPlayer.stop()
    if (removed.length === 0) return
    // Faqja u mbyll ndërsa kënga po hiqej: "Zhbëj" nuk del më, ndaj leja lirohet menjëherë.
    if (closed.current) return void localLibrary.release(removed.map((row) => row.uri))
    setInfo(null)
    pending.current = removed.map((row) => row.uri)
    show(t('musicLocal.removed', { song: titleOf(track) }), () => {
      // "Zhbëj": lejet mbeten, rreshti kthehet.
      pending.current = []
      return localLibrary.restore(removed)
    })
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
              variant={shuffle ? 'ink' : 'secondary'}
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
                        <span className={cn('truncate', current && 'text-ember-text')}>{titleOf(track)}</span>
                      </span>
                    }
                    detail={current ? [t(playing ? 'musicLocal.playing' : 'musicLocal.paused'), detail].filter(Boolean).join(' · ') : detail}
                    onSelect={available && !track.missing ? () => playFrom(track.uri, shuffle) : undefined}
                    action={
                      <Button variant="ghost" size="icon" className="rounded-pill text-muted-foreground" aria-label={t('musicLocal.remove', { song: titleOf(track) })} onClick={() => void remove(track)}>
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
      <div className="fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom))] z-20 flex flex-col gap-2 px-4 pb-2.5 empty:hidden">
        {toast ? (
          <FoodToastBar toast={toast} onClear={clear} />
        ) : info ? (
          <div role="status" className="mx-auto flex min-h-button w-full max-w-[448px] items-center rounded-md bg-foreground px-4 py-1 text-background">
            <span className="min-w-0 text-[15px] leading-5 font-semibold tabular-nums">{info}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
