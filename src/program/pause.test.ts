import { effectivePauses, isPaused, KEEPS_WEEK_DAYS, parsePauses, pastPauses, type Pause, pausedDays, pauseKey, pauseOn, pauseStart, returnsOn } from './pause'

// Pauza (V233): udhëtimi nga e diela 27 dhjetor 2026 te e hëna 4 janar 2027; kthimi të martën 5 janar.
const travel: Pause = { from: '2026-12-27', to: '2027-01-04', reason: 'travel', at: '2026-12-27T11:00:00.000Z' }
const open: Pause = { from: '2026-12-27', to: null, reason: 'illness', at: '2026-12-27T11:00:00.000Z' }
const session = (date: string, startedAt = `${date}T17:00:00.000Z`) => ({ date, startedAt })

describe('leximi nga reminders', () => {
  it('një çelës për çdo pauzë, nga më e vjetra', () => {
    const reminders = {
      [pauseKey('2027-02-01')]: { to: null, reason: 'illness', at: '2027-02-01T08:00:00.000Z' },
      [pauseKey('2026-12-27')]: { to: '2027-01-04', reason: 'travel', at: '2026-12-27T11:00:00.000Z' },
      programme_start: { programId: 'x', date: '2026-11-01' },
    }
    expect(parsePauses(reminders)).toEqual([travel, { from: '2027-02-01', to: null, reason: 'illness', at: '2027-02-01T08:00:00.000Z' }])
  })

  it('vlerat e prishura nuk bëhen pauzë; arsyeja e panjohur bëhet "tjetër"', () => {
    expect(parsePauses(null)).toEqual([])
    expect(parsePauses({ [pauseKey('neser')]: { to: null, reason: 'travel' } })).toEqual([])
    expect(parsePauses({ [pauseKey('2026-12-27')]: null })).toEqual([])
    // Fundi para fillimit ose një datë që s'lexohet: nuk dihet deri kur, dhe një pauzë pa fund do të heshtte gjithçka.
    expect(parsePauses({ [pauseKey('2026-12-27')]: { to: '2026-12-20', reason: 'travel' } })).toEqual([])
    expect(parsePauses({ [pauseKey('2026-12-27')]: { to: 'x', reason: 'travel' } })).toEqual([])
    expect(parsePauses({ [pauseKey('2026-12-27')]: { reason: 'pushime', to: null } })).toEqual([{ from: '2026-12-27', to: null, reason: 'other', at: null }])
  })
})

describe('ditët e pauzës', () => {
  it('mban kthesën e vitit: 27 dhjetor deri 4 janar, kthimi më 5', () => {
    const spans = effectivePauses([travel], [])
    expect(isPaused(spans, '2026-12-26')).toBe(false)
    expect(['2026-12-27', '2026-12-31', '2027-01-01', '2027-01-04'].every((date) => isPaused(spans, date))).toBe(true)
    expect(isPaused(spans, '2027-01-05')).toBe(false)
    expect(returnsOn(spans, '2026-12-31')).toBe('2027-01-05')
  })

  it('java e ndërrimit: katër ditë te java e vjetër, tri te e reja', () => {
    const spans = effectivePauses([{ ...travel, from: '2026-12-31', to: '2027-01-06' }], [])
    expect(pausedDays(spans, '2026-12-28', '2027-01-03')).toBe(4)
    expect(pausedDays(spans, '2027-01-04', '2027-01-10')).toBe(3)
    expect(KEEPS_WEEK_DAYS).toBe(3)
  })

  it('pa datë kthimi: çdo ditë pas fillimit, dhe asnjë datë kthimi', () => {
    const spans = effectivePauses([open], [])
    expect(isPaused(spans, '2030-06-01')).toBe(true)
    expect(returnsOn(spans, '2027-01-01')).toBeNull()
    expect(pausedDays(spans, '2027-01-04', '2027-01-10')).toBe(7)
  })

  it('dy pauza që takohen (dy telefona): kthimi është pas të dyjave, dhe dita numërohet një herë', () => {
    const second: Pause = { ...travel, from: '2027-01-03', to: '2027-01-08' }
    const spans = effectivePauses([travel, second], [])
    expect(returnsOn(spans, '2026-12-30')).toBe('2027-01-09')
    expect(pausedDays(spans, '2027-01-04', '2027-01-10')).toBe(5)
    expect(pauseOn(spans, '2027-01-04')?.to).toBe('2027-01-08')
  })
})

describe('stërvitja gjatë pauzës', () => {
  it('e mbyll pauzën ditën para saj dhe e thotë', () => {
    const [span] = effectivePauses([travel], [session('2026-12-20'), session('2027-01-02')])
    expect(span).toMatchObject({ from: '2026-12-27', to: '2027-01-01', endedBy: '2027-01-02' })
    expect(isPaused([span], '2027-01-02')).toBe(false)
    expect(isPaused([span], '2027-01-03')).toBe(false)
  })

  it('edhe një pauzë pa datë', () => {
    const [span] = effectivePauses([open], [session('2027-01-10'), session('2027-01-02')])
    expect(span).toMatchObject({ to: '2027-01-01', endedBy: '2027-01-02' })
  })

  it('ditën e parë: pauza nuk ka asnjë ditë, por thuhet prapë', () => {
    const spans = effectivePauses([travel], [session('2026-12-27')])
    expect(spans).toEqual([expect.objectContaining({ from: '2026-12-27', to: '2026-12-26', endedBy: '2026-12-27' })])
    expect(isPaused(spans, '2026-12-27')).toBe(false)
    expect(pausedDays(spans, '2026-12-21', '2026-12-27')).toBe(0)
  })

  it('stërvitja e nisur para pauzës, e sjellë nga telefoni tjetër, nuk e mbyll', () => {
    const [span] = effectivePauses([travel], [session('2026-12-27', '2026-12-27T07:00:00.000Z')])
    expect(span).toMatchObject({ to: '2027-01-04', endedBy: null })
  })

  it('stërvitja pas kthimit nuk e ndryshon', () => {
    expect(effectivePauses([travel], [session('2027-01-05')])[0]).toMatchObject({ to: '2027-01-04', endedBy: null })
  })
})

describe('fillimi', () => {
  it('sot, ose nesër kur sot u stërvit', () => {
    expect(pauseStart('2026-12-31', false)).toBe('2026-12-31')
    expect(pauseStart('2026-12-31', true)).toBe('2027-01-01')
  })
})

describe('Historiku', () => {
  it('nga më e reja, deri sot; pa ato që nuk kanë nisur dhe pa ato të mbyllura ditën e parë', () => {
    const list = [{ ...travel, from: '2026-11-02', to: '2026-11-04' }, travel, { ...travel, from: '2027-02-01', to: '2027-02-03' }, { ...travel, from: '2026-11-20', to: '2026-11-25', at: null }]
    const spans = effectivePauses(list, [session('2026-11-20')]).sort((a, b) => a.from.localeCompare(b.from))
    expect(pastPauses(spans, '2026-12-30')).toEqual([
      { from: '2026-12-27', to: '2026-12-30', open: true, reason: 'travel', days: 4 },
      { from: '2026-11-02', to: '2026-11-04', open: false, reason: 'travel', days: 3 },
    ])
    expect(pastPauses(spans, '2027-01-04')[0]).toMatchObject({ to: '2027-01-04', open: false, days: 9 })
  })
})
