import type { HealthConnectPlugin, HealthExercise, HealthPermissions, HealthStatus } from './plugin'

// Plugin-i i rremë i Health Connect për provat (V125): gjendja, lejet dhe të dhënat i vendos prova; shkrimet mblidhen.

export interface FakeHealth extends HealthConnectPlugin {
  state: {
    status: HealthStatus
    granted: HealthPermissions
    /** Çfarë jep dialogu i lejeve; null = përdoruesi e mbyll pa dhënë asgjë. */
    onRequest: HealthPermissions | null
    steps: { time: string; count: number }[]
    sleep: { start: string; end: string }[]
    restingHeartRate: { time: string; bpm: number }[]
    written: HealthExercise[]
    /** Çfarë ka fshirë `deleteExercise`, sipas radhës. */
    deleted: string[]
    /** Si i filtron Health Connect seancat e gjumit: 'overlap' = ato që mbivendosen me intervalin, 'start' = ato që fillojnë brenda tij. */
    sleepFilter: 'overlap' | 'start'
    openedSettings: number
    openedInstall: number
  }
  /** Imiton Health Connect që hap faqen e arsyes së lejeve (ngjarja 'rationale'). */
  showRationale(): void
}

const none: HealthPermissions = { steps: false, sleep: false, restingHeartRate: false, writeExercise: false }
const all: HealthPermissions = { steps: true, sleep: true, restingHeartRate: true, writeExercise: true }
const within = (time: string, start: string, end: string) => time >= start && time < end

export function createFakeHealth(initial: Partial<FakeHealth['state']> = {}): FakeHealth {
  const state: FakeHealth['state'] = { status: 'available', granted: { ...none }, onRequest: { ...all }, steps: [], sleep: [], restingHeartRate: [], written: [], deleted: [], sleepFilter: 'overlap', openedSettings: 0, openedInstall: 0, ...initial }
  const rationale = new Set<() => void>()
  const need = (permission: keyof HealthPermissions) => {
    if (state.status !== 'available') throw new Error(state.status)
    if (!state.granted[permission]) throw new Error('permission')
  }
  return {
    state,
    async status() {
      return { status: state.status }
    },
    async permissions() {
      return { ...state.granted }
    },
    async requestPermissions() {
      if (state.onRequest) state.granted = { ...state.onRequest }
      return { ...state.granted }
    },
    async openSettings() {
      state.openedSettings += 1
    },
    async openInstall() {
      state.openedInstall += 1
    },
    async readSteps({ start, end }) {
      need('steps')
      return { steps: state.steps.filter((entry) => within(entry.time, start, end)).reduce((total, entry) => total + entry.count, 0) }
    },
    async readSleep({ start, end }) {
      need('sleep')
      const matches = (session: { start: string; end: string }) => (state.sleepFilter === 'overlap' ? session.end > start && session.start < end : within(session.start, start, end))
      return { sessions: state.sleep.filter(matches) }
    },
    async readRestingHeartRate({ start, end }) {
      need('restingHeartRate')
      return { samples: state.restingHeartRate.filter((sample) => within(sample.time, start, end)) }
    },
    async writeExercise(exercise) {
      need('writeExercise')
      state.written = [...state.written.filter((entry) => entry.id !== exercise.id), exercise]
    },
    async deleteExercise({ id }) {
      need('writeExercise')
      state.written = state.written.filter((entry) => entry.id !== id)
      state.deleted = [...state.deleted, id]
    },
    async addListener(_event, listener) {
      rationale.add(listener)
      return { remove: async () => void rationale.delete(listener) }
    },
    showRationale() {
      for (const listener of rationale) listener()
    },
  }
}
