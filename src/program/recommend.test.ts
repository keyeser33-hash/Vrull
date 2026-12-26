import { describe, expect, it } from 'vitest'
import { fitDays, LEVELS, nextAfter, nutritionGoal, onlyHomeBelow, recommend, type RecommendInput } from './recommend'
import { PROGRAM_TEMPLATES, templateById, templateSummary, trainsSameMuscles, type TemplateId } from './templates'

// Rekomandimi i programit (V102, hapi 7 i hapave të parë; rregullat e kanavacës së Valës 1 pas V101):
// niveli, vendi, ditët e hapit 2, gjinia dhe qëllimi zgjedhin një shabllon dhe dy alternativa.

const base: RecommendInput = { sex: 'male', level: 'beginner', goal: 'mass', place: 'gym', days: 3 }
const pick = (patch: Partial<RecommendInput>) => recommend({ ...base, ...patch }).id

describe('rekomandimi i programit', () => {
  it('shtëpia: Bazat në shtëpi për çdo nivel dhe gjini', () => {
    for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const sex of ['male', 'female', null] as const) expect(pick({ place: 'home', level, sex, days: 5 })).toBe('home_basics_3')
    }
  })

  it('fillestar në palestër: Full body 3 ditë; grua: Full body me theks te këmbët dhe vithet', () => {
    expect(pick({})).toBe('full_body_3')
    expect(pick({ sex: null })).toBe('full_body_3')
    expect(pick({ sex: 'female' })).toBe('full_body_glutes_3')
    expect(pick({ sex: 'female', days: 5 })).toBe('full_body_glutes_3')
  })

  it('mesatar me 3 ditë: Full body (Push/Pull/Legs mesatar ka vetëm 6 ditë, V101)', () => {
    expect(pick({ level: 'intermediate', days: 3 })).toBe('full_body_3')
    expect(pick({ level: 'intermediate', days: 2, sex: 'female' })).toBe('full_body_glutes_3')
  })

  it('mesatar me 4 ditë: burrë me qëllim masë Shortcut to Size, përndryshe Upper/Lower; grua Upper/Lower me theks poshtë', () => {
    expect(pick({ level: 'intermediate', days: 4 })).toBe('shortcut_to_size')
    expect(pick({ level: 'intermediate', days: 4, goal: 'strength' })).toBe('upper_lower_4')
    expect(pick({ level: 'intermediate', days: 4, goal: 'fat_loss' })).toBe('upper_lower_4')
    expect(pick({ level: 'intermediate', days: 4, sex: null })).toBe('upper_lower_4')
    expect(pick({ level: 'intermediate', days: 4, sex: 'female' })).toBe('upper_lower_glutes_4')
  })

  it('mesatar me 5–7 ditë: Push/Pull/Legs', () => {
    for (const days of [5, 6, 7]) expect(pick({ level: 'intermediate', days })).toBe('ppl_6')
    expect(pick({ level: 'intermediate', days: 6, sex: 'female' })).toBe('ppl_6')
  })

  it('i avancuar: deri 3 ditë Upper/Lower, 4–5 ditë Powerbuilding (grua: Këmbët dhe vithet), 6–7 ditë PPL me periodizim', () => {
    expect(pick({ level: 'advanced', days: 3 })).toBe('upper_lower_4')
    expect(pick({ level: 'advanced', days: 3, sex: 'female' })).toBe('upper_lower_glutes_4')
    expect(pick({ level: 'advanced', days: 4 })).toBe('powerbuilding_5')
    expect(pick({ level: 'advanced', days: 5, sex: 'female' })).toBe('glutes_legs_5')
    expect(pick({ level: 'advanced', days: 6 })).toBe('ppl_periodized_6')
    expect(pick({ level: 'advanced', days: 7, sex: 'female' })).toBe('ppl_periodized_6')
  })

  it('i avancuar me qëllim forcë dhe të paktën 4 ditë: Powerbuilding edhe për gruan dhe me 6 ditë', () => {
    expect(pick({ level: 'advanced', days: 5, sex: 'female', goal: 'strength' })).toBe('powerbuilding_5')
    expect(pick({ level: 'advanced', days: 6, goal: 'strength' })).toBe('powerbuilding_5')
  })

  it('dy alternativa të ndryshme nga rekomandimi, sipas vendit, nivelit, ditëve dhe theksit', () => {
    expect(recommend({ ...base, sex: 'female' })).toEqual({ id: 'full_body_glutes_3', alternatives: ['full_body_3', 'upper_lower_glutes_4'] })
    expect(recommend({ ...base, place: 'home' })).toEqual({ id: 'home_basics_3', alternatives: ['full_body_3', 'full_body_glutes_3'] })
    expect(recommend({ ...base, level: 'advanced', days: 6 }).alternatives).toEqual(['powerbuilding_5', 'ppl_6'])
    for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const days of [1, 2, 3, 4, 5, 6, 7]) {
        for (const sex of ['male', 'female', null] as const) {
          for (const place of ['gym', 'home'] as const) {
            const result = recommend({ ...base, level, days, sex, place })
            expect(new Set([result.id, ...result.alternatives]).size).toBe(3)
          }
        }
      }
    }
  })

  it('pa gjini ndjek programet e balancuara', () => {
    expect(recommend({ ...base, sex: null }).alternatives[0]).toBe('full_body_glutes_3')
    expect(templateById(pick({ level: 'advanced', days: 5, sex: null })).focus).toBe('balanced')
  })
})

describe('programi i vetëm për në shtëpi (V224c)', () => {
  it('është nën nivelin për mesatarët dhe të avancuarit, jo për fillestarët', () => {
    expect(LEVELS.map(onlyHomeBelow)).toEqual([false, true, true])
  })
})

describe('ditët e stërvitjes sipas programit (V102, V103)', () => {
  it('mbeten kur numri përputhet', () => {
    expect(fitDays([1, 2, 4, 5], 4)).toEqual([1, 2, 4, 5])
  })

  it('kur ka më shumë, mbahen ditët e zgjedhura sa më të shpërndara', () => {
    expect(fitDays([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5])
    expect(fitDays([1, 2, 4, 5], 3)).toEqual([1, 2, 5])
  })

  it('java është rrethore, me hapësirën më të madhe, pastaj më të njëtrajtshme, pastaj ditët më të hershme (V224a)', () => {
    expect(fitDays([1, 2, 4, 5], 2)).toEqual([1, 4])
    // E diela dhe e hëna janë rresht: nga e hënë, e mërkurë, e diel merren e mërkurë dhe e diel.
    expect(fitDays([1, 3, 7], 2)).toEqual([3, 7])
    expect(fitDays([1, 2, 3, 6], 3)).toEqual([1, 3, 6])
  })

  it('full body: kur çdo zgjedhje lë dy ditë rresht, merren ditët e modelit (V224a)', () => {
    expect(fitDays([1, 2, 4, 5], 3, true)).toEqual([1, 3, 5])
    expect(fitDays([6, 7], 1, true)).toEqual([6])
    // Kur një zgjedhje ka pushim mes ditëve, mbeten ditët e zgjedhura.
    expect(fitDays([2, 4, 6, 7], 3, true)).toEqual([2, 4, 6])
    // Me numrin e saktë, ditët e zgjedhura nuk preken.
    expect(fitDays([1, 2, 3], 3, true)).toEqual([1, 2, 3])
    // Kur edhe modeli ka ditë rresht (4 ditë), nuk ka ç'fitohet: mbeten ditët e zgjedhura.
    expect(fitDays([1, 2, 3, 4, 5], 4, true)).toEqual([1, 2, 3, 5])
  })

  it('full body njihet nga ditët e shabllonit, jo nga emri i programit', () => {
    expect(['full_body_3', 'full_body_glutes_3', 'home_basics_3', 'upper_lower_4', 'ppl_6', 'shortcut_to_size'].map((id) => trainsSameMuscles(templateById(id as TemplateId)))).toEqual([true, true, true, false, false, false])
  })

  it('kur ka më pak, shtohen ditët e modelit të programit pa hequr të zgjedhurat', () => {
    expect(fitDays([1, 3], 3)).toEqual([1, 3, 5])
    expect(fitDays([2, 4], 4)).toEqual([1, 2, 4, 5])
    expect(fitDays([], 3)).toEqual([1, 3, 5])
    expect(fitDays([7], 6)).toEqual([1, 2, 3, 4, 5, 7])
  })

  it('me më pak ditë se programi: full body nuk merr ditë rresht kur mund të shmangen, për çdo zgjedhje dhe çdo shabllon (V224a)', () => {
    const chosen = Array.from({ length: 127 }, (_, index) => [1, 2, 3, 4, 5, 6, 7].filter((day) => (index + 1) & (1 << (day - 1))))
    const rested = (days: number[]) => days.every((day, index) => (index + 1 < days.length ? days[index + 1] : days[0] + 7) - day > 1)
    const bad: string[] = []
    for (const template of PROGRAM_TEMPLATES) {
      const count = templateSummary(template).days
      const same = trainsSameMuscles(template)
      for (const days of chosen) {
        const fitted = fitDays(days, count, same)
        const at = `${template.id} [${days}] → [${fitted}]`
        if (fitted.length !== count || new Set(fitted).size !== count) bad.push(at)
        // Tri ditë me pushim ekzistojnë gjithnjë (e hënë, e mërkurë, e premte).
        if (same && count === 3 && days.length !== 3 && !rested(fitted)) bad.push(at)
      }
    }
    expect(bad).toEqual([])
    // Kur një ditë tjetër mund të shtohet me pushim, të zgjedhurat mbeten.
    expect(fitDays([1, 4], 3, true)).toEqual([1, 4, 6])
    // Kur çdo shtim lë dy ditë rresht, merren ditët e modelit.
    expect(fitDays([1, 2], 3, true)).toEqual([1, 3, 5])
    expect(fitDays([6, 7], 3, true)).toEqual([1, 3, 5])
  })

  it('çdo shabllon ka 3 deri 6 ditë, sa i mbulon modeli', () => {
    for (const id of ['full_body_3', 'upper_lower_4', 'powerbuilding_5', 'ppl_6'] as const) {
      const { days } = templateSummary(templateById(id))
      expect(fitDays([1], days)).toHaveLength(days)
    }
  })
})

describe('qëllimi i ushqimit nga qëllimi i stërvitjes (V102)', () => {
  it('masë → shtim, humbje yndyre → humbje, forcë dhe formë → mbajtje', () => {
    expect(nutritionGoal('mass')).toBe('gain')
    expect(nutritionGoal('fat_loss')).toBe('lose')
    expect(nutritionGoal('strength')).toBe('maintain')
    expect(nutritionGoal('fitness')).toBe('maintain')
  })
})

describe('programet pas atij që mbaroi (V185)', () => {
  const after = (id: Parameters<typeof nextAfter>[1], patch: Partial<RecommendInput>) => nextAfter({ ...base, ...patch }, id)

  it('kurrë nën nivelin e programit të mbaruar dhe kurrë vetë ai', () => {
    for (const template of PROGRAM_TEMPLATES) {
      for (const sex of ['male', 'female', null] as const) {
        for (const days of [3, 4, 5, 6]) {
          for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
            const ids = after(template.id, { sex, days, level })
            expect(ids).not.toContain(template.id)
            for (const id of ids) expect(LEVELS.indexOf(templateById(id).level)).toBeGreaterThanOrEqual(LEVELS.indexOf(template.level))
          }
        }
      }
    }
  })

  it('i avancuar me 6 ditë: Powerbuilding, jo Push/Pull/Legs mesatar; theksi poshtë vetëm për gratë', () => {
    expect(after('ppl_periodized_6', { level: 'advanced', days: 6 })).toEqual(['powerbuilding_5'])
    expect(after('ppl_periodized_6', { level: 'advanced', days: 6, sex: 'female' })).toEqual(['glutes_legs_5', 'powerbuilding_5'])
  })
})
