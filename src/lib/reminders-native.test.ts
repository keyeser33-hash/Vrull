import { allowReminders } from './reminders-native'

// V225j (f7): "Lejo njoftimet" kur Android nuk pyet më.
const native = vi.hoisted(() => ({ display: 'denied', after: 'denied', request: vi.fn(), openAppInfo: vi.fn(async () => {}) }))
vi.mock('@capacitor/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/core')>()),
  Capacitor: { isNativePlatform: () => true },
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: native.display }),
    requestPermissions: async () => {
      native.request()
      native.display = native.after
      return { display: native.after }
    },
  },
}))
vi.mock('./app-info-native', () => ({ openAppInfo: native.openAppInfo }))

describe('leja e njoftimeve', () => {
  beforeEach(() => {
    native.request.mockClear()
    native.openAppInfo.mockClear()
  })

  it.each([
    // [para prekjes, pas pyetjes, a hapen cilësimet]
    ['denied', 'denied', 1],
    ['denied', 'granted', 0],
    ['prompt', 'denied', 0],
    ['prompt', 'granted', 0],
  ] as const)('nga "%s" te "%s": pyet një herë, hap cilësimet %i herë', async (before, after, opened) => {
    native.display = before
    native.after = after
    expect(await allowReminders(before)).toBe(after)
    expect(native.request).toHaveBeenCalledOnce()
    expect(native.openAppInfo).toHaveBeenCalledTimes(opened)
  })
})
