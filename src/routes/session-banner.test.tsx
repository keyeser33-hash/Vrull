import { act, fireEvent, render, screen } from '@testing-library/react'
import { language } from '@/i18n'
import { setDayAttribute } from '@/lib/day-mode'
import { type BannerRecord, RecordBanner } from './session-banner'

// Banderola e rekordit (SPEC §0.3c, V2-E2-21, E2-23): teksti në të dyja gjuhët, "Mbyll", 3 s në ekran,
// zbritja 250 ms dhe, me "lëvizje të reduktuar", vetëm zbehja 120 ms pa rrëshqitje. Web Animations
// imitohen, sepse jsdom nuk i ka.

const record: BannerRecord = { id: 'set-1', exercise: 'Bench Press', record: { kind: 'e1rm', e1rmKg: 87.5, previousBestKg: 86, gainKg: 1.5 } }

type Call = { keyframes: Keyframe[]; options: KeyframeAnimationOptions; animation: { onfinish: (() => void) | null; oncancel: (() => void) | null } }
let calls: Call[] = []
let sweeps: Call[] = []

function stubMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  calls = []
  sweeps = []
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value(this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const animation = { onfinish: null, oncancel: null }
      // Vija e shpejtësisë (V141) mbahet më vete nga lëvizja e banderolës.
      ;(this.hasAttribute('data-sweep') ? sweeps : calls).push({ keyframes, options, animation })
      return animation
    },
  })
}

afterEach(() => {
  language.set('sq')
  setDayAttribute('normal')
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete (HTMLElement.prototype as { animate?: unknown }).animate
})

describe('banderola e rekordit', () => {
  it('"Rekord i ri", ushtrimi, e1RM-ja dhe shtesa; "Mbyll" (44 px) e heq', () => {
    const onDone = vi.fn()
    render(<RecordBanner banner={record} onDone={onDone} />)
    expect(screen.getByRole('status')).toHaveTextContent('Rekord i riBench Press · e1RM 87,5 kg +1,5 kg')
    const close = screen.getByRole('button', { name: 'Mbyll njoftimin e rekordit' })
    expect(close).toHaveClass('size-touch')
    fireEvent.click(close)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('te pushimi (inline) është në rrjedhë, jo e fiksuar lart, brenda një kutie që pret rrëshqitjen (V144)', () => {
    const { container } = render(<RecordBanner inline banner={record} onDone={vi.fn()} />)
    const status = screen.getByRole('status')
    expect(status).toHaveClass('overflow-hidden')
    expect(status).not.toHaveClass('fixed')
    expect(container.querySelector('.fixed')).toBeNull()
    expect(status).toHaveTextContent('Rekord i ri')
  })

  it('pesha më e madhe për ato përsëritje (pulpat pa e1RM), në shqip dhe në anglisht', () => {
    const calves: BannerRecord = { id: 'set-2', exercise: 'Standing Calf Raise', record: { kind: 'weight', weightKg: 40, reps: 30 } }
    const { unmount } = render(<RecordBanner banner={calves} onDone={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Rekord i riStanding Calf Raise · Pesha më e madhe për 30 përsëritje: 40 kg')
    unmount()
    language.set('en')
    render(<RecordBanner banner={calves} onDone={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('New personal bestStanding Calf Raise · Heaviest weight for 30 reps: 40 kg')
    expect(screen.getByRole('button', { name: 'Dismiss personal best' })).toBeInTheDocument()
  })

  it('rekordi (V141): e1RM-ja rrotullohet nga rekordi i vjetër pasi banderola zbret; teksti është i riu', () => {
    render(<RecordBanner banner={record} onDone={vi.fn()} />)
    const status = screen.getByRole('status')
    const digits = [...status.querySelectorAll<HTMLElement>('.roll-digit')]
    // 86 → 87,5: të dyja me një shifër dhjetore, që shifrat të rrinë në vend (86,0 → 87,5).
    expect(digits.map((digit) => [digit.textContent, digit.dataset.from])).toEqual([
      ['7', '6'],
      ['5', '0'],
    ])
    expect(status.querySelector<HTMLElement>('[style*="--roll-delay"]')?.style.getPropertyValue('--roll-delay')).toBe('250ms')
    expect(status).toHaveTextContent('e1RM 87,5 kg +1,5 kg')
  })

  it('vija e shpejtësisë së logos kalon mbi kartë një herë, 600 ms pasi zbret; jo me lëvizje të reduktuar as në ditë të lodhur', () => {
    stubMotion(false)
    const { unmount } = render(<RecordBanner banner={record} onDone={vi.fn()} />)
    expect(sweeps).toHaveLength(1)
    expect(sweeps[0].options).toMatchObject({ duration: 600, delay: 200, easing: 'ease-out', fill: 'both' })
    expect(sweeps[0].keyframes.at(0)).toMatchObject({ transform: 'translateX(-100%)', opacity: 0 })
    expect(sweeps[0].keyframes.at(-1)).toMatchObject({ opacity: 0 })
    unmount()

    stubMotion(true)
    render(<RecordBanner banner={{ ...record, id: 'set-3' }} onDone={vi.fn()} />).unmount()
    expect(sweeps).toHaveLength(0)

    stubMotion(false)
    setDayAttribute('tired')
    render(<RecordBanner banner={{ ...record, id: 'set-4' }} onDone={vi.fn()} />)
    expect(sweeps).toHaveLength(0)
  })

  it('pa banderolë rajoni mbetet bosh, që lexuesi i ekranit ta lexojë kur hyn', () => {
    render(<RecordBanner banner={null} onDone={vi.fn()} />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('zbret në 250 ms, rri 3 s dhe ngjitet përsëri', () => {
    vi.useFakeTimers()
    stubMotion(false)
    const onDone = vi.fn()
    render(<RecordBanner banner={record} onDone={onDone} />)
    expect(calls).toHaveLength(1)
    expect(calls[0].keyframes).toEqual([{ transform: 'translateY(-120%)' }, { transform: 'translateY(0)' }])
    expect(calls[0].options.duration).toBe(250)
    act(() => void vi.advanceTimersByTime(3249))
    expect(calls).toHaveLength(1)
    act(() => void vi.advanceTimersByTime(1))
    expect(calls).toHaveLength(2)
    expect(calls[1].keyframes).toEqual([{ transform: 'translateY(0)' }, { transform: 'translateY(-120%)' }])
    expect(onDone).not.toHaveBeenCalled()
    act(() => calls[1].animation.onfinish?.())
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('me "lëvizje të reduktuar" nuk rrëshqet: shfaqet dhe zbehet në 120 ms', () => {
    vi.useFakeTimers()
    stubMotion(true)
    const onDone = vi.fn()
    render(<RecordBanner banner={record} onDone={onDone} />)
    expect(calls[0].keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(calls[0].options.duration).toBe(120)
    fireEvent.click(screen.getByRole('button', { name: 'Mbyll njoftimin e rekordit' }))
    expect(calls[1].keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }])
    expect(calls[1].options.duration).toBe(120)
    expect(calls.flatMap((call) => call.keyframes).some((frame) => 'transform' in frame)).toBe(false)
    act(() => calls[1].animation.onfinish?.())
    // Koha e banderolës nuk e mbyll dy herë.
    act(() => void vi.advanceTimersByTime(5000))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
