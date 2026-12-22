import type { HistorySet } from '@/program/loads'
import { bodyChange, liftPercent, stageReview, type StageSession } from './stage-review'

// Pasqyra e fazës dhe e programit (V184, V185).

const session = (id: string, date: string, more: Partial<StageSession> = {}): StageSession => ({
  id,
  date,
  status: 'completed',
  startedAt: `${date}T18:00:00.000Z`,
  endedAt: `${date}T19:00:00.000Z`,
  ...more,
})
let count = 0
const set = (sessionId: string, exerciseId: string, weightKg: number | null, reps: number, more: Partial<HistorySet> = {}): HistorySet => ({
  id: `s${++count}`,
  exerciseId,
  sessionId,
  run: 1,
  blockPosition: 0,
  blockName: 'Faza 1',
  blockWeeks: 4,
  week: 1,
  setNumber: 1,
  weightKg,
  reps,
  rir: 0,
  isWarmup: false,
  loggedAt: `2026-12-01T18:00:${String(count % 60).padStart(2, '0')}.000Z`,
  ...more,
})
const names = new Map([
  ['bench', 'Bench Press'],
  ['row', 'Barbell Row'],
  ['calf', 'Standing Calf Raise'],
])

describe('stageReview', () => {
  it('numëron vetëm seancat e mbyllura kundrejt planit, me minutat dhe setet e punës', () => {
    const review = stageReview({
      sessions: [session('b', '2026-12-08'), session('a', '2026-12-01'), session('c', '2026-12-10', { status: 'skipped', endedAt: null })],
      planned: 16,
      sets: [set('a', 'bench', 40, 10, { isWarmup: true }), set('a', 'bench', 60, 10), set('b', 'bench', 60, 11), set('jashtë', 'bench', 80, 10)],
      names,
    })!
    expect(review).toMatchObject({ first: '2026-12-01', last: '2026-12-08', done: 2, planned: 16, minutes: 120, workSets: 2 })
  })

  it('forca: hera e parë kundrejt më të mirës së dy të fundit, jo majës në mes', () => {
    const review = stageReview({
      sessions: ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'].map((date, index) => session(`s${index}`, date)),
      planned: 4,
      sets: [set('s0', 'bench', 60, 10), set('s1', 'bench', 90, 10), set('s2', 'bench', 66, 10), set('s3', 'bench', 63, 10), set('s0', 'row', 60, 10), set('s3', 'row', 57.5, 10)],
      names,
    })!
    expect(review.stronger).toEqual([{ exerciseId: 'bench', name: 'Bench Press', fromKg: 80, toKg: 88, sessions: 4 }])
    expect(liftPercent(review.stronger[0])).toBe(10)
    expect(review.same.map((lift) => lift.name)).toEqual(['Barbell Row'])
    expect(liftPercent(review.same[0])).toBe(-4)
  })

  it('seanca më e lehtë, një ushtrim i bërë një herë dhe setet pa 1RM nuk masin forcën', () => {
    const review = stageReview({
      sessions: [session('a', '2026-12-01'), session('b', '2026-12-08'), session('c', '2026-12-15', { lighter: true })],
      planned: 3,
      sets: [set('a', 'bench', 60, 10), set('b', 'bench', 63, 10), set('c', 'bench', 40, 10), set('a', 'row', 60, 10), set('a', 'calf', 60, 30), set('b', 'calf', 70, 30)],
      names,
    })!
    expect([...review.stronger, ...review.same].map((lift) => [lift.name, lift.toKg])).toEqual([['Bench Press', 84]])
    expect(review.done).toBe(3)
  })

  it('ndarja shkon me përqindjen që shfaqet: +1% nuk del te ato që mbetën në vend', () => {
    // 100 → 100,7 kg: 0,7% shfaqet si +1%.
    const review = stageReview({ sessions: [session('a', '2026-12-01'), session('b', '2026-12-08')], planned: 2, sets: [set('a', 'bench', 75, 10), set('b', 'bench', 75.525, 10)], names })!
    expect(liftPercent(review.stronger[0])).toBe(1)
    expect(review.same).toEqual([])
  })

  it('pa asnjë seancë të mbyllur nuk ka pasqyrë', () => {
    expect(stageReview({ sessions: [session('a', '2026-12-01', { status: 'skipped' })], planned: 4, sets: [], names })).toBeNull()
  })
})

describe('bodyChange', () => {
  const at = (date: string, value: number) => ({ date, value })

  it('merr matjen më të afërt me nisjen dhe të fundit deri në mbyllje', () => {
    const points = [at('2026-10-01', 90), at('2026-11-02', 88), at('2026-11-05', 88.4), at('2026-11-20', 88.9), at('2026-12-01', 89.3), at('2026-12-20', 91)]
    expect(bodyChange(points, '2026-11-03', '2026-12-01')).toEqual({ from: at('2026-11-02', 88), to: at('2026-12-01', 89.3) })
  })

  it('kush pushoi së maturi në mes nuk merr një ndryshim për gjithë periudhën', () => {
    expect(bodyChange([at('2026-09-06', 80), at('2026-09-22', 81)], '2026-09-06', '2026-11-28')).toBeNull()
    expect(bodyChange([at('2026-09-06', 80), at('2026-11-21', 83)], '2026-09-06', '2026-11-28')).toEqual({ from: at('2026-09-06', 80), to: at('2026-11-21', 83) })
  })

  it('pa matje në nisje, ose me dy matje shumë afër, nuk thotë asgjë', () => {
    expect(bodyChange([at('2026-11-20', 88), at('2026-12-01', 89)], '2026-11-03', '2026-12-01')).toBeNull()
    expect(bodyChange([at('2026-11-02', 88), at('2026-11-09', 89)], '2026-11-03', '2026-12-01')).toBeNull()
  })
})
