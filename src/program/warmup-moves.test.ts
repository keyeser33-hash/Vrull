import { describe, expect, it } from 'vitest'
import { sq } from '@/i18n/areas/warmflow'
import photos from './exercise-photos.json'
import { pickWarmupMoves, WARMUP_MOVES, warmupHolds, warmupMinutes, warmupStepsOf } from './warmup-moves'
import { advance, skip, startClock } from './stretch-clock'

const group = (groupId: string, sets: number) => ({ groupId, sets })

describe('lëvizjet e ngrohjes (V229)', () => {
  it('secila ka fotot në app dhe fjalinë "si bëhet"', () => {
    for (const move of WARMUP_MOVES) {
      expect(photos.ids).toContain(move.id)
      expect(sq).toHaveProperty([`warmflow.how.${move.id}`])
    }
  })

  it('zgjedh 4–6 sipas muskujve të stërvitjes, me fqinjët kur grupet janë pak', () => {
    const push = pickWarmupMoves([group('gjoksi', 9), group('shpatullat', 6), group('tricepsi', 3)]).map((move) => move.group)
    expect(push).toEqual(expect.arrayContaining(['gjoksi', 'shpatullat', 'tricepsi']))
    expect(push).toHaveLength(4)
    expect(pickWarmupMoves([])).toHaveLength(6)
    const moves = pickWarmupMoves([])
    expect(moves.map((move) => move.order)).toEqual([...moves.map((move) => move.order)].sort((a, b) => a - b))
  })

  it('lëvizjet që ngarkojnë vendin që dhemb nuk dalin', () => {
    const moves = pickWarmupMoves([group('gjoksi', 9)], { avoid: ['shoulder'] })
    expect(moves.some((move) => move.joints.includes('shoulder'))).toBe(false)
    expect(pickWarmupMoves([], { avoid: ['knee', 'hip'] }).some((move) => move.joints.some((joint) => joint === 'knee' || joint === 'hip'))).toBe(false)
  })

  it('3 minuta lehtë, pastaj 30 sekonda secila', () => {
    const steps = warmupStepsOf(pickWarmupMoves([]))
    const holds = warmupHolds(steps)
    expect(holds).toEqual([180_000, 30_000, 30_000, 30_000, 30_000, 30_000, 30_000])
    expect(warmupMinutes(6)).toBe(6)
    expect(warmupMinutes(4)).toBe(5)
    let clock = startClock(0, holds)
    expect(clock.holdMs).toBe(180_000)
    clock = advance(clock, holds, 185_000)
    expect(clock).toMatchObject({ index: 1, holdMs: 30_000, heldMs: 180_000 })
    expect(skip(clock, holds, 185_000)).toMatchObject({ index: 2, holdMs: 30_000 })
    expect(advance(clock, holds, 185_000 + 6 * 35_000).done).toBe(true)
  })
})
