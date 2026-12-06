import type { LocalMusicBridge, LocalPlayerState, LocalTrack, QueueRequest } from './types'

// Plugin-i i rremë i provave: një radhë në memorie, gjendja që dërgon ngjarjen `state` si ai native.

export interface FakeLocalMusic extends LocalMusicBridge {
  /** Çfarë ka thirrur JS-i, me radhë: `['setQueue', 'play', …]`. */
  calls: string[]
  queue: LocalTrack[]
  state: LocalPlayerState
  /** Lidhjet që zgjedhja do të kthejë. */
  picked: LocalTrack[]
  /** Lidhjet që `checkFiles` i raporton si që mungojnë. */
  gone: Set<string>
  released: string[]
  releasedAll: boolean
  /** Dërgon një gjendje si ngjarje (p.sh. skedari që nuk hapet). */
  emit(patch?: Partial<LocalPlayerState>): void
}

const NONE: LocalPlayerState = { status: 'none', index: 0, uri: null, title: null, artist: null, durationMs: null, positionMs: 0, positionAt: 0, shuffle: false }

export function createFakeLocalMusic(options: { available?: boolean } = {}): FakeLocalMusic {
  const listeners = new Set<(state: LocalPlayerState) => void>()
  const fake: FakeLocalMusic = {
    calls: [],
    queue: [],
    state: { ...NONE },
    picked: [],
    gone: new Set(),
    released: [],
    releasedAll: false,
    emit(patch = {}) {
      fake.state = { ...fake.state, ...patch }
      listeners.forEach((listener) => listener(fake.state))
    },
    available: () => options.available ?? true,
    async pickFiles() {
      fake.calls.push('pickFiles')
      return { tracks: fake.picked }
    },
    async pickFolder() {
      fake.calls.push('pickFolder')
      return { tracks: fake.picked }
    },
    async setQueue(request: QueueRequest) {
      fake.calls.push('setQueue')
      fake.queue = request.tracks
      const track = request.tracks[request.index]
      fake.emit({
        status: track ? (request.play ? 'playing' : 'paused') : 'none',
        index: request.index,
        uri: track?.uri ?? null,
        title: track?.title ?? null,
        artist: track?.artist ?? null,
        durationMs: track?.durationMs ?? null,
        positionMs: request.positionMs,
        positionAt: Date.now(),
      })
    },
    async play() {
      fake.calls.push('play')
      fake.emit({ status: 'playing' })
    },
    async pause() {
      fake.calls.push('pause')
      fake.emit({ status: 'paused' })
    },
    async next() {
      fake.calls.push('next')
      await fake.skipTo({ index: Math.min(fake.queue.length - 1, fake.state.index + 1) })
    },
    async previous() {
      fake.calls.push('previous')
      await fake.skipTo({ index: Math.max(0, fake.state.index - 1) })
    },
    async seekTo({ positionMs }) {
      fake.calls.push('seekTo')
      fake.emit({ positionMs, positionAt: Date.now() })
    },
    async skipTo({ index }) {
      fake.calls.push('skipTo')
      const track = fake.queue[index]
      fake.emit({ index, uri: track?.uri ?? null, title: track?.title ?? null, artist: track?.artist ?? null, durationMs: track?.durationMs ?? null, positionMs: 0, positionAt: Date.now(), status: 'playing' })
    },
    async setShuffle({ on }) {
      fake.calls.push('setShuffle')
      fake.emit({ shuffle: on })
    },
    async stop() {
      fake.calls.push('stop')
      fake.queue = []
      fake.emit({ ...NONE })
    },
    getState: async () => fake.state,
    async checkFiles({ uris }) {
      fake.calls.push('checkFiles')
      return { missing: uris.filter((uri) => fake.gone.has(uri)) }
    },
    async releaseFiles({ uris }) {
      fake.calls.push('releaseFiles')
      fake.released.push(...uris)
    },
    async releaseAll() {
      fake.calls.push('releaseAll')
      fake.releasedAll = true
    },
    async addListener(_event, listener) {
      listeners.add(listener)
      return { remove: async () => void listeners.delete(listener) }
    },
  }
  return fake
}
