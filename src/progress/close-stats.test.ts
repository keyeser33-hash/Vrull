import { describe, expect, it } from 'vitest'
import { compareVolume, type CloseSession, type CloseSet, volumeKg, workoutOrdinal } from './close-stats'

const session = (id: string, endedAt: string | null, extra: Partial<CloseSession> = {}): CloseSession => ({
  id,
  status: 'completed',
  endedAt,
  programId: 'p1',
  dayId: 'd1',
  setCount: 3,
  ...extra,
})

const set = (weightKg: number | null, reps: number | null, extra: Partial<CloseSet> = {}): CloseSet => ({ weightKg, reps, seconds: null, isWarmup: false, ...extra })

describe('workoutOrdinal', () => {
  it('numëron seancat e mbyllura deri te kjo, sipas kohës së mbylljes', () => {
    const all = [session('c', '2026-12-03T10:00:00Z'), session('a', '2026-12-01T10:00:00Z'), session('b', '2026-12-02T10:00:00Z'), session('d', '2026-12-04T10:00:00Z')]
    expect(workoutOrdinal(all, 'a')).toBe(1)
    expect(workoutOrdinal(all, 'c')).toBe(3)
    expect(workoutOrdinal(all, 'd')).toBe(4)
  })

  it('nuk numëron të kapërcyerat, të hapurat, pa sete ose pa kohë mbylljeje', () => {
    const all = [
      session('a', '2026-12-01T10:00:00Z', { status: 'skipped' }),
      session('b', '2026-12-02T10:00:00Z', { status: 'in_progress' }),
      session('c', '2026-12-03T10:00:00Z', { setCount: 0 }),
      session('e', null),
      session('f', '2026-12-05T10:00:00Z'),
    ]
    expect(workoutOrdinal(all, 'f')).toBe(1)
  })

  it('seanca e mbyllur tani numërohet edhe kur kohët përputhen: dalloi id-ja', () => {
    const all = [session('b', '2026-12-01T10:00:00Z'), session('a', '2026-12-01T10:00:00Z')]
    expect(workoutOrdinal(all, 'a')).toBe(1)
    expect(workoutOrdinal(all, 'b')).toBe(2)
  })

  it('seancat e mëvonshme nuk e ngrenë numrin', () => {
    const all = [session('a', '2026-12-01T10:00:00Z'), session('z', '2026-12-09T10:00:00Z')]
    expect(workoutOrdinal(all, 'a')).toBe(1)
  })
})

describe('volumeKg', () => {
  it('mbledh pesha × përsëritje të seteve të punës me peshë', () => {
    expect(volumeKg([set(60, 10), set(62.5, 8)])).toBe(1100)
  })

  it('lë jashtë ngrohjet, setet me kohë, pa peshë dhe pa përsëritje', () => {
    expect(volumeKg([set(60, 10, { isWarmup: true }), set(null, 12), set(0, 12), set(40, 0), set(20, null, { seconds: 45 }), set(80, 5)])).toBe(400)
  })

  it('rrumbullakos në numër të plotë', () => {
    expect(volumeKg([set(22.5, 5)])).toBe(113)
  })

  it('pa sete me peshë kthen 0', () => {
    expect(volumeKg([set(null, 15), set(null, null, { seconds: 30 })])).toBe(0)
  })
})

describe('compareVolume', () => {
  const sets = (bySession: Record<string, CloseSet[]>) => bySession
  const sessions = [
    session('old', '2026-11-20T10:00:00Z'),
    session('mid', '2026-11-27T10:00:00Z'),
    session('now', '2026-12-04T10:00:00Z'),
    session('other-day', '2026-12-01T10:00:00Z', { dayId: 'd2' }),
    session('other-program', '2026-12-02T10:00:00Z', { programId: 'p2' }),
    session('skipped', '2026-12-03T10:00:00Z', { status: 'skipped' }),
    session('later', '2026-12-10T10:00:00Z'),
  ]

  it('krahason me seancën e fundit të mbyllur të së njëjtës ditë dhe të të njëjtit program', () => {
    const volumes = sets({ old: [set(50, 10)], mid: [set(60, 10)], now: [set(70, 10)], 'other-day': [set(200, 10)], 'other-program': [set(200, 10)], skipped: [set(200, 10)], later: [set(200, 10)] })
    expect(compareVolume(sessions, volumes, 'now')).toMatchObject({ volumeKg: 700, previousKg: 600, deltaKg: 100, reference: 'mid', lastTime: true })
  })

  it('thotë se është hera e parë kur nuk ka seancë të mëparshme', () => {
    expect(compareVolume(sessions, sets({ old: [set(50, 10)] }), 'old')).toMatchObject({ volumeKg: 500, previousKg: null, deltaKg: null })
  })

  it('delta negative kur volumi ra', () => {
    expect(compareVolume(sessions, sets({ mid: [set(60, 10)], now: [set(50, 10)] }), 'now')).toMatchObject({ deltaKg: -100 })
  })

  it('seanca e mëparshme pa volum me peshë kapërcehet: krahasohet me të fundit që ka volum', () => {
    expect(compareVolume(sessions, sets({ old: [set(40, 10)], mid: [set(null, 10)], now: [set(50, 10)] }), 'now')).toMatchObject({ volumeKg: 500, previousKg: 400, deltaKg: 100 })
  })

  it('asnjë seancë e mëparshme me volum nuk jep krahasim', () => {
    expect(compareVolume(sessions, sets({ mid: [set(null, 10)], now: [set(50, 10)] }), 'now')).toMatchObject({ volumeKg: 500, previousKg: null, deltaKg: null })
  })

  it('seancat pa ditë programi nuk krahasohen me njëra-tjetrën', () => {
    const loose = [session('x', '2026-11-20T10:00:00Z', { dayId: null }), session('y', '2026-12-04T10:00:00Z', { dayId: null })]
    expect(compareVolume(loose, sets({ x: [set(50, 10)], y: [set(60, 10)] }), 'y')).toMatchObject({ volumeKg: 600, previousKg: null, deltaKg: null })
  })

  it('pa sete me peshë kthen null', () => {
    expect(compareVolume(sessions, sets({ mid: [set(50, 10)], now: [set(null, 15)] }), 'now')).toBeNull()
  })

  describe('puna shtesë (V241c)', () => {
    const extra = (weightKg: number, reps: number) => set(weightKg, reps, { extra: true })

    it('hyn te volumi, por krahasohen vetëm setet e planit', () => {
      // Herën e kaluar me punë shtesë: i njëjti plan nuk del si rënie.
      expect(compareVolume(sessions, sets({ mid: [set(60, 10), extra(40, 30)], now: [set(60, 10)] }), 'now')).toMatchObject({ volumeKg: 600, previousKg: 600, deltaKg: 0, reference: 'mid', planOnly: true })
      // Sot me punë shtesë: nuk del as si rritje.
      expect(compareVolume(sessions, sets({ mid: [set(60, 10)], now: [set(62.5, 10), extra(40, 30)] }), 'now')).toMatchObject({ volumeKg: 1825, previousKg: 600, deltaKg: 25, planOnly: true })
      expect(compareVolume(sessions, sets({ mid: [set(60, 10)], now: [set(60, 10)] }), 'now')).toMatchObject({ planOnly: false })
    })

    it('një seancë vetëm me punë shtesë nuk krahasohet dhe nuk është referencë', () => {
      expect(compareVolume(sessions, sets({ old: [set(50, 10)], mid: [extra(40, 10)], now: [set(60, 10)] }), 'now')).toMatchObject({ deltaKg: 100, reference: 'old' })
      expect(compareVolume(sessions, sets({ mid: [set(50, 10)], now: [extra(40, 10)] }), 'now')).toMatchObject({ volumeKg: 400, deltaKg: null, reference: null })
    })
  })

  describe('firma e planit (V169b)', () => {
    const signed = (values: Record<string, string>, lighter: string[] = []) =>
      sessions.map((entry) => ({ ...entry, signature: values[entry.id] ?? null, lighter: lighter.includes(entry.id) }))
    const volumes = { old: [set(40, 10)], mid: [set(60, 10)], now: [set(50, 10)] }

    it('krahason me seancën e fundit me të njëjtën firmë, dhe thotë që s’është hera e fundit', () => {
      expect(compareVolume(signed({ old: 'a', mid: 'b', now: 'a' }), volumes, 'now')).toMatchObject({ deltaKg: 100, reference: 'old', lastTime: false, hasHistory: true })
    })

    it('pa firmë të njëjtë: pa krahasim, por dita ka histori', () => {
      expect(compareVolume(signed({ old: 'a', mid: 'b', now: 'c' }), volumes, 'now')).toMatchObject({ deltaKg: null, reference: null, hasHistory: true })
      expect(compareVolume(signed({ now: 'c' }), { now: volumes.now }, 'now')).toMatchObject({ hasHistory: false })
    })

    it('seanca më e lehtë nuk është referencë kur ka tjetër', () => {
      const same = { old: 'a', mid: 'a', now: 'a' }
      expect(compareVolume(signed(same, ['mid']), volumes, 'now')).toMatchObject({ reference: 'old', lastTime: false })
      expect(compareVolume(signed(same, ['old', 'mid']), volumes, 'now')).toMatchObject({ reference: 'mid', lastTime: true })
    })
  })
})
