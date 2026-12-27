import { describe, expect, it } from 'vitest'
import { warmupDue, warmupSets } from './warmup'

// Ngrohja (V156): 40 % × 8, 60 % × 5, 80 % × 3 e peshës së punës, poshtë te hapi; te shufra asnjë set
// nën shufrën bosh, në vend të tyre "Shufra bosh × 10" një herë, dhe disqet për anë.

const down = (step: number) => (kg: number) => Math.floor(kg / step + 1e-9) * step

describe('warmupSets', () => {
  it('jep tre setet me përqindjet dhe përsëritjet, poshtë te hapi i shufrës, me disqet për anë', () => {
    expect(warmupSets({ workKg: 100, round: down(2.5), barKg: 20 })).toEqual([
      { percent: 40, weightKg: 40, reps: 8, plates: [10] },
      { percent: 60, weightKg: 60, reps: 5, plates: [20] },
      { percent: 80, weightKg: 80, reps: 3, plates: [25, 5] },
    ])
  })

  it('rrumbullakos poshtë, kurrë lart', () => {
    // 62,5 × 0,4 = 25 · × 0,6 = 37,5 · × 0,8 = 50
    expect(warmupSets({ workKg: 62.5, round: down(2.5), barKg: 20 }).map((set) => set.weightKg)).toEqual([25, 37.5, 50])
    // 67,5 × 0,4 = 27 → 25 · × 0,6 = 40,5 → 40 · × 0,8 = 54 → 52,5
    expect(warmupSets({ workKg: 67.5, round: down(2.5), barKg: 20 }).map((set) => set.weightKg)).toEqual([25, 40, 52.5])
  })

  it('zë vendin e seteve nën shufrën bosh me një "Shufra bosh × 10"', () => {
    // 45 × 0,4 = 18 → nën 20 · × 0,6 = 27 → 25 · × 0,8 = 36 → 35
    expect(warmupSets({ workKg: 45, round: down(2.5), barKg: 20 })).toEqual([
      { percent: null, weightKg: 20, reps: 10, plates: [] },
      { percent: 60, weightKg: 25, reps: 5, plates: [2.5] },
      { percent: 80, weightKg: 35, reps: 3, plates: [5, 2.5] },
    ])
  })

  it('bashkon në një shufër bosh disa sete që bien nën të, dhe shufrën e barabartë', () => {
    // 30 × 0,4 = 12 · × 0,6 = 18 → të dy nën 20 · × 0,8 = 24 → 22,5
    expect(warmupSets({ workKg: 30, round: down(2.5), barKg: 20 })).toEqual([
      { percent: null, weightKg: 20, reps: 10, plates: [] },
      { percent: 80, weightKg: 22.5, reps: 3, plates: [1.25] },
    ])
    // 50 × 0,4 = 20, sa shufra: shufra bosh × 10
    expect(warmupSets({ workKg: 50, round: down(2.5), barKg: 20 })[0]).toEqual({ percent: null, weightKg: 20, reps: 10, plates: [] })
  })

  it('ndjek shufrën e ushtrimit', () => {
    // 40 × 0,4 = 16 → 15, sa shufra 15 kg · × 0,6 = 24 → 22,5 · × 0,8 = 32 → 30
    expect(warmupSets({ workKg: 40, round: down(2.5), barKg: 15 })).toEqual([
      { percent: null, weightKg: 15, reps: 10, plates: [] },
      { percent: 60, weightKg: 22.5, reps: 5, plates: [2.5, 1.25] },
      { percent: 80, weightKg: 30, reps: 3, plates: [5, 2.5] },
    ])
  })

  it('pa shufër (0 kg) nuk ka shufër bosh, por ka disqet e gjithë peshës', () => {
    expect(warmupSets({ workKg: 50, round: down(2.5), barKg: 0 })).toEqual([
      { percent: 40, weightKg: 20, reps: 8, plates: [10] },
      { percent: 60, weightKg: 30, reps: 5, plates: [15] },
      { percent: 80, weightKg: 40, reps: 3, plates: [20] },
    ])
  })

  it('pa shufër (dumbbell, makineri) nuk tregon disqe', () => {
    expect(warmupSets({ workKg: 32, round: down(2) })).toEqual([
      { percent: 40, weightKg: 12, reps: 8, plates: null },
      { percent: 60, weightKg: 18, reps: 5, plates: null },
      { percent: 80, weightKg: 24, reps: 3, plates: null },
    ])
  })

  it('heq setin që hapi i madh e bën të njëjtë me të mëparshmin', () => {
    // 35 × 0,4 = 14 → 10 · × 0,6 = 21 → 20 · × 0,8 = 28 → 20: i njëjtë me setin e dytë
    expect(warmupSets({ workKg: 35, round: down(10) })).toEqual([
      { percent: 40, weightKg: 10, reps: 8, plates: null },
      { percent: 60, weightKg: 20, reps: 5, plates: null },
    ])
  })

  it('nuk jep ngrohje nën 30 kg ose me një peshë që s’është numër', () => {
    expect(warmupSets({ workKg: 27.5, round: down(2.5), barKg: 20 })).toEqual([])
    expect(warmupSets({ workKg: 0, round: down(2.5) })).toEqual([])
    expect(warmupSets({ workKg: Number.NaN, round: down(2.5) })).toEqual([])
  })

  it('çdo set i ngrohjes është më i lehtë se pesha e punës', () => {
    for (let workKg = 30; workKg <= 200; workKg += 2.5) {
      for (const set of warmupSets({ workKg, round: down(2.5), barKg: 20 })) expect(set.weightKg).toBeLessThan(workKg)
    }
  })
})

describe('warmupDue', () => {
  const heavy = { weightKg: 60, tracking: 'weight_reps' as const }

  it('del para setit të parë të ushtrimit të parë me peshë pune nga 30 kg', () => {
    expect(warmupDue({ tracking: 'weight_reps', workKg: 30, doneInSlot: 0, saved: [] })).toBe('first')
    expect(warmupDue({ tracking: 'weight_reps', workKg: 60, doneInSlot: 0, saved: [{ weightKg: 12, tracking: 'weight_reps' }] })).toBe('first')
  })

  it('ikën pasi ruhet seti i parë i punës', () => {
    expect(warmupDue({ tracking: 'weight_reps', workKg: 60, doneInSlot: 1, saved: [heavy] })).toBeNull()
  })

  it('nuk del te ushtrimi i dytë i rëndë i seancës', () => {
    expect(warmupDue({ tracking: 'weight_reps', workKg: 80, doneInSlot: 0, saved: [heavy] })).toBeNull()
  })

  it('setet e rënda pa peshë pune (pesha e trupit me shtesë, me kohë) nuk e mbyllin ngrohjen', () => {
    expect(warmupDue({ tracking: 'weight_reps', workKg: 60, doneInSlot: 0, saved: [{ weightKg: 40, tracking: 'bodyweight_reps' }, { weightKg: null, tracking: 'timed' }] })).toBe('first')
  })

  it('nuk del nën 30 kg, pa peshë, ose te ushtrimet pa peshë', () => {
    expect(warmupDue({ tracking: 'weight_reps', workKg: 27.5, doneInSlot: 0, saved: [] })).toBeNull()
    expect(warmupDue({ tracking: 'weight_reps', workKg: 0, doneInSlot: 0, saved: [] })).toBeNull()
    expect(warmupDue({ tracking: 'bodyweight_reps', workKg: 40, doneInSlot: 0, saved: [] })).toBeNull()
    expect(warmupDue({ tracking: 'timed', workKg: 40, doneInSlot: 0, saved: [] })).toBeNull()
  })
})

describe('ngrohja e muskulit të ftohtë (V245)', () => {
  const bench = { name: 'Bench Press', primary: ['pectoralis_major_sternocostal'], secondary: ['deltoid_anterior', 'triceps_brachii'] }
  const row = { name: 'Seated Cable Row', primary: ['latissimus_dorsi'], secondary: ['biceps_brachii'] }
  const closeGrip = { name: 'Close-Grip Bench Press', primary: ['triceps_brachii'], secondary: ['pectoralis_major_sternocostal'] }
  const squat = { name: 'Squat', primary: ['rectus_femoris'], secondary: ['biceps_femoris'] }
  const curl = { name: 'Barbell Curl', primary: ['biceps_brachii'], secondary: ['brachioradialis'] }
  const raise = { name: 'Dumbbell Lateral Raise', primary: ['deltoid_lateral'], secondary: ['trapezius'] }
  const shrugRow = { name: 'Upright Row', primary: ['trapezius'], secondary: [] }
  const done = (exercise: typeof bench, weightKg: number | null = 60, tracking: 'weight_reps' | 'bodyweight_reps' = 'weight_reps') => ({ weightKg, tracking, exercise })
  const due = (exercise: typeof bench, saved: ReturnType<typeof done>[], extra: Partial<Parameters<typeof warmupDue>[0]> = {}) =>
    warmupDue({ tracking: 'weight_reps', workKg: 60, doneInSlot: 0, saved, exercise, ...extra })

  it('ushtrimi i përbërë më vonë me muskul që s’ka punuar merr dy sete; me muskul të ngrohtë asnjë', () => {
    expect(due(squat, [done(bench)])).toBe('cold')
    expect(due(row, [done(bench)])).toBe('cold')
    expect(due(bench, [done(bench)])).toBeNull()
  })

  it('ndihmësi i një lëvizjeje të përbërë vlen si i ngrohur (tricepsi pas bench-it)', () => {
    expect(due(closeGrip, [done(bench)])).toBeNull()
  })

  it('ndihmësi i një izolimi nuk ngroh', () => {
    expect(due(shrugRow, [done(raise)])).toBe('cold')
  })

  it('izolimet nuk marrin ngrohje', () => {
    expect(due(curl, [done(bench)])).toBeNull()
    expect(due(raise, [done(squat)])).toBeNull()
  })

  it('çdo set pune i seancës ngroh, edhe i lehtë ose me peshën e trupit', () => {
    expect(due(row, [done(bench), done(row, 20)])).toBeNull()
    expect(due(row, [done(bench), done({ ...row, name: 'Pullups' }, null, 'bodyweight_reps')])).toBeNull()
  })

  it('mes një superset-i të nisur nuk del; pas setit të parë të slotit dhe nën 30 kg as', () => {
    expect(due(row, [done(bench)], { groupStarted: true })).toBeNull()
    expect(due(row, [done(bench)], { doneInSlot: 1 })).toBeNull()
    expect(due(row, [done(bench)], { workKg: 25 })).toBeNull()
  })

  it('dy setet janë 60 % dhe 80 %', () => {
    expect(warmupSets({ workKg: 100, round: down(2.5), barKg: 20, kind: 'cold' }).map((set) => [set.percent, set.weightKg, set.reps])).toEqual([
      [60, 60, 5],
      [80, 80, 3],
    ])
  })
})
