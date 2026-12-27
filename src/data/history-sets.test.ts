import { describe, expect, it } from 'vitest'
import { historyBuilder, type HistoryRows } from './history-sets'
import type { LocalRow } from './tables'

const row = (id: string, values: Record<string, unknown>) => ({ id, deleted_at: null, ...values }) as unknown as LocalRow
const set = (id: string, session: string, exercise: string, at: string, values: Record<string, unknown> = {}) =>
  row(id, { session_id: session, exercise_id: exercise, slot_id: null, set_number: 1, weight_kg: 60, reps: 10, seconds: null, rir: 2, is_warmup: false, logged_at: at, ...values })

const program = row('p', { template: 'shortcut_to_size' })
const block = row('b', { position: 2, weeks: 4, name: 'Faza 2' })
const own = row('s1', { program_id: 'p', block_id: 'b', run: 1, week: 2, status: 'completed', ended_at: '2026-12-20T19:00:00Z' })
const free = row('s2', { program_id: null, block_id: null, run: null, week: null, status: 'completed', ended_at: '2026-12-10T19:00:00Z' })
const exercises = [row('e1', { primary_muscles: ['chest'] }), row('e2', { primary_muscles: ['triceps'] })]
const first = set('a', 's1', 'e1', '2026-12-20T18:00:00Z', { slot_id: 'v1' })
const second = set('b', 's1', 'e2', '2026-12-20T18:10:00Z')
const older = set('c', 's2', 'e1', '2026-12-10T18:00:00Z')
const rows = (sets: LocalRow[], change: Partial<HistoryRows> = {}): HistoryRows => ({ sessions: [own, free], blocks: [block], programs: [program], exercises, sets, ...change })

describe('setet e historisë (V263d)', () => {
  it('sipas kohës, me vendin e tyre te programi; një seancë e fshirë nuk jep sete', () => {
    const { sets, worked } = historyBuilder()(rows([first, second, older, set('d', 'fshire', 'e1', '2026-12-11T18:00:00Z')]))
    expect(sets.map((entry) => entry.id)).toEqual(['c', 'a', 'b'])
    expect(sets[1]).toMatchObject({ run: 1, blockId: 'b', blockPosition: 2, blockName: 'Faza 2', blockWeeks: 4, week: 2, template: 'shortcut_to_size', slotId: 'v1' })
    expect(sets[0]).toMatchObject({ template: null, week: 1, run: 1 })
    expect(sets[0].blockId).toBeUndefined()
    expect(worked).toEqual([
      { endedAt: '2026-12-10T19:00:00Z', primaryKeys: ['chest'] },
      { endedAt: '2026-12-20T19:00:00Z', primaryKeys: ['chest', 'triceps'] },
    ])
  })

  it('pa asnjë ndryshim kthen po atë listë, edhe kur store-i jep një listë të re me të njëjtët rreshta', () => {
    const build = historyBuilder()
    const before = build(rows([first, older]))
    expect(build(rows([first, older], { sessions: [own, free] }))).toBe(before)
  })

  it('një set i ri ose i ndryshuar lë setet e tjera ato që ishin', () => {
    const build = historyBuilder()
    const before = build(rows([first, older])).sets
    const changed = { ...first, weight_kg: 62.5 } as LocalRow
    const after = build(rows([changed, older, second])).sets
    expect(after).not.toBe(before)
    expect(after[0]).toBe(before[0])
    expect(after[1].weightKg).toBe(62.5)
    expect(before[1].weightKg).toBe(60)
  })

  it('ndryshimi i seancës ose i bllokut arrin te setet e saj', () => {
    const build = historyBuilder()
    build(rows([first, older]))
    const moved = build(rows([first, older], { blocks: [{ ...block, name: 'Faza 3', position: 3 } as LocalRow] })).sets
    expect(moved[1]).toMatchObject({ blockName: 'Faza 3', blockPosition: 3 })
    expect(build(rows([first, older], { sessions: [{ ...own, week: 3 } as LocalRow, free] })).sets[1].week).toBe(3)
    expect(build(rows([first, older], { sessions: [free] })).sets.map((entry) => entry.id)).toEqual(['c'])
  })

  it('puna shtesë (V241): një set pa vend i një ushtrimi që e ka vendin, edhe kur seti me vend vjen më pas', () => {
    const build = historyBuilder()
    const loose = set('x', 's1', 'e1', '2026-12-20T18:20:00Z', { set_number: 4 })
    expect(build(rows([loose, second])).sets.map((entry) => entry.extra)).toEqual([undefined, undefined])
    expect(Object.fromEntries(build(rows([loose, second, first])).sets.map((entry) => [entry.id, entry.extra]))).toEqual({ a: undefined, b: undefined, x: true })
    expect(build(rows([loose, second])).sets.every((entry) => !('extra' in entry))).toBe(true)
  })
})
