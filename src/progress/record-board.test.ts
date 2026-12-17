import { describe, expect, it } from 'vitest'
import type { HistorySet } from '@/program/loads'
import { recordBoard } from './record-board'

let n = 0
const set = (exerciseId: string, weightKg: number | null, reps: number | null, loggedAt: string, extra: Partial<HistorySet> = {}): HistorySet => ({
  id: `s${++n}`,
  exerciseId,
  sessionId: loggedAt.slice(0, 10),
  run: 1,
  blockPosition: 1,
  blockName: 'Hipertrofia',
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

const names = { squat: 'Squat', bench: 'Bench Press', calf: 'Calf Raise' }

describe('recordBoard', () => {
  it('tri rekordet e ushtrimit me ditën kur u arritën', () => {
    const [row] = recordBoard(
      [
        set('squat', 100, 5, '2026-12-01T18:00:00Z'),
        set('squat', 110, 2, '2026-12-03T18:00:00Z'),
        set('squat', 90, 10, '2026-12-05T18:00:00Z'),
      ],
      names,
    )
    expect(row.name).toBe('Squat')
    // Epley: 90 × (1 + 10/30) = 120 > 110 × (1 + 2/30) = 117,3 > 100 × (1 + 5/30) = 116,7
    expect(row.e1rm).toEqual({ weightKg: 90, reps: 10, at: '2026-12-05T18:00:00Z', e1rmKg: 120 })
    expect(row.heaviest).toEqual({ weightKg: 110, reps: 2, at: '2026-12-03T18:00:00Z' })
    expect(row.bestSet).toEqual({ weightKg: 90, reps: 10, at: '2026-12-05T18:00:00Z', volumeKg: 900 })
    expect(row.latestAt).toBe('2026-12-05T18:00:00Z')
  })

  it('barazimi mban datën e parë; me të njëjtën peshë fiton seti me më shumë përsëritje', () => {
    const [row] = recordBoard(
      [set('bench', 80, 5, '2026-12-01T18:00:00Z'), set('bench', 80, 5, '2026-12-08T18:00:00Z'), set('bench', 80, 6, '2026-12-10T18:00:00Z')],
      names,
    )
    expect(row.heaviest.at).toBe('2026-12-10T18:00:00Z')
    expect(row.heaviest.reps).toBe(6)
    const [tie] = recordBoard([set('bench', 80, 5, '2026-12-01T18:00:00Z'), set('bench', 80, 5, '2026-12-08T18:00:00Z')], names)
    expect(tie.e1rm?.at).toBe('2026-12-01T18:00:00Z')
    expect(tie.latestAt).toBe('2026-12-01T18:00:00Z')
  })

  it('pa ngrohjet, setet pa peshë ose pa përsëritje; e1RM null mbi 15 përsëritje', () => {
    const rows = recordBoard(
      [
        set('squat', 140, 3, '2026-12-01T17:00:00Z', { isWarmup: true }),
        set('squat', null, 5, '2026-12-01T18:00:00Z'),
        set('squat', 60, null, '2026-12-01T18:05:00Z'),
        set('calf', 40, 20, '2026-12-02T18:00:00Z'),
      ],
      names,
    )
    expect(rows.map((row) => row.exerciseId)).toEqual(['calf'])
    expect(rows[0].e1rm).toBeNull()
    expect(rows[0].bestSet.volumeKg).toBe(800)
  })

  it('radha: rekordi më i ri sipër, pastaj emri', () => {
    const rows = recordBoard(
      [set('squat', 100, 5, '2026-12-01T18:00:00Z'), set('bench', 80, 5, '2026-12-01T18:00:00Z'), set('calf', 40, 12, '2026-12-04T18:00:00Z')],
      names,
    )
    expect(rows.map((row) => row.name)).toEqual(['Calf Raise', 'Bench Press', 'Squat'])
  })
})
