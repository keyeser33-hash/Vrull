import { nativeRestAlarm } from './rest-alarm'
import { nativeRest } from './session-notification-native'
import { restControl, restTimer, setRestAlarm } from './use-rest-timer'

vi.mock('./session-notification-native', () => ({ nativeRest: { schedule: vi.fn(async () => {}), cancel: vi.fn(async () => {}) } }))

const NOW = new Date(2026, 11, 27, 18).getTime()

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }))
afterEach(() => {
  vi.useRealTimers()
  setRestAlarm(undefined)
  vi.clearAllMocks()
  localStorage.clear()
})

describe('pushimi drejt telefonit', () => {
  it('një pushim i ri është i ri; ai i marrë nga njoftimi dhe +15 s janë i njëjti (V256)', () => {
    setRestAlarm(nativeRestAlarm)
    const schedule = vi.mocked(nativeRest.schedule)
    const endsAt = NOW + 60_000
    restControl('s1').adopt(endsAt, 90)
    expect(schedule).toHaveBeenLastCalledWith(expect.objectContaining({ at: endsAt, continued: true }))
    restTimer('s1').add(15)
    expect(schedule).toHaveBeenLastCalledWith(expect.objectContaining({ at: endsAt + 15_000, continued: true }))
    restTimer('s1').start(90, 'Seti tjetër')
    expect(schedule).toHaveBeenLastCalledWith(expect.objectContaining({ at: NOW + 90_000, continued: false, body: 'Seti tjetër' }))
  })
})
