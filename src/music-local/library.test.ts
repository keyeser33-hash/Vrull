import { createDatabase } from '@/data/db'
import { createMusicLibrary } from './library'
import { createFakeLocalMusic } from './fake'
import type { LocalTrack } from './types'

const track = (n: number): LocalTrack => ({ uri: `content://m/${n}`, title: `Kënga ${n}`, artist: n % 2 ? 'Artisti' : null, durationMs: 1000 * n })

function setup() {
  const db = createDatabase(`music-lib-${crypto.randomUUID()}`)
  const bridge = createFakeLocalMusic()
  const library = createMusicLibrary(async () => db, bridge, () => new Date('2026-12-06T10:00:00Z'))
  return { db, bridge, library }
}

describe('lista e muzikës', () => {
  it('shton në fund pa dyfishim sipas lidhjes', async () => {
    const { library } = setup()
    expect(await library.add([track(1), track(2)])).toHaveLength(2)
    const added = await library.add([track(2), track(3)])
    expect(added.map((row) => row.uri)).toEqual(['content://m/3'])
    const rows = await library.list()
    expect(rows.map((row) => [row.uri, row.order])).toEqual([
      ['content://m/1', 0],
      ['content://m/2', 1],
      ['content://m/3', 2],
    ])
    expect(rows[0]).toMatchObject({ title: 'Kënga 1', artist: 'Artisti', durationMs: 1000, missing: false, addedAt: '2026-12-06T10:00:00.000Z' })
  })

  it('heq këngët, i lë lejet (për Zhbëj) dhe e mban radhën të vazhdueshme', async () => {
    const { library, bridge } = setup()
    await library.add([track(1), track(2), track(3)])
    const removed = await library.remove(['content://m/2'])
    expect(removed.map((row) => row.uri)).toEqual(['content://m/2'])
    expect(bridge.released).toEqual([])
    expect((await library.list()).map((row) => [row.uri, row.order])).toEqual([
      ['content://m/1', 0],
      ['content://m/3', 1],
    ])
    expect(await library.remove(['content://m/9'])).toEqual([])
  })

  it('liron lejet vetëm kur kërkohet, dhe jo për këngën që u kthye me Zhbëj', async () => {
    const { library, bridge } = setup()
    await library.add([track(1), track(2), track(3)])
    const removed = await library.remove(['content://m/1', 'content://m/2'])
    await library.restore([removed[0]!])
    await library.release(removed.map((row) => row.uri))
    expect(bridge.released).toEqual(['content://m/2'])
  })

  it('këngët pa leje hyjnë si "Nuk gjendet"', async () => {
    const { library } = setup()
    await library.add([{ ...track(1), missing: true }, track(2)])
    expect((await library.list()).map((row) => row.missing)).toEqual([true, false])
  })

  it('zhbën heqjen në vendin e vjetër', async () => {
    const { library } = setup()
    await library.add([track(1), track(2), track(3)])
    const removed = await library.remove(['content://m/2'])
    await library.restore(removed)
    expect((await library.list()).map((row) => row.uri)).toEqual(['content://m/1', 'content://m/2', 'content://m/3'])
  })

  it('shënon skedarët që mungojnë dhe i kthen kur ata kthehen', async () => {
    const { library, bridge } = setup()
    await library.add([track(1), track(2)])
    bridge.gone.add('content://m/2')
    await library.checkFiles()
    expect((await library.list()).map((row) => row.missing)).toEqual([false, true])
    bridge.gone.clear()
    await library.checkFiles()
    expect((await library.list()).map((row) => row.missing)).toEqual([false, false])
    await library.setMissing('content://m/1', true)
    expect((await library.list())[0].missing).toBe(true)
  })

  it('njofton ndryshimet dhe numëron', async () => {
    const { library } = setup()
    const seen = vi.fn()
    const stop = library.subscribe(seen)
    await library.add([track(1)])
    expect(seen).toHaveBeenCalledTimes(1)
    expect(await library.count()).toBe(1)
    await library.clear()
    expect(await library.count()).toBe(0)
    stop()
    await library.add([track(2)])
    expect(seen).toHaveBeenCalledTimes(2)
  })
})
