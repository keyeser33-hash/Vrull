import type { HistorySet } from '@/program/loads'
import { e1rmSeries, strengthSummary, strengthShown } from './strength'

let counter = 0
const set = (exerciseId: string, loggedAt: string, weightKg: number, reps: number, extra: Partial<HistorySet> = {}): HistorySet => ({
  id: `s${++counter}`,
  exerciseId,
  sessionId: loggedAt.slice(0, 10),
  run: 1,
  blockPosition: 1,
  blockName: 'Faza 1',
  blockWeeks: 4,
  week: 1,
  setNumber: 1,
  weightKg,
  reps,
  rir: null,
  isWarmup: false,
  loggedAt,
  ...extra,
})

const SETS = [
  set('bench', '2026-11-02T18:10:00', 60, 12),
  set('bench', '2026-11-02T18:12:00', 62.5, 10),
  set('bench', '2026-11-02T18:05:00', 80, 5, { isWarmup: true }),
  set('bench', '2026-11-30T18:10:00', 70, 8),
  set('bench', '2026-12-07T18:10:00', 75, 6),
  set('squat', '2026-12-03T18:10:00', 90, 8),
  set('squat', '2026-12-03T18:15:00', 90, 8),
]

describe('forca', () => {
  it('e1RM më i mirë i çdo dite, pa setet e ngrohjes', () => {
    expect(e1rmSeries(SETS, 'bench')).toEqual([
      { date: '2026-11-02', value: 84 },
      { date: '2026-11-30', value: 88.7 },
      { date: '2026-12-07', value: 90 },
    ])
  })

  it('çdo ushtrim me e1RM-në e fundit, pa ndryshim kur s’ka dy herë të krahasueshme; më i fundit i pari', () => {
    expect(strengthSummary(SETS, { bench: 'Bench Press', squat: 'Squat' })).toEqual([
      { exerciseId: 'bench', name: 'Bench Press', latest: { date: '2026-12-07', value: 90 }, change: null, points: 3, first: '2026-11-02' },
      { exerciseId: 'squat', name: 'Squat', latest: { date: '2026-12-03', value: 114 }, change: null, points: 1, first: '2026-12-03' },
    ])
  })

  it('me një çift, vlera dhe ndryshimi janë të tij; radha mbetet ajo e stërvitjes (V218b)', () => {
    const changes = new Map([['bench', { from: { date: '2026-11-02', value: 84 }, to: { date: '2026-11-30', value: 88.7 } }]])
    const [bench, squat] = strengthSummary(SETS, { bench: 'Bench Press', squat: 'Squat' }, changes)
    expect(bench).toMatchObject({ exerciseId: 'bench', latest: { date: '2026-11-30', value: 88.7 }, change: { from: { date: '2026-11-02', value: 84 }, delta: 4.7 } })
    expect(squat.change).toBeNull()
  })
})

describe('strengthShown', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map((exerciseId) => ({ exerciseId }))
  const shown = (goals: string[], stalled: string[], limit: number) => strengthShown(rows, { goals: new Set(goals), stalled: new Set(stalled) }, limit).map((row) => row.exerciseId)

  it('synimet të parat; ngecjet brenda kufirit, në radhën e tyre', () => {
    expect(shown([], [], 3)).toEqual(['a', 'b', 'c'])
    expect(shown(['d'], [], 3)).toEqual(['d', 'a', 'b'])
    expect(shown(['d'], ['e'], 3)).toEqual(['d', 'a', 'e'])
    expect(shown(['b', 'c', 'd', 'e'], ['a'], 3)).toEqual(['b', 'c', 'd'])
  })
})
