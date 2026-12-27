import type { HistorySet } from '@/program/loads'
import { shareRecord } from './record-share'

let n = 0
const set = (sessionId: string, at: string, weightKg: number, reps: number, extra: Partial<HistorySet> = {}) =>
  ({ id: `s${++n}`, sessionId, exerciseId: 'bench', weightKg, reps, rir: null, isWarmup: false, loggedAt: at, ...extra }) as HistorySet

describe('rekordi për kartën (V232b)', () => {
  it('seti me e1RM më të lartë, me sa e kaloi më të mirin para seancës së tij', () => {
    const found = shareRecord([set('a', '2026-11-02T17:00', 60, 8), set('b', '2026-11-09T17:00', 70, 5), set('b', '2026-11-09T17:10', 70, 8), set('c', '2026-11-16T17:00', 65, 8)], 'bench')
    expect(found).toMatchObject({ weightKg: 70, reps: 8, at: '2026-11-09T17:10' })
    expect(found!.e1rmKg).toBeCloseTo(70 * (1 + 8 / 30), 5)
    expect(found!.gainKg).toBeCloseTo(70 * (1 + 8 / 30) - 60 * (1 + 8 / 30), 5)
  })

  it('pa seancë para tij nuk ka shtesë; nga të barabartët merret i pari', () => {
    const found = shareRecord([set('a', '2026-11-02T17:00', 60, 8), set('b', '2026-11-09T17:00', 60, 8)], 'bench')
    expect(found).toMatchObject({ at: '2026-11-02T17:00', gainKg: null })
  })

  it('pa e1RM (ngrohje, mbi 15 përsëritje, pa peshë) nuk ka kartë', () => {
    expect(shareRecord([set('a', '2026-11-02T17:00', 60, 8, { isWarmup: true }), set('a', '2026-11-02T17:05', 40, 30), set('a', '2026-11-02T17:09', 0, 8)], 'bench')).toBeNull()
  })

  it('me setin e dhënë: ai set, jo më i miri i gjithë kohës, me shtesën kundrejt asaj para seancës së tij', () => {
    const history = [set('a', '2026-11-02T17:00', 60, 8), set('b', '2026-11-09T17:00', 70, 8), set('c', '2026-11-16T17:00', 80, 8)]
    const found = shareRecord(history, 'bench', history[1].id)
    expect(found).toMatchObject({ weightKg: 70, at: '2026-11-09T17:00' })
    expect(found!.gainKg).toBeCloseTo(10 * (1 + 8 / 30), 5)
    expect(shareRecord(history, 'bench', 'nuk-ka')).toMatchObject({ weightKg: 80 })
  })
})
