import { act, render } from '@testing-library/react'
import { DECIDE_MS, GIVE_UP_MS, INTRO_KEY, LogoIntro } from './logo-intro'

// Logoja në hapje (V141, P5 dhe P7): vizatohet e plotë (0,6 s) vetëm në hapjen e parë të ditës; hapjet e tjera
// dhe hapja me një stërvitje të nisur (njoftimi i seancës) hyjnë direkt. Me lëvizje të reduktuar nuk luan.
// Web Animations imitohen, sepse jsdom nuk i ka.

type Call = { target: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; animation: { onfinish: (() => void) | null } }
let calls: Call[] = []

beforeEach(() => {
  calls = []
  localStorage.clear()
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const animation = { onfinish: null }
      calls.push({ target: this, keyframes, options, animation })
      return animation
    },
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete (Element.prototype as { animate?: unknown }).animate
})

const morning = () => new Date(2026, 11, 10, 7, 30)
const nextDay = () => new Date(2026, 11, 11, 7, 30)
const overlay = (container: HTMLElement) => container.querySelector('[data-logo-intro]')
const settle = () => act(async () => await Promise.resolve())

describe('logoja në hapje', () => {
  it('hapja e parë e ditës: katrori, V-ja dhe dy vijat vizatohen deri në 0,6 s, pastaj zbehet dhe ikën', async () => {
    const { container } = render(<LogoIntro now={morning} sessionOpen={async () => false} />)
    expect(overlay(container)).toHaveAttribute('aria-hidden', 'true')
    await settle()
    const strokes = calls.filter((call) => call.target.tagName.toLowerCase() === 'path')
    expect(strokes.map((call) => [call.options.delay, call.options.duration])).toEqual([
      [60, 360],
      [340, 200],
      [400, 200],
    ])
    expect(strokes[0].keyframes).toEqual([{ strokeDashoffset: 1.05 }, { strokeDashoffset: 0 }])
    const fade = calls.find((call) => call.target === overlay(container))!
    expect(fade.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }])
    expect(fade.options).toMatchObject({ delay: 600, duration: 150 })
    expect(localStorage.getItem(INTRO_KEY)).toBe('2026-12-10')
    act(() => fade.animation.onfinish?.())
    expect(overlay(container)).toBeNull()
  })

  it('hapja tjetër e së njëjtës ditë hyn direkt', () => {
    localStorage.setItem(INTRO_KEY, '2026-12-10')
    const { container } = render(<LogoIntro now={morning} sessionOpen={async () => false} />)
    expect(overlay(container)).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('me një stërvitje të nisur (hapja nga njoftimi i seancës) hyn direkt, dhe dita llogaritet', async () => {
    const { container } = render(<LogoIntro now={morning} sessionOpen={async () => true} />)
    await settle()
    expect(overlay(container)).toBeNull()
    expect(calls).toHaveLength(0)
    expect(localStorage.getItem(INTRO_KEY)).toBe('2026-12-10')
  })

  it('leximi i stërvitjes që vonon mbi 250 ms ose dështon: hyn direkt, pa logo', async () => {
    vi.useFakeTimers()
    const slow = render(<LogoIntro now={morning} sessionOpen={() => new Promise(() => {})} />)
    expect(overlay(slow.container)).not.toBeNull()
    await act(async () => void (await vi.advanceTimersByTimeAsync(DECIDE_MS)))
    expect(overlay(slow.container)).toBeNull()
    expect(calls).toHaveLength(0)
    slow.unmount()

    localStorage.clear()
    const failed = render(<LogoIntro now={morning} sessionOpen={() => Promise.reject(new Error('baza'))} />)
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
    expect(overlay(failed.container)).toBeNull()
  })

  it('shtresa ikën patjetër pas 1,2 s, edhe kur animacioni nuk mbaron kurrë', async () => {
    vi.useFakeTimers()
    const { container } = render(<LogoIntro now={morning} sessionOpen={async () => false} />)
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
    expect(calls.length).toBeGreaterThan(0)
    expect(overlay(container)).not.toBeNull()
    await act(async () => void (await vi.advanceTimersByTimeAsync(GIVE_UP_MS)))
    expect(overlay(container)).toBeNull()
  })

  it('me lëvizje të reduktuar nuk luan', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { container } = render(<LogoIntro now={morning} sessionOpen={async () => false} />)
    expect(overlay(container)).toBeNull()
  })

  it('kthimi në app në një ditë të re e luan përsëri; në të njëjtën ditë jo', async () => {
    localStorage.setItem(INTRO_KEY, '2026-12-10')
    let now = morning
    const { container } = render(<LogoIntro now={() => now()} sessionOpen={async () => false} />)
    const resume = async () => {
      act(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
        document.dispatchEvent(new Event('visibilitychange'))
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await settle()
    }
    await resume()
    expect(overlay(container)).toBeNull()
    now = nextDay
    await resume()
    expect(overlay(container)).not.toBeNull()
    expect(localStorage.getItem(INTRO_KEY)).toBe('2026-12-11')
    delete (document as { visibilityState?: unknown }).visibilityState
  })
})
