import { renderHook } from '@testing-library/react'
import { setDayAttribute } from '@/lib/day-mode'
import { countdownBeat, recordPulse, savePulse, useRestCountdown } from './session-motion'

// Dridhjet e seancës (SPEC §0.3c, DESIGN.md › Lëvizja): e lehtë te çdo "Ruaj setin", e rëndë te rekordi.
// Plugin-i i Capacitor-it imitohet; në shfletues asnjë dridhje.

const native = vi.hoisted(() => ({ isNative: true, impact: vi.fn<(options: { style: string }) => Promise<void>>(() => Promise.resolve()) }))

vi.mock('@capacitor/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/core')>()),
  Capacitor: { isNativePlatform: () => native.isNative },
}))

vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: native.impact },
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM', Heavy: 'HEAVY' },
}))

describe('dridhjet e seancës', () => {
  beforeEach(() => {
    native.isNative = true
    native.impact.mockClear()
  })
  afterEach(() => setDayAttribute('normal'))

  it('ditë e lodhur: seti me rekord jep dridhjen e lehtë, jo të rëndën dhe jo asnjë', async () => {
    setDayAttribute('tired')
    await recordPulse()
    expect(native.impact.mock.calls).toEqual([[{ style: 'LIGHT' }]])
  })

  it('"Ruaj setin": e lehtë; rekordi: e rëndë', async () => {
    await savePulse()
    expect(native.impact.mock.calls).toEqual([[{ style: 'LIGHT' }]])
    await recordPulse()
    expect(native.impact.mock.calls.at(-1)).toEqual([{ style: 'HEAVY' }])
  })

  it('në shfletues asnjë dridhje; një dështim i plugin-it nuk e ndal ruajtjen', async () => {
    native.isNative = false
    await savePulse()
    expect(native.impact).not.toHaveBeenCalled()
    native.isNative = true
    native.impact.mockRejectedValueOnce(new Error('pa motor'))
    await expect(savePulse()).resolves.toBeUndefined()
  })
})

describe('3 sekondat e fundit të pushimit (V141)', () => {
  beforeEach(() => {
    native.isNative = true
    native.impact.mockClear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    setDayAttribute('normal')
  })

  const clock = () => {
    const element = document.createElement('span')
    const animate = vi.fn()
    element.animate = animate as unknown as typeof element.animate
    return { element, animate }
  }

  it('rrahja vetëm te 3, 2 dhe 1, kur pushimi numëron', () => {
    expect([10, 4, 3, 2, 1, 0].map((seconds) => countdownBeat(seconds, true))).toEqual([null, null, 3, 2, 1, null])
    expect(countdownBeat(2, false)).toBeNull()
  })

  it('çdo sekondë numri pulson dhe telefoni dridhet lehtë, një herë për sekondë', () => {
    const { element, animate } = clock()
    const { result, rerender } = renderHook(({ beat }) => useRestCountdown<HTMLSpanElement>(beat), { initialProps: { beat: null as number | null } })
    result.current.current = element
    expect(animate).not.toHaveBeenCalled()
    rerender({ beat: 3 })
    expect(animate).toHaveBeenCalledTimes(1)
    const [frames, timing] = animate.mock.calls[0]
    expect(frames).toEqual([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: 0.3 }, { transform: 'scale(1)' }])
    expect(timing).toMatchObject({ duration: 300, easing: 'ease-out' })
    expect(native.impact.mock.calls).toEqual([[{ style: 'LIGHT' }]])
    // E njëjta sekondë (rifreskimi 250 ms) nuk pulson përsëri.
    rerender({ beat: 3 })
    expect(animate).toHaveBeenCalledTimes(1)
    rerender({ beat: 2 })
    rerender({ beat: 1 })
    expect(animate).toHaveBeenCalledTimes(3)
    expect(native.impact).toHaveBeenCalledTimes(3)
  })

  it('lëvizje e reduktuar: vetëm zbehje 120 ms, dridhja mbetet', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { element, animate } = clock()
    const { result, rerender } = renderHook(({ beat }) => useRestCountdown<HTMLSpanElement>(beat), { initialProps: { beat: null as number | null } })
    result.current.current = element
    rerender({ beat: 3 })
    expect(animate.mock.calls[0]).toEqual([[{ opacity: 0.4 }, { opacity: 1 }], { duration: 120, easing: 'linear' }])
    expect(native.impact).toHaveBeenCalledTimes(1)
  })
})
