import type { HistorySet } from '@/program/loads'
import { compareRuns, type RunSession } from './run-compare'

let n = 0
const session = (id: string, run: number, week: number, patch: Partial<RunSession> = {}): RunSession => ({ id, run, blockId: 'b1', week, status: 'completed', ...patch })
const set = (sessionId: string, exerciseId: string, weightKg: number, reps: number, patch: Partial<HistorySet> = {}): HistorySet => ({
  id: `s${n++}`,
  exerciseId,
  slotId: null,
  sessionId,
  run: 1,
  blockPosition: 1,
  blockName: 'Faza 1',
  blockWeeks: 4,
  week: 1,
  setNumber: 1,
  weightKg,
  reps,
  seconds: null,
  rir: null,
  isWarmup: false,
  loggedAt: '2026-10-01T10:00:00Z',
  ...patch,
})
const names = new Map([
  ['bench', 'Bench Press'],
  ['squat', 'Squat'],
])
const order = ['b1|1', 'b1|2', 'b1|3']
const compare = (sessions: RunSession[], sets: HistorySet[], open: string | null = null) => compareRuns({ run: 2, sessions, sets, lifts: ['bench', 'squat'], names, order, open })

describe('krahasimi me xhiron e kaluar (V239)', () => {
  const sessions = [session('a1', 1, 1), session('a2', 1, 2), session('a2b', 1, 2), session('a3', 1, 3), session('b1', 2, 1), session('b2', 2, 2)]
  const sets = [
    set('a1', 'bench', 80, 8),
    set('a2', 'bench', 82.5, 8),
    set('a2b', 'squat', 100, 5),
    set('a3', 'bench', 90, 8),
    set('b1', 'bench', 85, 8),
    set('b2', 'bench', 87.5, 8),
    set('b2', 'bench', 60, 8, { isWarmup: true }),
  ]

  it('vetëm javët që i kanë të dyja xhirot: stërvitje, volum dhe ushtrimet në të njëjtën javë', () => {
    const result = compare(sessions, sets)!
    expect(result.previousRun).toBe(1)
    // Java 3 është vetëm te xhiroja 1: nuk del si zero.
    expect(result.totals).toEqual({ weeks: 2, done: { before: 3, now: 2 }, volumeKg: { before: 80 * 8 + 82.5 * 8 + 100 * 5, now: 85 * 8 + 87.5 * 8 } })
    // Squat-i s'është bërë ende në xhiron 2: mungon, nuk del zero.
    expect(result.lifts).toEqual([
      { exerciseId: 'bench', name: 'Bench Press', blockId: 'b1', week: 2, from: { weightKg: 82.5, reps: 8 }, to: { weightKg: 87.5, reps: 8 }, fromKg: expect.any(Number), toKg: expect.any(Number) },
    ])
  })

  it('java e hapur nuk hyn te shumat, por ushtrimet e saj krahasohen', () => {
    const result = compare(sessions, sets, 'b1|2')!
    expect(result.totals).toEqual({ weeks: 1, done: { before: 1, now: 1 }, volumeKg: { before: 640, now: 680 } })
    expect(result.lifts[0].week).toBe(2)
  })

  it('seancat e lehtësuara dhe ushtrimet e përshtatura nuk matin forcën', () => {
    const light = [...sessions.slice(0, 4), session('b1', 2, 1), session('b2', 2, 2, { lighter: true })]
    expect(compare(light, sets)!.lifts[0].week).toBe(1)
    const adapted = [...sessions.slice(0, 4), session('b1', 2, 1), session('b2', 2, 2, { light: new Set(['bench']) })]
    expect(compare(adapted, sets)!.lifts[0].week).toBe(1)
  })

  it('pa javë të përbashkët, ose në xhiron e parë, nuk ka krahasim', () => {
    expect(compare([session('a1', 1, 1), session('b2', 2, 2)], sets)).toBeNull()
    expect(compareRuns({ run: 1, sessions, sets, lifts: ['bench'], names, order, open: null })).toBeNull()
    // Një stërvitje e kapërcyer nuk e bën javën të përbashkët.
    expect(compare([session('a1', 1, 1), session('b1', 2, 1, { status: 'skipped' })], sets)).toBeNull()
  })

  it('kur e vetmja javë e përbashkët është e hapur dhe s’ka ushtrim kryesor, nuk ka krahasim', () => {
    expect(compare([session('a1', 1, 1), session('b1', 2, 1)], [], 'b1|1')).toBeNull()
  })
})
