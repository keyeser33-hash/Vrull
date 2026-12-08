import type { NowPlaying } from '@/lib/music'
import { chooseSource } from './source'

const session = (packageName: string, status: NowPlaying['status']): NowPlaying => ({
  packageName,
  appName: null,
  title: 'T',
  artist: null,
  album: null,
  durationMs: null,
  status,
  speed: 1,
  positionMs: 0,
  positionAt: 0,
  actions: [],
  queue: null,
  canOpen: false,
})

const vrull = (status: NowPlaying['status']) => session('al.traininghub.app', status)
const other = (status: NowPlaying['status']) => session('com.spotify.music', status)

describe('burimi i muzikës', () => {
  it('Vrulli luan: është burimi, edhe kur një app tjetër luan', () => {
    expect(chooseSource(vrull('playing'), null)?.source).toBe('vrull')
    expect(chooseSource(vrull('playing'), other('playing'))?.source).toBe('vrull')
    expect(chooseSource(vrull('buffering'), other('paused'))?.source).toBe('vrull')
  })

  it('Vrulli në pauzë: burim kur asnjë app tjetër nuk luan', () => {
    expect(chooseSource(vrull('paused'), null)?.source).toBe('vrull')
    expect(chooseSource(vrull('paused'), other('paused'))?.source).toBe('vrull')
  })

  it('një app tjetër luan dhe Vrulli jo: mbetet ai', () => {
    expect(chooseSource(vrull('paused'), other('playing'))?.source).toBe('other')
    expect(chooseSource(null, other('playing'))?.source).toBe('other')
    expect(chooseSource(null, other('paused'))?.source).toBe('other')
  })

  it('asnjë këngë: asnjë burim', () => {
    expect(chooseSource(null, null)).toBeNull()
  })
})
