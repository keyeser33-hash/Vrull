import { clockText, minutesSince, stripState } from './session-strip'

const now = Date.parse('2026-12-17T10:30:00.000Z')

describe('rripi i seancës', () => {
  it('m:ss me zero përpara sekondave', () => {
    expect(clockText(83)).toBe('1:23')
    expect(clockText(5)).toBe('0:05')
    expect(clockText(-3)).toBe('0:00')
  })

  it('minutat që nga nisja, pa negative dhe pa nisje', () => {
    expect(minutesSince('2026-12-17T10:00:30.000Z', now)).toBe(29)
    expect(minutesSince('2026-12-17T11:00:00.000Z', now)).toBe(0)
    expect(minutesSince(null, now)).toBe(0)
    expect(minutesSince('jo-datë', now)).toBe(0)
  })

  it('pushimi që numëron del me raportin e mbetur', () => {
    expect(stripState({ restRunning: true, restRemaining: 45, restTotal: 90, startedAt: null, now })).toEqual({ kind: 'rest', remaining: 45, ratio: 0.5 })
  })

  it('pushimi i mbaruar ose pa numërim kthen "seanca e hapur"', () => {
    const base = { restTotal: 90, startedAt: '2026-12-17T10:00:00.000Z', now }
    expect(stripState({ ...base, restRunning: false, restRemaining: 0 })).toEqual({ kind: 'open', minutes: 30 })
    expect(stripState({ ...base, restRunning: true, restRemaining: 0 })).toEqual({ kind: 'open', minutes: 30 })
  })
})
