import { advance, pause, resume, restartOrBack, secondsLeft, skip, startClock } from './stretch-clock'

// Ora e shtrirjes (V191): kohë absolute, 5 sekonda vendosje dhe 30 mbajtje për hap; numërohet vetëm mbajtja.

const T0 = 1_000_000
const s = (seconds: number) => T0 + seconds * 1000

describe('ora e shtrirjes', () => {
  it('vendosja, mbajtja dhe hapi tjetër, sipas orës dhe jo sipas numrit të goditjeve', () => {
    const clock = startClock(T0)
    expect(secondsLeft(advance(clock, 3, s(1.2)))).toEqual({ phase: 'settle', seconds: 4 })
    expect(secondsLeft(advance(clock, 3, s(5)))).toEqual({ phase: 'hold', seconds: 30 })
    const holding = advance(clock, 3, s(15))
    expect(secondsLeft(holding)).toEqual({ phase: 'hold', seconds: 20 })
    expect(holding.heldMs).toBe(10_000)
    // Një goditje e vonuar nuk humb kohë: 40 s në një herë janë hapi i dytë te sekonda e 5-të e tij.
    const late = advance(clock, 3, s(40))
    expect(late).toMatchObject({ index: 1, heldMs: 30_000, full: [0], done: false })
    expect(secondsLeft(late)).toEqual({ phase: 'hold', seconds: 30 })
    let steps = clock
    for (let at = 0.25; at <= 40; at += 0.25) steps = advance(steps, 3, s(at))
    expect(steps).toEqual(late)
  })

  it('mbaron pas hapit të fundit dhe nuk numëron më', () => {
    const end = advance(startClock(T0), 2, s(90))
    expect(end).toMatchObject({ index: 2, done: true, heldMs: 60_000, full: [0, 1] })
    expect(advance(end, 2, s(900))).toBe(end)
  })

  it('ndalimi mban kohën; vazhdimi jep sërish 5 sekonda për t’u vendosur dhe pastaj pjesën që mbeti', () => {
    const paused = pause(startClock(T0), 2, s(15))
    expect(paused.since).toBeNull()
    expect(advance(paused, 2, s(500))).toBe(paused)
    const again = resume(paused, s(600))
    expect(secondsLeft(advance(again, 2, s(603)))).toEqual({ phase: 'settle', seconds: 2 })
    expect(secondsLeft(advance(again, 2, s(605)))).toEqual({ phase: 'hold', seconds: 20 })
    expect(advance(again, 2, s(625))).toMatchObject({ index: 1, heldMs: 30_000, full: [0] })
    // Ndalimi gjatë vendosjes vazhdon me atë që mbeti prej saj.
    expect(secondsLeft(advance(resume(pause(startClock(T0), 2, s(3)), s(100)), 2, s(100)))).toEqual({ phase: 'settle', seconds: 2 })
  })

  it('kapërcimi mban vetëm sekondat e mbajtura vërtet, dhe hapi i lënë nuk quhet i plotë', () => {
    const next = skip(startClock(T0), 2, s(12))
    expect(next).toMatchObject({ index: 1, heldMs: 7_000, full: [], done: false })
    expect(secondsLeft(next)).toEqual({ phase: 'settle', seconds: 5 })
    expect(skip(next, 2, s(13))).toMatchObject({ index: 2, done: true, heldMs: 7_000 })
  })

  it('mbrapsht: gjatë mbajtjes rinis të njëjtin hap, gjatë vendosjes kthehet te i mëparshmi', () => {
    const second = advance(startClock(T0), 3, s(45))
    const again = restartOrBack(second, 3, s(45))
    expect(again).toMatchObject({ index: 1, heldMs: 35_000 })
    expect(secondsLeft(again)).toEqual({ phase: 'settle', seconds: 5 })
    expect(restartOrBack(again, 3, s(46))).toMatchObject({ index: 0 })
    expect(restartOrBack(startClock(T0), 3, s(1))).toMatchObject({ index: 0 })
  })

  it('i ndalur mbetet i ndalur kur kapërcehet ose kthehet', () => {
    const paused = pause(startClock(T0), 3, s(10))
    expect(skip(paused, 3, s(20))).toMatchObject({ index: 1, since: null })
    expect(restartOrBack(paused, 3, s(20))).toMatchObject({ index: 0, since: null })
  })

  it('një orë telefoni që kthehet mbrapa nuk heq kohë', () => {
    expect(advance(startClock(T0), 2, T0 - 5_000)).toMatchObject({ index: 0, heldMs: 0 })
  })
})
