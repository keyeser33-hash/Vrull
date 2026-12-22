import {
  FAR_WEEKS,
  type GoalWeight,
  goalWeightBlock,
  goalWeightBounds,
  goalWeightFits,
  goalWeightView,
  minGoalKg,
  parseGoalWeight,
  rateForDate,
  suggestedGoalKg,
  weeksToGoal,
} from './goal-weight'

// Pesha e synuar (V189): kufiri nga IMT-ja, javët me ritmin në % të peshës, ritmi për një datë dhe gjendja.
const TODAY = '2026-12-22'
const LOSE: GoalWeight = { kg: 82, startKg: 88, setOn: '2026-12-01' }
const GAIN: GoalWeight = { kg: 92, startKg: 88, setOn: '2026-12-01' }

describe('pesha më e ulët e lejuar (IMT 18,5)', () => {
  it('rrumbullakoset lart në 0,1 kg', () => {
    expect(minGoalKg(185)).toBe(63.4)
    expect(minGoalKg(165)).toBe(50.4)
    // 18,5 × 2² = 74 saktë: pa një shtesë nga pasaktësia e numrave.
    expect(minGoalKg(200)).toBe(74)
  })

  it('nën 18 vjeç dhe nën kufi nuk ka peshë më të ulët; për shtim nuk ka kufi', () => {
    const adult = { goal: 'lose', birthYear: 1996, heightCm: 185, currentKg: 88, today: TODAY } as const
    expect(goalWeightBlock(adult)).toBeNull()
    expect(goalWeightBlock({ ...adult, birthYear: null })).toBeNull()
    expect(goalWeightBlock({ ...adult, birthYear: 2009 })).toBe('underage')
    expect(goalWeightBlock({ ...adult, birthYear: 2008 })).toBeNull()
    expect(goalWeightBlock({ ...adult, currentKg: 62 })).toBe('underweight')
    expect(goalWeightBlock({ ...adult, currentKg: 63.4 })).toBe('underweight')
    expect(goalWeightBlock({ ...adult, goal: 'gain', birthYear: 2009, currentKg: 62 })).toBeNull()
  })

  it('kufijtë e hapëruesit: nën peshën e tanishme për humbje, mbi të për shtim', () => {
    expect(goalWeightBounds('lose', 88.03, 185)).toEqual({ min: 63.4, max: 87.9 })
    expect(goalWeightBounds('gain', 88.03, 185)).toEqual({ min: 88.2, max: 300 })
    expect(goalWeightBounds('gain', 88, 185).min).toBe(88.1)
  })
})

describe('javët deri te pesha', () => {
  it('ritmi është % e peshës së çastit, në të dyja drejtimet', () => {
    expect(weeksToGoal(88, 82, -0.5)).toBeCloseTo(14.09, 2)
    expect(weeksToGoal(88, 92, 0.25)).toBeCloseTo(17.8, 1)
  })

  it('pa datë kur ritmi është zero ose shkon nga ana tjetër', () => {
    expect(weeksToGoal(88, 82, 0)).toBeNull()
    expect(weeksToGoal(88, 82, 0.2)).toBeNull()
    expect(weeksToGoal(88, 92, -0.5)).toBeNull()
  })
})

describe('ritmi për një datë', () => {
  const input = { goal: 'lose', currentKg: 88, goalKg: 82, today: TODAY, effectivePct: (pct: number) => -pct } as const

  it('zgjedh hapin 0,05 që i afrohet më shumë dhe kthen datën që del vërtet', () => {
    // 88 → 82 në 10 javë kërkon 0,70% në javë.
    const fit = rateForDate({ ...input, date: '2027-03-02' })
    expect(fit).toEqual({ ratePct: 0.7, date: '2027-03-02', limit: null })
    const between = rateForDate({ ...input, date: '2027-03-04' })!
    expect(between.ratePct).toBe(0.7)
    expect(between.date).toBe('2027-03-02')
  })

  it('një datë shumë e afërt: ritmi më i shpejtë dhe data më e afërt e mundshme', () => {
    // Me 1% në javë: 7,03 javë = 49 ditë.
    expect(rateForDate({ ...input, date: '2027-01-10' })).toEqual({ ratePct: 1, date: '2027-02-09', limit: 'soonest' })
  })

  it('një datë shumë e largët: ritmi më i ngadaltë arrin më herët', () => {
    expect(rateForDate({ ...input, goalKg: 86, date: '2027-12-01' })).toMatchObject({ ratePct: 0.25, limit: 'latest' })
  })

  it('dyshemeja e kalorive e shtyn datën dhe merret ritmi më i vogël që jep të njëjtën datë', () => {
    // Nga 0,6% e lart kaloritë janë te dyshemeja: ritmi i vërtetë mbetet 0,58%.
    const floored = rateForDate({ ...input, date: '2027-02-09', effectivePct: (pct) => -Math.min(pct, 0.58) })!
    expect(floored).toMatchObject({ ratePct: 0.6, limit: 'soonest' })
    expect(floored.date).toBe('2027-03-17')
  })

  it('shtimi përdor kufijtë e vet, deri në 0,5%', () => {
    expect(rateForDate({ goal: 'gain', currentKg: 88, goalKg: 92, today: TODAY, date: '2027-01-10', effectivePct: (pct) => pct })).toMatchObject({ ratePct: 0.5, limit: 'soonest' })
  })

  it('pa asnjë ritëm që çon atje: null', () => {
    expect(rateForDate({ ...input, date: '2027-03-02', effectivePct: () => 0.1 })).toBeNull()
  })
})

describe('gjendja', () => {
  const input = {
    goalWeight: LOSE,
    goal: 'lose',
    jim: false,
    birthYear: null,
    heightCm: 185,
    now: { kg: 86.3, date: '2026-12-20', weighIns: 4 },
    effectiveRatePct: -0.5,
    today: TODAY,
  } as const

  it('përpara: sa mbeten dhe data nga ritmi i vërtetë', () => {
    // ln(82 ÷ 86,3) ÷ ln(0,995) = 10,2 javë = 71 ditë.
    expect(goalWeightView(input)).toEqual({ state: 'ahead', kg: 82, currentKg: 86.3, remainingKg: 4.3, date: '2027-03-03' })
    expect(goalWeightView({ ...input, goalWeight: GAIN, goal: 'gain', effectiveRatePct: 0.25 })).toMatchObject({ state: 'ahead', remainingKg: 5.7 })
  })

  it('pa peshë të synuar: null', () => {
    expect(goalWeightView({ ...input, goalWeight: null })).toBeNull()
  })

  it('e arritur vetëm me tri peshime në 7 ditë', () => {
    const past = { kg: 81.9, date: '2026-12-21', weighIns: 3 }
    expect(goalWeightView({ ...input, now: past })).toMatchObject({ state: 'reached', remainingKg: 0, date: null })
    // Dy peshime: mesatarja është aty, por pret konfirmimin; pa datë.
    expect(goalWeightView({ ...input, now: { ...past, weighIns: 2 } })).toMatchObject({ state: 'ahead', remainingKg: 0, date: null })
    expect(goalWeightView({ ...input, goalWeight: GAIN, goal: 'gain', now: { kg: 92, date: '2026-12-21', weighIns: 3 } })).toMatchObject({ state: 'reached' })
  })

  it('joaktive kur bie ndesh me qëllimin, me mirëmbajtje dhe me "Plani i Jimit"', () => {
    for (const change of [{ goal: 'gain' }, { goal: 'maintain' }, { goal: null }, { jim: true }, { goalWeight: GAIN }] as const) {
      expect(goalWeightView({ ...input, ...change })).toMatchObject({ state: 'inactive', date: null })
    }
  })

  it('joaktive nën kufirin e gjatësisë dhe për humbje nën 18 vjeç', () => {
    expect(goalWeightView({ ...input, heightCm: 215 })).toMatchObject({ state: 'inactive' })
    expect(goalWeightView({ ...input, birthYear: 2010 })).toMatchObject({ state: 'inactive' })
    expect(goalWeightView({ ...input, birthYear: 2010, goalWeight: GAIN, goal: 'gain', effectiveRatePct: 0.25 })).toMatchObject({ state: 'ahead' })
  })

  it('pa peshim në 14 ditë: pa datë', () => {
    expect(goalWeightView({ ...input, now: { ...input.now, date: '2026-12-09' } })).toMatchObject({ state: 'ahead' })
    expect(goalWeightView({ ...input, now: { ...input.now, date: '2026-12-08' } })).toMatchObject({ state: 'stale', date: null })
    expect(goalWeightView({ ...input, now: null })).toEqual({ state: 'stale', kg: 82, currentKg: null, remainingKg: null, date: null })
  })

  it('mbi 52 javë: pesha pa datë', () => {
    const slow = goalWeightView({ ...input, goalWeight: { ...LOSE, kg: 70 }, effectiveRatePct: -0.25 })
    expect(slow).toMatchObject({ state: 'far', remainingKg: 16.3, date: null })
    expect(weeksToGoal(86.3, 70, -0.25)).toBeGreaterThan(FAR_WEEKS)
  })

  it('kur objektivat nuk çojnë atje (dyshemeja mbi mirëmbajtjen): përpara, por pa datë', () => {
    expect(goalWeightView({ ...input, effectiveRatePct: 0.1 })).toMatchObject({ state: 'ahead', remainingKg: 4.3, date: null })
    expect(goalWeightView({ ...input, effectiveRatePct: null })).toMatchObject({ state: 'ahead', date: null })
  })
})

describe('përputhja me qëllimin dhe leximi', () => {
  it('drejtimi vjen nga pesha e nisjes', () => {
    expect(goalWeightFits('lose', LOSE)).toBe(true)
    expect(goalWeightFits('gain', LOSE)).toBe(false)
    expect(goalWeightFits('maintain', LOSE)).toBe(false)
    expect(goalWeightFits(null, LOSE)).toBe(false)
    expect(goalWeightFits('gain', GAIN)).toBe(true)
    expect(goalWeightFits('lose', null)).toBe(false)
  })

  it('lexon vetëm një vlerë të plotë; çdo gjë tjetër është pa peshë të synuar', () => {
    expect(parseGoalWeight({ kg: 82, startKg: 88, setOn: '2026-12-01', tjeter: 1 })).toEqual(LOSE)
    for (const raw of [null, undefined, 82, 'x', [], {}, { kg: 82 }, { kg: 'shumë', startKg: 88, setOn: '2026-12-01' }, { kg: 5, startKg: 88, setOn: '2026-12-01' }, { kg: 82, startKg: 88, setOn: 'dje' }]) {
      expect(parseGoalWeight(raw)).toBeNull()
    }
  })
})

describe('pesha që propozon fleta', () => {
  it('rreth 12 javë me ritmin e tanishëm, në hapa 0,5 dhe brenda kufijve', () => {
    expect(suggestedGoalKg('lose', 88, 185, -0.5)).toBe(83)
    expect(suggestedGoalKg('gain', 88, 185, 0.25)).toBe(90.5)
    expect(suggestedGoalKg('lose', 64, 185, -0.5)).toBe(63.4)
    // Pa ritëm që çon atje: hapi i parë pranë peshës së tanishme.
    expect(suggestedGoalKg('lose', 88, 185, 0.1)).toBe(87.5)
  })
})
