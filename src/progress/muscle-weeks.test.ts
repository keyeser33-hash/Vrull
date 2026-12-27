import { describe, expect, it } from 'vitest'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { muscleAverages, muscleWeeks, type MuscleSet, type WeekMark, weekMarks, weeksSummary } from './muscle-weeks'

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

  it('faza e javës është ajo e setit të fundit të saj; java pa stërvitje nuk ka', () => {
    const result = weeks([...sets('2026-12-01', 1), ...sets('2026-12-15', 1, { blockId: 'b2', blockName: 'Faza 2' })])
    expect(result.find((week) => week.monday === '2026-11-30')!.phase).toEqual({ key: 'b1', name: 'Faza 1', template: null })
    expect(result.find((week) => week.monday === '2026-12-07')!.phase).toBeNull()
    expect(result.find((week) => week.monday === '2026-12-14')!.phase!.name).toBe('Faza 2')
  })
})

describe('muscleAverages', () => {
  const groups = MUSCLE_GROUPS
  const average = (list: MuscleSet[], from: string, to: string, marks?: ReadonlyMap<string, WeekMark>) => muscleAverages({ sets: list, primary, secondary, groups, from, to, today, marks })

  it('mesatarja javore e periudhës, nga më e madhja; vetëm grupet me sete', () => {
    const list = [...sets('2026-11-30', 10), ...sets('2026-12-07', 5), ...sets('2026-12-07', 4, { exerciseId: 'dips' })]
    expect(average(list, '2026-11-30', '2026-12-13')).toEqual([
      { group: 'gjoksi', sets: 8.5 },
      { group: 'tricepsi', sets: 2 },
    ])
  })

  it('lë jashtë javën e papërfunduar kur ka javë të plota para saj', () => {
    const list = [...sets('2026-12-14', 10), ...sets('2026-12-21', 2)]
    expect(average(list, '2026-12-14', '2026-12-27')).toEqual([{ group: 'gjoksi', sets: 10 }])
    expect(average(list, '2026-12-21', '2026-12-27')).toEqual([{ group: 'gjoksi', sets: 2 }])
  })

  it('nuk i numëron javët para stërvitjes së parë dhe as ato të shënuara', () => {
    const list = [...sets('2026-12-07', 6), ...sets('2026-12-14', 2)]
    expect(average(list, '2026-11-01', '2026-12-20')).toEqual([{ group: 'gjoksi', sets: 4 }])
    expect(average(list, '2026-12-07', '2026-12-20', weekMarks([['2026-12-14', 'pause']]))).toEqual([{ group: 'gjoksi', sets: 6 }])
  })
})
