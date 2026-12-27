import { describe, expect, it } from 'vitest'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { monthMuscleAverages, muscleWeeks, type MuscleSet, trainedGroups, trainingWeekAverages, type WeekMark, weekMarks, weeksSummary } from './muscle-weeks'

// Setet për muskul ndër javë (V244).

const chest = MUSCLE_GROUPS.find((group) => group.id === 'gjoksi')!
const primary = { bench: ['pectoralis_major_sternocostal'], dips: ['triceps_brachii'] }
const secondary = { dips: ['pectoralis_major_sternocostal'] }
const at = (date: string) => new Date(`${date}T18:00:00`).toISOString()
const sets = (date: string, count: number, more: Partial<MuscleSet> = {}): MuscleSet[] =>
  Array.from({ length: count }, () => ({ exerciseId: 'bench', isWarmup: false, loggedAt: at(date), blockName: 'Faza 1', blockId: 'b1', ...more }))
// E enjte; java e tanishme nis të hënën 21 dhjetor.
const today = '2026-12-24'
const weeks = (list: MuscleSet[], marks?: ReadonlyMap<string, WeekMark>) => muscleWeeks({ sets: list, primary, secondary, group: chest, today, marks })

describe('muscleWeeks', () => {
  it('jep 12 javë nga e hëna, me të tanishmen në fund', () => {
    const result = weeks(sets('2026-12-22', 3))
    expect(result).toHaveLength(12)
    expect(result[0].monday).toBe('2026-10-05')
    expect(result.at(-1)).toMatchObject({ monday: '2026-12-21', sets: 3, current: true })
  })

  it('numëron kryesorin 1 dhe ndihmësin 0,5, pa ngrohjet', () => {
    const result = weeks([...sets('2026-12-14', 2), ...sets('2026-12-14', 3, { exerciseId: 'dips' }), ...sets('2026-12-14', 4, { isWarmup: true })])
    expect(result.at(-2)!.sets).toBe(3.5)
  })

  it('javët para stërvitjes së parë nuk janë javë nën objektiv', () => {
    const result = weeks([...sets('2026-12-02', 12), ...sets('2026-12-08', 4)])
    expect(result.filter((week) => week.beforeStart)).toHaveLength(8)
    // 30 nëntor (12), 7 dhjetor (4), 14 dhjetor (0); java e tanishme nuk gjykohet.
    expect(weeksSummary(result)).toEqual({ below: 2, total: 3 })
  })

  it('javët e shënuara shfaqen por nuk gjykohen', () => {
    const marks = weekMarks([['2026-12-07', 'light'], ['2026-12-14', 'pause']])
    const result = weeks([...sets('2026-12-02', 12), ...sets('2026-12-08', 4)], marks)
    expect(result.at(-3)).toMatchObject({ mark: 'light', sets: 4 })
    expect(weeksSummary(result)).toEqual({ below: 0, total: 1 })
  })

  it('pa shënime parazgjedhja është bosh', () => {
    expect(weekMarks().size).toBe(0)
  })

  it('një stërvitje e lirë pas asaj të programit nuk ia heq javës fazën (V262b)', () => {
    const result = weeks([...sets('2026-12-14', 3, { blockId: 'b2', blockName: 'Faza 2' }), ...sets('2026-12-18', 2, { blockId: undefined, blockName: '' })])
    expect(result.find((week) => week.monday === '2026-12-14')).toMatchObject({ sets: 5, phase: { key: 'b2', name: 'Faza 2' } })
  })

  it('faza e javës është ajo e setit të fundit të saj; java pa stërvitje nuk ka', () => {
    const result = weeks([...sets('2026-12-01', 1), ...sets('2026-12-15', 1, { blockId: 'b2', blockName: 'Faza 2' })])
    expect(result.find((week) => week.monday === '2026-11-30')!.phase).toEqual({ key: 'b1', name: 'Faza 1', template: null })
    expect(result.find((week) => week.monday === '2026-12-07')!.phase).toBeNull()
    expect(result.find((week) => week.monday === '2026-12-14')!.phase!.name).toBe('Faza 2')
  })
})

describe('monthMuscleAverages', () => {
  const december = (list: MuscleSet[], day = '2026-12-27', marks?: ReadonlyMap<string, WeekMark>) =>
    monthMuscleAverages({ sets: list, primary, secondary, groups: MUSCLE_GROUPS, first: '2026-12-01', last: '2026-12-31', today: day, marks })

  it('javët e plota të muajit sipas të enjtes, nga më e madhja; vetëm grupet me sete', () => {
    const list = [...sets('2026-11-30', 10), ...sets('2026-12-07', 5), ...sets('2026-12-07', 4, { exerciseId: 'dips' }), ...sets('2026-12-14', 9)]
    expect(december(list)).toEqual([
      { group: 'gjoksi', sets: 8.7 },
      { group: 'tricepsi', sets: 1.3 },
    ])
  })

  it('java në vazhdim nuk hyn; javët para stërvitjes së parë dhe të shënuarat as', () => {
    const list = [...sets('2026-12-07', 6), ...sets('2026-12-14', 2), ...sets('2026-12-21', 1)]
    expect(december(list)).toEqual([{ group: 'gjoksi', sets: 4 }])
    expect(december(list, '2026-12-27', weekMarks([['2026-12-14', 'pause']]))).toEqual([{ group: 'gjoksi', sets: 6 }])
    expect(december(list, '2026-12-13')).toEqual([])
    expect(december([])).toEqual([])
  })

  it('java me të enjten te muaji tjetër nuk është e këtij', () => {
    expect(monthMuscleAverages({ sets: sets('2026-09-28', 8), primary, secondary, groups: MUSCLE_GROUPS, first: '2026-09-01', last: '2026-09-30', today })).toEqual([])
  })
})

describe('trainingWeekAverages', () => {
  const session = (id: string, week: string, date: string, dayId = 'd1') => ({ id, week, date, dayId })
  const logged = (sessionId: string, count: number) => sets('2026-12-01', count, { sessionId })
  const average = (sessions: ReturnType<typeof session>[], list: MuscleSet[], pending: string[] = [], light: string[] = []) =>
    trainingWeekAverages({ sets: list, sessions, pending: new Set(pending), primary, secondary, groups: MUSCLE_GROUPS, light: new Set(light) })[0]?.sets

  it('ndan me javët e programit, edhe kur ato nisin në mes të javës së kalendarit', () => {
    const sessions = [session('a', 'w1', '2026-12-02'), session('b', 'w1', '2026-12-07', 'd2'), session('c', 'w2', '2026-12-09')]
    expect(average(sessions, [...logged('a', 6), ...logged('b', 4), ...logged('c', 8), ...logged('jashtë', 50)])).toBe(9)
  })

  it('java me stërvitje ende pa bërë del jashtë vetëm kur ka javë të mbyllura', () => {
    const sessions = [session('a', 'w1', '2026-12-02'), session('b', 'w2', '2026-12-09')]
    const list = [...logged('a', 10), ...logged('b', 2)]
    expect(average(sessions, list, ['w2'])).toBe(10)
    expect(average(sessions, list, ['w1', 'w2'])).toBe(6)
    expect(average(sessions, list)).toBe(6)
  })

  it('java e përsëritur numërohet dy herë, ajo me stërvitje të lehtë asnjëherë', () => {
    const sessions = [session('a', 'w1', '2026-12-02'), session('b', 'w1', '2026-12-09')]
    const list = [...logged('a', 10), ...logged('b', 6)]
    expect(average(sessions, list)).toBe(8)
    // Dy stërvitje të së njëjtës javë kalendari: del jashtë vetëm java e programit që ishte e lehtë.
    expect(average([...sessions, session('c', 'w2', '2026-12-11')], [...list, ...logged('c', 3)], [], ['b'])).toBe(3)
  })
})

describe('trainedGroups', () => {
  it('çdo grup me sete në 12 javët e fundit', () => {
    const of = (date: string) => [...trainedGroups({ sets: sets(date, 1), primary, secondary, groups: MUSCLE_GROUPS, today })]
    expect(of('2026-10-05')).toEqual(['gjoksi'])
    expect(of('2026-10-04')).toEqual([])
  })
})
