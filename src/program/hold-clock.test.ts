import { beforeEach, describe, expect, it } from 'vitest'
import { type Hold, holdAt, holdKey, holds, keepHold, stopHold } from './hold-clock'

const T = 1_700_000_000_000
const hold: Hold = { key: holdKey('s1', 1, 'plank'), slotId: 's1', startedAt: T, goal: 45, stopped: null }
const at = (seconds: number) => T + seconds * 1000

describe('kronometri i seteve me kohë (V211)', () => {
  beforeEach(() => localStorage.clear())

  it('5 sekonda për t\'u vendosur, pastaj sekondat e mbajtura; pas synimit vazhdon', () => {
    expect(holdAt(hold, at(0))).toEqual({ phase: 'settle', left: 5 })
    expect(holdAt(hold, at(4.2))).toEqual({ phase: 'settle', left: 1 })
    expect(holdAt(hold, at(5))).toEqual({ phase: 'hold', held: 0, over: 0 })
    expect(holdAt(hold, at(50))).toEqual({ phase: 'hold', held: 45, over: 0 })
    expect(holdAt(hold, at(57.9))).toEqual({ phase: 'hold', held: 52, over: 7 })
  })

  it('"Ndal" jep sekondat; gjatë vendosjes ose nën një sekondë anulon', () => {
    expect(stopHold(hold, at(3))).toBeNull()
    expect(stopHold(hold, at(5.5))).toBeNull()
    const stopped = stopHold(hold, at(57))!
    expect(stopped.stopped).toBe(52)
    expect(holdAt(stopped, at(900))).toEqual({ phase: 'stopped', seconds: 52 })
  })

  it('pas 10 minutash ndalet vetë me sekondat e synimit', () => {
    expect(holdAt(hold, at(5 + 599))).toEqual({ phase: 'hold', held: 599, over: 554 })
    expect(holdAt(hold, at(5 + 600))).toEqual({ phase: 'stopped', seconds: 45 })
    expect(stopHold(hold, at(5000))!.stopped).toBe(45)
  })

  it('një synim mbi 10 minuta nuk ruhet pa u mbajtur: kufiri është 600 s', () => {
    const long = { ...hold, goal: 900 }
    expect(holdAt(long, at(5 + 600))).toEqual({ phase: 'stopped', seconds: 600 })
    expect(stopHold(long, at(5000))!.stopped).toBe(600)
  })

  it('ora që kthehet prapa nuk e humb mbajtjen', () => {
    const before = keepHold(hold, at(45))
    const back = keepHold(before, at(45 - 60))
    expect(holdAt(back, at(45 - 60))).toEqual({ phase: 'hold', held: 40, over: 0 })
    expect(holdAt(keepHold(back, at(45 - 60 + 3)), at(45 - 60 + 3))).toEqual({ phase: 'hold', held: 43, over: 0 })
    expect(stopHold(back, at(45 - 60))!.stopped).toBe(40)
  })

  it('brenda së njëjtës sekondë kronometri nuk rishkruhet', () => {
    const seen = keepHold(hold, at(10))
    expect(keepHold(seen, at(10.6))).toBe(seen)
  })

  it('ruhet për seancën; kalimi te një ushtrim tjetër e fshin, i njëjti jo', () => {
    holds.write('a', hold)
    expect(holds.read('a')).toEqual(hold)
    expect(holds.read('b')).toBeNull()
    holds.moveTo('a', 's1')
    expect(holds.read('a')).toEqual(hold)
    holds.moveTo('a', 's2')
    expect(holds.read('a')).toBeNull()
  })
})
