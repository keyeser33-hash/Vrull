import { setsOf } from './history-index'
import type { HistorySet } from './loads'

const set = (id: string, exerciseId: string): HistorySet => ({
  id, exerciseId, sessionId: 's', run: 1, blockPosition: 0, blockName: '', blockWeeks: 1, week: 1, setNumber: 1,
  weightKg: 50, reps: 8, rir: null, isWarmup: false, loggedAt: '2026-12-01T10:00:00Z',
})

it('jep setet e ushtrimit me radhën e historisë', () => {
  const history = [set('1', 'a'), set('2', 'b'), set('3', 'a')]
  expect(setsOf(history, 'a').map((entry) => entry.id)).toEqual(['1', '3'])
  expect(setsOf(history, 'b').map((entry) => entry.id)).toEqual(['2'])
  expect(setsOf(history, 'c')).toEqual([])
})

it('një histori e re ka indeksin e vet', () => {
  const history = [set('1', 'a')]
  expect(setsOf(history, 'a')).toHaveLength(1)
  expect(setsOf([...history, set('2', 'a')], 'a')).toHaveLength(2)
  expect(setsOf(history, 'a')).toHaveLength(1)
})
