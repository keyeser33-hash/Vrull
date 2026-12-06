import { heartRateLine, LIVE_FRESH_MS } from './heart-rate'

describe('rreshti i zemrës gjatë seancës', () => {
  const now = 1_800_000_000_000
  it('tregon ritmin e fundit kur është i freskët', () => {
    expect(heartRateLine({ bpm: 142.4, at: now - 5_000 }, now)).toBe(142)
  })
  it('e fsheh kur mostra është e vjetër (ora u shkëput)', () => {
    expect(heartRateLine({ bpm: 142, at: now - LIVE_FRESH_MS - 1 }, now)).toBeNull()
  })
  it('e fsheh pa mostër ose me vlerë jashtë 30–230', () => {
    expect(heartRateLine(null, now)).toBeNull()
    expect(heartRateLine({ bpm: 0, at: now }, now)).toBeNull()
    expect(heartRateLine({ bpm: 250, at: now }, now)).toBeNull()
  })
})
