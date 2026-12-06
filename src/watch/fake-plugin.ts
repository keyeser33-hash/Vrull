import type { WatchPlugin, WatchStatus } from './plugin'
import type { HeartSample } from './summary'

// Plugin-i i rremë i orës për provat (V129): gjendjen, versionin dhe mostrat i vendos prova; thirrjet mblidhen.

export interface FakeWatch extends WatchPlugin {
  state: WatchStatus & {
    pings: number
    /** Mostrat sipas seancës, siç i mban plugin-i native. */
    samples: Record<string, HeartSample[]>
    cleared: string[]
    /** Sa herë u thirr `clearAll`. */
    clearedAll: number
    /** Çdo thirrje refuzohet (plugin-i i prishur, ora e pa arritshme). */
    failing: boolean
  }
  /** Imiton një ritëm të ri nga ora (ngjarja `heartRate`). */
  emitHeartRate(sample: { bpm: number; at: number }): void
}

export function createFakeWatch(initial: Partial<FakeWatch['state']> = {}): FakeWatch {
  const state: FakeWatch['state'] = { state: 'connected', watchVersion: '0.45.0', pings: 0, samples: {}, cleared: [], clearedAll: 0, failing: false, ...initial }
  const listeners = new Set<(sample: { bpm: number; at: number }) => void>()
  const guard = () => {
    if (state.failing) throw new Error('watch')
  }
  return {
    state,
    async status() {
      guard()
      return { state: state.state, watchVersion: state.watchVersion }
    },
    async ping() {
      guard()
      if (state.state !== 'connected') throw new Error(state.state)
      state.pings += 1
    },
    async heartRate({ sessionId }) {
      guard()
      return { samples: [...(state.samples[sessionId] ?? [])] }
    },
    async clearHeartRate({ sessionId }) {
      guard()
      delete state.samples[sessionId]
      state.cleared = [...state.cleared, sessionId]
    },
    async clearAll() {
      guard()
      state.samples = {}
      state.watchVersion = null
      state.clearedAll += 1
    },
    async addListener(_event, listener) {
      listeners.add(listener)
      return { remove: async () => void listeners.delete(listener) }
    },
    emitHeartRate(sample) {
      for (const listener of listeners) listener(sample)
    },
  }
}
