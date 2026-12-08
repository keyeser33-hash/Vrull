import { useEffect, useState } from 'react'
import type { MusicTrack } from '@/data/db'
import { localLibrary, localPlayer } from './index'
import type { PlayerSnapshot } from './player'

// Hook-et e "Muzikës sime": lista dhe gjendja e luajtësit. Në shfletues (pa plugin) lista del bosh pa lexuar bazën.

/** Lista e këngëve; undefined sa kohë lexon. */
export function useMusicTracks(): MusicTrack[] | undefined {
  const [tracks, setTracks] = useState<MusicTrack[] | undefined>(undefined)
  useEffect(() => {
    let live = true
    const read = () =>
      void localLibrary.list().then((rows) => {
        if (live) setTracks(rows)
      })
    read()
    const stop = localLibrary.subscribe(read)
    return () => {
      live = false
      stop()
    }
  }, [])
  return tracks
}

/** Numri i këngëve; 0 kur plugin-i mungon (pa lexuar bazën), undefined sa kohë lexon. */
export function useTrackCount(): number | undefined {
  const available = localPlayer.available()
  const [count, setCount] = useState<number | undefined>(undefined)
  useEffect(() => {
    if (!available) return
    let live = true
    const read = () =>
      void localLibrary.count().then((value) => {
        if (live) setCount(value)
      })
    read()
    const stop = localLibrary.subscribe(read)
    return () => {
      live = false
      stop()
    }
  }, [available])
  return available ? count : 0
}

const EMPTY: PlayerSnapshot = { state: null, session: null }

/** Gjendja e luajtësit sa kohë `enabled`. */
export function useLocalPlayer(enabled: boolean): PlayerSnapshot {
  const available = localPlayer.available()
  const [snapshot, setSnapshot] = useState<PlayerSnapshot>(() => localPlayer.snapshot())
  useEffect(() => {
    if (!enabled || !available) return
    return localPlayer.subscribe(setSnapshot)
  }, [enabled, available])
  return enabled && available ? snapshot : EMPTY
}
