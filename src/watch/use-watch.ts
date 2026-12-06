import { useEffect, useState } from 'react'
import { onAppResume } from '@/lib/app-visibility'
import { heartRateLine, LIVE_FRESH_MS } from './heart-rate'
import { watchPlugin } from './native'
import type { WatchPlugin, WatchStatus } from './plugin'

// Lidhja e ekraneve me plugin-in e orës (V129–V132): gjendja (e rilexuar kur app-i kthehet përpara) dhe ritmi i gjallë.

/** Gjendja e orës; `undefined` sa kohë lexon. Në web, "unsupported". Një gabim i plugin-it është "unsupported", jo rrëzim. */
export function useWatchStatus(plugin: WatchPlugin | null): WatchStatus | undefined {
  const [status, setStatus] = useState<WatchStatus | undefined>(plugin ? undefined : { state: 'unsupported', watchVersion: null })
  useEffect(() => {
    if (!plugin) return
    let live = true
    const read = () =>
      void plugin.status().then(
        (next) => live && setStatus(next),
        () => live && setStatus({ state: 'unsupported', watchVersion: null }),
      )
    read()
    const stop = onAppResume(read)
    return () => {
      live = false
      stop()
    }
  }, [plugin])
  return status
}

/** Ritmi i fundit i orës për rreshtin e seancës: numri, ose null kur nuk ka ritëm të freskët. Pa ora në web. */
export function useLiveHeartRate(plugin: WatchPlugin | null = watchPlugin()): number | null {
  const [bpm, setBpm] = useState<number | null>(null)
  useEffect(() => {
    if (!plugin) return
    let handle: { remove: () => Promise<void> } | undefined
    let removed = false
    let expire: ReturnType<typeof setTimeout> | undefined
    void plugin
      .addListener('heartRate', (sample) => {
        setBpm(heartRateLine(sample, Date.now()))
        // Kur mostrat ndalen (ora u shkëput), rreshti zhduket vetë.
        clearTimeout(expire)
        expire = setTimeout(() => setBpm(null), LIVE_FRESH_MS)
      })
      .then((created) => {
        if (removed) void created.remove()
        else handle = created
      })
      .catch(() => undefined)
    return () => {
      removed = true
      clearTimeout(expire)
      void handle?.remove()
    }
  }, [plugin])
  return bpm
}
