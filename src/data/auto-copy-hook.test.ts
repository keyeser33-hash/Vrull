import { act, renderHook } from '@testing-library/react'
import { COPY_DELAY_MS, copyNow, useAutoCopy } from './auto-copy-hook'
import { AUTO_COPY_KEY } from './auto-copy'
import { dayClosed } from './day-closed'
import { trainingSaved } from './training-saved'

// Kur shkruhet kopja (V165): hapja e parë e ditës, pas seancës dhe kardios, pas "U krye", me vonesë 5 s.
const USER = '11111111-1111-4111-8111-111111111111'
const data = vi.hoisted(() => ({
  device: new Map<string, unknown>(),
  resume: null as null | (() => void),
  write: vi.fn(async () => {}),
}))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_event: string, listener: () => void) => {
      data.resume = listener
      return { remove: async () => {} }
    },
  },
}))
vi.mock('./app-data', () => ({
  db: {},
  currentUserId: () => USER,
  store: {
    now: () => vi.getMockedSystemTime()!,
    readDevice: async (key: string) => data.device.get(key),
    writeDevice: async (key: string, value: unknown) => void data.device.set(key, value),
  },
}))
vi.mock('./export', () => ({
  buildExport: async () => ({ app: 'Vrull', version: '0.1.0', exported_at: '', user_id: USER, tables: { user_settings: [{ onboarded_at: 'x' }] } }),
}))
vi.mock('@/lib/copy-files', () => ({ copyFiles: { supported: async () => true, list: async () => [], write: data.write, remove: async () => {} } }))

const wait = (ms = COPY_DELAY_MS) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('useAutoCopy', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date(2026, 11, 22, 8, 0) })
    data.device.clear()
    data.write.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('pa fazën "ready" nuk bëhet asgjë', async () => {
    renderHook(() => useAutoCopy(false))
    dayClosed()
    await wait()
    expect(data.write).not.toHaveBeenCalled()
  })

  it('hapja e parë e ditës, pas 5 s; kthimi të njëjtën ditë nuk shkruan, ditën tjetër po', async () => {
    renderHook(() => useAutoCopy(true))
    await wait(COPY_DELAY_MS - 1)
    expect(data.write).not.toHaveBeenCalled()
    await wait(1)
    expect(data.write).toHaveBeenCalledOnce()
    expect(data.device.get(AUTO_COPY_KEY)).toMatchObject({ userId: USER })
    data.resume!()
    await wait()
    expect(data.write).toHaveBeenCalledOnce()
    vi.setSystemTime(new Date(2026, 11, 23, 7, 0))
    data.resume!()
    await wait()
    expect(data.write).toHaveBeenCalledTimes(2)
  })

  it('pas seancës, kardios dhe "U krye" shkruhet; fshirja e kardios jo; pas daljes jo', async () => {
    const { unmount } = renderHook(() => useAutoCopy(true))
    await wait()
    data.write.mockClear()
    trainingSaved({ kind: 'session', sessionId: 's', dayId: null, startedAt: null, endedAt: '' })
    await wait()
    trainingSaved({ kind: 'cardio', entry: {} as never })
    await wait()
    dayClosed()
    await wait()
    expect(data.write).toHaveBeenCalledTimes(3)
    trainingSaved({ kind: 'removed', id: 'x' })
    await wait()
    unmount()
    dayClosed()
    await wait()
    expect(data.write).toHaveBeenCalledTimes(3)
  })

  it('"Ruaj një kopje tani" shkruan menjëherë', async () => {
    await expect(copyNow()).resolves.toBe('saved')
    expect(data.write).toHaveBeenCalledOnce()
  })
})
