import { controlsOf } from '@/lib/music'
import { createFakeLocalMusic } from './fake'
import { createLocalPlayer, toNowPlaying } from './player'
import type { LocalPlayerState, LocalTrack } from './types'

const tracks: LocalTrack[] = [1, 2, 3].map((n) => ({ uri: `content://m/${n}`, title: `Kënga ${n}`, artist: n === 2 ? 'Artisti' : null, durationMs: 60_000 * n }))

const state = (patch: Partial<LocalPlayerState> = {}): LocalPlayerState => ({
  status: 'playing',
  index: 0,
  uri: tracks[0].uri,
  title: 'Kënga 1',
  artist: null,
  durationMs: 60_000,
  positionMs: 5000,
  positionAt: 1000,
  shuffle: false,
  ...patch,
})

describe('gjendja e luajtësit si NowPlaying', () => {
  it('jep paketën dhe emrin e Vrullit, radhën pas së tanishmes dhe veprimet', () => {
    const session = toNowPlaying(state({ index: 0 }), tracks)!
    expect(session).toMatchObject({ packageName: 'al.traininghub.app', appName: 'Vrull', title: 'Kënga 1', status: 'playing', positionMs: 5000, canOpen: true })
    expect(session.queue).toEqual([
      { id: 1, title: 'Kënga 2', artist: 'Artisti' },
      { id: 2, title: 'Kënga 3', artist: null },
    ])
    expect(controlsOf(session)).toEqual({ playPause: true, previous: true, next: true, seek: true, queue: true })
    expect(toNowPlaying(state({ index: 2, title: 'Kënga 3' }), tracks)!.queue).toEqual([])
  })

  it('me përziej të ndezur "Pastaj" nuk del (radha nuk ndjek listën)', () => {
    expect(toNowPlaying(state({ shuffle: true }), tracks)!.queue).toBeNull()
    expect(toNowPlaying(state({ shuffle: false }), tracks)!.queue).toHaveLength(2)
  })

  it('një këngë e vetme: pa para/mbrapa dhe pa radhë', () => {
    const controls = controlsOf(toNowPlaying(state(), [tracks[0]])!)
    expect(controls).toEqual({ playPause: true, previous: false, next: false, seek: true, queue: false })
  })

  it('pa këngë ose e ndalur: null', () => {
    expect(toNowPlaying(null, tracks)).toBeNull()
    expect(toNowPlaying(state({ status: 'none', title: null }), [])).toBeNull()
    expect(toNowPlaying(state({ status: 'stopped' }), tracks)).toBeNull()
    expect(toNowPlaying(state({ status: 'paused' }), tracks)?.status).toBe('paused')
  })
})

describe('luajtësi', () => {
  it('luan listën nga kënga e zgjedhur dhe kapërcen skedarët që mungojnë', async () => {
    const bridge = createFakeLocalMusic()
    const player = createLocalPlayer(bridge)
    const seen = vi.fn()
    const stop = player.subscribe(seen)
    await Promise.resolve()
    const list = [{ ...tracks[0], missing: true }, tracks[1], tracks[2]]
    expect(await player.playList(list, { startUri: tracks[2].uri })).toBe('ok')
    expect(bridge.queue.map((track) => track.uri)).toEqual([tracks[1].uri, tracks[2].uri])
    expect(bridge.state).toMatchObject({ index: 1, status: 'playing' })
    expect(player.snapshot().session?.title).toBe('Kënga 3')
    expect(seen).toHaveBeenCalled()
    stop()
  })

  it('pa këngë që luhen: no-session; pa plugin: unavailable', async () => {
    expect(await createLocalPlayer(createFakeLocalMusic()).playList([{ ...tracks[0], missing: true }])).toBe('no-session')
    expect(await createLocalPlayer(createFakeLocalMusic({ available: false })).playList(tracks)).toBe('unavailable')
  })

  it('kontrollet shkojnë te plugin-i sipas veprimit', async () => {
    const bridge = createFakeLocalMusic()
    const player = createLocalPlayer(bridge)
    await player.playList(tracks)
    await player.control('pause')
    await player.control('play')
    await player.control('seekTo', { positionMs: 12_000 })
    await player.control('skipToQueueItem', { queueItemId: 2 })
    await player.control('previous')
    await player.control('next')
    expect(await player.control('skipToQueueItem')).toBe('unsupported')
    expect(bridge.calls).toEqual(['setQueue', 'pause', 'play', 'seekTo', 'skipTo', 'previous', 'skipTo', 'next', 'skipTo'])
    expect(bridge.state.positionMs).toBe(0)
  })

  it('një gabim i plugin-it kthehet si vlerë', async () => {
    const bridge = createFakeLocalMusic()
    bridge.pause = async () => {
      throw new Error('x')
    }
    expect(await createLocalPlayer(bridge).control('pause')).toBe('error')
  })

  it('stop pastron radhën; ngjarja me skedar që mungon njofton', async () => {
    const bridge = createFakeLocalMusic()
    const player = createLocalPlayer(bridge)
    const stopListening = player.subscribe(() => undefined)
    await Promise.resolve()
    const missing = vi.fn()
    player.onMissing(missing)
    await player.playList(tracks)
    bridge.emit({ missingUri: tracks[1].uri })
    expect(missing).toHaveBeenCalledWith(tracks[1].uri)
    await player.stop()
    expect(player.snapshot().session).toBeNull()
    expect(bridge.queue).toEqual([])
    stopListening()
  })

  it('merr gjendjen e shërbimit që po luan kur WebView-ja rindizet', async () => {
    const bridge = createFakeLocalMusic()
    bridge.state = state()
    const player = createLocalPlayer(bridge)
    const seen = vi.fn()
    player.subscribe(seen)
    await vi.waitFor(() => expect(seen).toHaveBeenCalled())
    expect(player.snapshot().session?.title).toBe('Kënga 1')
    expect(player.snapshot().session?.queue).toBeNull()
  })
})

describe('rinisja e WebView-së', () => {
  it('radha rindërtohet nga getState e plugin-it', async () => {
    const bridge = createFakeLocalMusic()
    bridge.state = state({ index: 0, queue: tracks.map(({ uri, title, artist }) => ({ uri, title, artist })) })
    const player = createLocalPlayer(bridge)
    const seen = vi.fn()
    const stop = player.subscribe(seen)
    await vi.waitFor(() => expect(player.snapshot().session?.queue).toEqual([
      { id: 1, title: 'Kënga 2', artist: 'Artisti' },
      { id: 2, title: 'Kënga 3', artist: null },
    ]))
    stop()
  })
})
