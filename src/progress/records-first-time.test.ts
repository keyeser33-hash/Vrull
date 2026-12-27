import { e1rmRecord, type HistorySet, personalRecords, recordThreshold } from '@/program/loads'
import { recordsAtTheTime, recordsBySession, sessionRecords } from './history'
import { recordHint, sessionBests, sessionSetRecords, sessionWeightRecords, setRecord } from './records'

// V249 (c): hera e parë e një ushtrimi nuk është rekord, asnjë lloj, askund. (d): një kalim i vetëm.

let next = 0
function set(sessionId: string, day: number, minute: number, weightKg: number, reps: number, more: Partial<HistorySet> = {}): HistorySet {
  next += 1
  return {
    id: `set-${next}`,
    exerciseId: 'bench',
    sessionId,
    run: 1,
    blockPosition: 0,
    blockName: '',
    blockWeeks: 1,
    week: 1,
    setNumber: 1,
    weightKg,
    reps,
    rir: null,
    isWarmup: false,
    loggedAt: `2026-12-${String(day).padStart(2, '0')}T10:${String(minute).padStart(2, '0')}:00.000Z`,
    ...more,
  }
}

describe('hera e parë nuk është rekord (V249c)', () => {
  const first = [set('s1', 1, 0, 50, 8), set('s1', 1, 5, 60, 8, { setNumber: 2 })]

  it('brenda seancës së parë një set më i rëndë se i pari nuk është rekord: as e1RM, as peshë, as prag', () => {
    const [one, two] = first
    expect(e1rmRecord(two, [one])).toBeNull()
    expect(personalRecords(two, [one])).toEqual({ weightForReps: false, e1rm: false })
    expect(setRecord(two, [one])).toBeNull()
    expect(recordsAtTheTime(first).size).toBe(0)
    expect(sessionSetRecords(first, 's1').size).toBe(0)
    expect(sessionWeightRecords(first, 's1').size).toBe(0)
    expect(sessionRecords(first, 's1')).toEqual([])
    expect(sessionBests(first, 's1')).toEqual([])
    expect(recordThreshold(first, { exerciseId: 'bench', weightKg: 60, min: 1, max: 12, sessionId: 's1' })).toBeNull()
    expect(recordHint(first, { exerciseId: 'bench', weightKg: 60, min: 8, max: 12, sessionId: 's1' })).toBeNull()
  })

  it('herën e dytë rekordi del, kundrejt më të mirit të herës së parë', () => {
    const history = [...first, set('s2', 3, 0, 65, 8)]
    expect(sessionRecords(history, 's2')).toMatchObject([{ exerciseId: 'bench', setId: history[2].id, previous: { id: history[1].id } }])
    expect(recordThreshold(history.slice(0, 2), { exerciseId: 'bench', weightKg: 62.5, min: 1, max: 12, sessionId: 's2' })).not.toBeNull()
    expect([...recordsBySession(history).keys()]).toEqual(['s2'])
  })

  it('setet e herës së parë pa e1RM (30 përsëritje) nuk japin bazë: e1RM-ja e parë nuk është rekord', () => {
    const history = [set('s1', 1, 0, 40, 30), set('s2', 3, 0, 40, 15), set('s2', 3, 5, 45, 15)]
    expect(recordsAtTheTime(history).size).toBe(0)
    expect(sessionRecords(history, 's2')).toEqual([])
  })

  it('një kalim jep për çdo seancë të njëjtat rekorde si leximi veç e veç, me radhën e ushtrimeve', () => {
    const history = [
      set('s1', 1, 0, 50, 8),
      set('s1', 1, 1, 30, 8, { exerciseId: 'row' }),
      set('s2', 2, 0, 35, 8, { exerciseId: 'row' }),
      set('s2', 2, 1, 55, 8),
      set('s2', 2, 2, 57.5, 8),
      set('s3', 3, 0, 56, 8),
      set('s3', 3, 1, 90, 5, { isWarmup: true }),
    ]
    const all = recordsBySession(history)
    for (const id of ['s1', 's2', 's3']) expect(all.get(id) ?? []).toEqual(sessionRecords(history, id))
    expect(all.get('s2')!.map((record) => [record.exerciseId, record.setId, record.previous!.id])).toEqual([
      ['row', history[2].id, history[1].id],
      ['bench', history[4].id, history[0].id],
    ])
    expect(all.has('s3')).toBe(false)
  })
})
