import type { ControlResult, MusicAction, NowPlaying, QueueEntry } from '@/lib/music'
import { type LocalMusicBridge, type LocalPlayerState, type LocalTrack, VRULL_APP_NAME, VRULL_PACKAGE } from './types'

// Luajtësi i Vrullit nga ana e JS-it (V137): gjendja e plugin-it `LocalMusic` e kthyer në `NowPlaying`, që ekrani i
// ritmit ta trajtojë si sesionin e çdo app-i tjetër. Radha e dërguar mbahet këtu (gjendja native jep vetëm indeksin).

export const VRULL_ACTIONS = ['play', 'pause', 'next', 'previous', 'seekTo', 'skipToQueueItem']

export interface PlayerSnapshot {
  state: LocalPlayerState | null
  session: NowPlaying | null
}

/** Gjendja e plugin-it si sesion; null kur nuk ka këngë (asgjë nuk luan, ose radha mbaroi). */
export function toNowPlaying(state: LocalPlayerState | null, queue: LocalTrack[]): NowPlaying | null {
  if (!state || state.status === 'none' || state.status === 'stopped' || !state.title) return null
  const upcoming: QueueEntry[] = queue.flatMap((track, id) => (id > state.index ? [{ id, title: track.title, artist: track.artist }] : []))
  return {
    packageName: VRULL_PACKAGE,
    appName: VRULL_APP_NAME,
    title: state.title,
    artist: state.artist,
    album: null,
    durationMs: state.durationMs !== null && state.durationMs > 0 ? state.durationMs : null,
    status: state.status,
    speed: 1,
    positionMs: Math.max(0, state.positionMs),
    positionAt: state.positionAt,
    actions: queue.length > 1 ? VRULL_ACTIONS : VRULL_ACTIONS.filter((action) => action !== 'next' && action !== 'previous' && action !== 'skipToQueueItem'),
    // Me përziej të ndezur radha nuk ndjek listën: "Pastaj" do të gënjente.
    queue: queue.length > 0 && !state.shuffle ? upcoming : null,
    canOpen: true,
  }
}

export function createLocalPlayer(bridge: LocalMusicBridge) {
  const listeners = new Set<(snapshot: PlayerSnapshot) => void>()
  const missingListeners = new Set<(uri: string) => void>()
  let state: LocalPlayerState | null = null
  let queue: LocalTrack[] = []
  let handle: Promise<{ remove: () => Promise<void> } | null> | null = null

  const snapshot = (): PlayerSnapshot => ({ state, session: toNowPlaying(state, queue) })
  const deliver = (next: LocalPlayerState) => {
    state = next
    if (next.status === 'none') queue = []
    if (next.missingUri) missingListeners.forEach((listener) => listener(next.missingUri!))
    const current = snapshot()
    listeners.forEach((listener) => listener(current))
  }

  async function start() {
    const listener = await bridge.addListener('state', deliver)
    // Shërbimi mund të luajë ende kur WebView-ja është rindezur: gjendja e tanishme vjen pa pritur ngjarjen.
    void bridge.getState().then((initial) => {
      if (state !== null) return
      if (queue.length === 0 && initial.queue) queue = initial.queue.map((item) => ({ uri: item.uri, title: item.title ?? '', artist: item.artist, durationMs: null }))
      deliver(initial)
    }, () => undefined)
    return listener
  }

  async function run(call: () => Promise<void>): Promise<ControlResult> {
    if (!bridge.available()) return 'unavailable'
    try {
      await call()
      return 'ok'
    } catch {
      return 'error'
    }
  }

  return {
    available: () => bridge.available(),
    snapshot,
    /** Dëgjon gjendjen; dëgjimi native nis me dëgjuesin e parë dhe ndalet me të fundit. */
    subscribe(listener: (snapshot: PlayerSnapshot) => void) {
      listeners.add(listener)
      if (bridge.available() && !handle) handle = start().catch(() => null)
      else if (state) listener(snapshot())
      return () => {
        listeners.delete(listener)
        if (listeners.size > 0 || !handle) return
        const pending = handle
        handle = null
        // Pa dëgjues gjendja nuk ndiqet më: një lexim i vjetër nuk duhet të shfaqet kur dikush dëgjon sërish.
        state = null
        void pending.then((item) => item?.remove())
      }
    },
    /** Skedari që nuk u hap: JS-i e shënon `missing` te lista. */
    onMissing(listener: (uri: string) => void) {
      missingListeners.add(listener)
      return () => void missingListeners.delete(listener)
    },
    /** Luan listën që nga `startUri` (ose e para); skedarët që mungojnë nuk hyjnë në radhë. */
    async playList(tracks: (LocalTrack & { missing?: boolean })[], options: { startUri?: string; shuffle?: boolean } = {}): Promise<ControlResult> {
      const playable = tracks.filter((track) => !track.missing).map(({ uri, title, artist, durationMs }) => ({ uri, title, artist, durationMs }))
      if (playable.length === 0) return 'no-session'
      const found = options.startUri ? playable.findIndex((track) => track.uri === options.startUri) : 0
      return run(async () => {
        queue = playable
        await bridge.setQueue({ tracks: playable, index: Math.max(0, found), positionMs: 0, play: true })
        if (options.shuffle !== undefined) await bridge.setShuffle({ on: options.shuffle })
      })
    },
    async control(action: MusicAction, options: { positionMs?: number; queueItemId?: number } = {}): Promise<ControlResult> {
      if (action === 'play') return run(() => bridge.play())
      if (action === 'pause') return run(() => bridge.pause())
      if (action === 'next') return run(() => bridge.next())
      if (action === 'previous') return run(() => bridge.previous())
      if (action === 'seekTo') return run(() => bridge.seekTo({ positionMs: options.positionMs ?? 0 }))
      if (options.queueItemId === undefined) return 'unsupported'
      return run(() => bridge.skipTo({ index: options.queueItemId! }))
    },
    setShuffle: (on: boolean) => run(() => bridge.setShuffle({ on })),
    /** Ndal dhe pastron radhën; njoftimi ikën. */
    stop: () =>
      run(async () => {
        queue = []
        await bridge.stop()
      }),
  }
}

export type LocalPlayer = ReturnType<typeof createLocalPlayer>
