import { nextStart, recoveryStops, weekDaysUpTo } from './body-scrub'

// Rrëshqitësi i kohës te Trupi (V230a, V230b): ndalesat e "Gati për nesër" dhe ditët e javës.
const at = (text: string) => new Date(text)
const texts = (dates: Date[]) => dates.map((date) => `${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`)

describe('gati për nesër', () => {
  it('nga tani, çdo 6 orë, dhe ndalesa e fundit te ora e saktë', () => {
    expect(texts(recoveryStops(at('2026-12-27T12:10:00'), at('2026-12-28T18:00:00')))).toEqual([
      '27 12:10',
      '27 18:10',
      '28 00:10',
      '28 06:10',
      '28 12:10',
      '28 18:00',
    ])
  })

  it('pa datë stërvitjeje: 72 orë, me 13 ndalesa', () => {
    const stops = recoveryStops(at('2026-12-27T12:10:00'), null)
    expect(stops).toHaveLength(13)
    expect(texts(stops).at(-1)).toBe('30 12:10')
  })

  it('më pak se 6 orë deri te stërvitja: vetëm "Tani" dhe ora e saj; ora e shkuar: vetëm "Tani"', () => {
    expect(texts(recoveryStops(at('2026-12-27T16:00:00'), at('2026-12-27T18:00:00')))).toEqual(['27 16:00', '27 18:00'])
    expect(recoveryStops(at('2026-12-27T19:00:00'), at('2026-12-27T18:00:00'))).toHaveLength(1)
  })

  it('stërvitja e radhës është data e parë me orë ende përpara', () => {
    const now = at('2026-12-27T19:00:00')
    expect(nextStart([at('2026-12-27T18:00:00'), at('2026-12-28T18:00:00')], now)).toEqual(at('2026-12-28T18:00:00'))
    expect(nextStart([at('2026-12-27T18:00:00')], now)).toBeNull()
    expect(nextStart([], now)).toBeNull()
  })
})

describe('java që mbushet', () => {
  it('një ditë për çdo ditë nga e hëna deri sot', () => {
    expect(weekDaysUpTo(at('2026-12-23T08:00:00'))).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
    expect(weekDaysUpTo(at('2026-12-21T00:30:00'))).toEqual(['2026-12-21'])
    expect(weekDaysUpTo(at('2026-12-27T23:00:00'))).toHaveLength(7)
  })
})
