import { createDatabase } from './db'
import { createLocalStore } from './store'
import { SKIPPED_SEGMENTS_KEY, skippedSegments, skipSegment } from './session-skips'

const store = createLocalStore(createDatabase(`session-skips-${crypto.randomUUID()}`), { userId: () => 'user-1' })

describe('segmentet e kapërcyera (V217)', () => {
  it('ruhen për seancën; seanca tjetër nuk i merr', async () => {
    expect(await skippedSegments(store, 's1')).toEqual([])
    await skipSegment(store, 's1', 'a')
    await skipSegment(store, 's1', 'b')
    await skipSegment(store, 's1', 'a')
    expect(await skippedSegments(store, 's1')).toEqual(['b', 'a'])
    expect(await skippedSegments(store, 's2')).toEqual([])
    await skipSegment(store, 's2', 'c')
    expect(await skippedSegments(store, 's1')).toEqual([])
  })

  it('një vlerë e prishur lexohet si bosh', async () => {
    await store.writeDevice(SKIPPED_SEGMENTS_KEY, { sessionId: 's1', setIds: 'x' })
    expect(await skippedSegments(store, 's1')).toEqual([])
  })
})
