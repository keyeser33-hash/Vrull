import { describe, expect, it } from 'vitest'
import { adjustedTargets, calculateTargets, correctionRoom, MIN_CARBS_G, navyBodyFat, type ProfileInput, withAdjustment } from './calculator'

// Kalkulatori i objektivave (SPEC Shtojca C, V32, V2-E2-02).
const owner: ProfileInput = {
  sex: 'male',
  birthYear: null,
  heightCm: 185,
  weightKg: 88,
  activity: 'sedentary',
  sessionsPerWeek: 4,
  goal: 'gain',
  today: '2026-11-08',
}

describe('calculateTargets', () => {
  it('jep shembullin e Shtojcës C për përdoruesin', () => {
    const result = calculateTargets(owner)
    expect(result.formula).toBe('mifflin')
    expect(result.age).toBe(30)
    expect(result.rest).toEqual({ kcal: 2630, proteinG: 176, carbsG: 304, fatG: 79 })
    expect(result.training).toEqual({ kcal: 2930, proteinG: 176, carbsG: 379, fatG: 79 })
  })

  it('i jep rreshtat e "Si u llogarit" që mblidhen saktë', () => {
    expect(calculateTargets(owner).breakdown).toEqual({
      bmr: 1890,
      maintenanceRest: 2460,
      adjustment: 170,
      rest: 2630,
      trainingExtra: 300,
      training: 2930,
    })
  })

  it('aktiviteti ndryshon mirëmbajtjen', () => {
    const light = calculateTargets({ ...owner, activity: 'light' })
    expect(light.rest.kcal).toBe(2820)
    expect(light.training.kcal).toBe(3120)
    expect(calculateTargets({ ...owner, activity: 'standing' }).rest.kcal).toBeGreaterThan(light.rest.kcal)
    expect(calculateTargets({ ...owner, activity: 'physical' }).rest.kcal).toBeGreaterThan(
      calculateTargets({ ...owner, activity: 'standing' }).rest.kcal,
    )
  })

  it('mosha vjen nga viti i lindjes, 30 kur mungon', () => {
    const born1990 = calculateTargets({ ...owner, birthYear: 1990 })
    expect(born1990.age).toBe(36)
    expect(born1990.bmrKcal).toBeCloseTo(calculateTargets(owner).bmrKcal - 30, 5)
  })

  it('gruaja ka −161 te Mifflin-St Jeor', () => {
    const woman = calculateTargets({ ...owner, sex: 'female', heightCm: 165, weightKg: 60 })
    expect(woman.bmrKcal).toBeCloseTo(600 + 1031.25 - 150 - 161, 5)
  })

  it('me yndyrën përdor Cunningham nga masa pa yndyrë', () => {
    const lean = calculateTargets({ ...owner, bodyFatPct: 20 })
    expect(lean.formula).toBe('cunningham')
    expect(lean.bmrKcal).toBeCloseTo(500 + 22 * 70.4, 5)
    expect(lean.rest.kcal).toBe(2840)
    expect(lean.training.kcal).toBe(3140)
  })

  it('mirëmbajtja e njohur zëvendëson vlerësimin', () => {
    const known = calculateTargets({ ...owner, knownMaintenanceKcal: 2900 })
    expect(known.formula).toBe('known')
    expect(known.breakdown.maintenanceRest).toBe(2900)
    expect(known.rest.kcal).toBe(3080)
    expect(known.training.kcal).toBe(3380)
  })

  it('mirëmbajtja nuk ka tepricë', () => {
    const maintain = calculateTargets({ ...owner, goal: 'maintain' })
    expect(maintain.adjustmentKcal).toBe(0)
    expect(maintain.rest.kcal).toBe(2460)
  })

  it('humbja: −0,5% në javë dhe 2,2 g/kg proteinë si parazgjedhje', () => {
    const lose = calculateTargets({ ...owner, goal: 'lose' })
    expect(lose.ratePctPerWeek).toBe(0.5)
    expect(lose.adjustmentKcal).toBeCloseTo(-484, 5)
    expect(lose.rest.kcal).toBe(1970)
    expect(lose.rest.proteinG).toBe(194)
  })

  it('ritmi, proteina dhe yndyra mbahen brenda kufijve', () => {
    const fast = calculateTargets({ ...owner, ratePctPerWeek: 1, proteinGPerKg: 3, fatGPerKg: 0.2 })
    expect(fast.ratePctPerWeek).toBe(0.5)
    expect(fast.proteinGPerKg).toBe(2.4)
    expect(fast.fatGPerKg).toBe(0.6)
    expect(calculateTargets({ ...owner, goal: 'lose', ratePctPerWeek: 2 }).ratePctPerWeek).toBe(1)
    expect(calculateTargets({ ...owner, goal: 'gain', ratePctPerWeek: 0.01 }).ratePctPerWeek).toBe(0.1)
  })

  it('yndyra nuk bie nën 20% të kalorive', () => {
    const result = calculateTargets({ ...owner, fatGPerKg: 0.6 })
    expect(result.training.fatG * 9).toBeGreaterThanOrEqual(result.training.kcal * 0.2 - 9)
    expect(result.rest.fatG).toBe(result.training.fatG)
  })

  it('kaloritë nuk bien nën kufirin e gjinisë dhe nën BMR-në', () => {
    const small = calculateTargets({
      ...owner,
      sex: 'female',
      heightCm: 150,
      weightKg: 45,
      activity: 'sedentary',
      goal: 'lose',
      ratePctPerWeek: 1,
    })
    expect(small.rest.kcal).toBeGreaterThanOrEqual(1200)
    expect(small.rest.kcal).toBeGreaterThanOrEqual(Math.round(small.bmrKcal / 10) * 10)
    expect(small.limits).toContain('kcal_floor')
  })

  it('karbohidratet nuk bien nën 50 g', () => {
    const result = calculateTargets({
      ...owner,
      goal: 'lose',
      ratePctPerWeek: 1,
      proteinGPerKg: 2.4,
      fatGPerKg: 1.2,
      activity: 'sedentary',
      weightKg: 140,
      heightCm: 160,
    })
    expect(result.rest.carbsG).toBeGreaterThanOrEqual(50)
    expect(result.limits).toContain('carbs_floor')
    expect(result.rest.kcal).toBe(Math.round((result.rest.proteinG * 4 + result.rest.fatG * 9 + result.rest.carbsG * 4) / 10) * 10)
  })

  it('mesatarja javore ndjek seancat në javë', () => {
    const result = calculateTargets(owner)
    expect(result.averageKcal).toBeCloseTo((2630 * 3 + 2930 * 4) / 7, 5)
    expect(calculateTargets({ ...owner, sessionsPerWeek: 0 }).averageKcal).toBe(2630)
  })
})

describe('korrigjimi javor (V33)', () => {
  const day = { kcal: 2630, proteinG: 176, carbsG: 300, fatG: 79 }

  it('kaloritë shkojnë te karbohidratet, kcal ÷ 4', () => {
    expect(withAdjustment(day, 90)).toEqual({ kcal: 2720, proteinG: 176, carbsG: 323, fatG: 79 })
    expect(withAdjustment(day, -150)).toEqual({ kcal: 2480, proteinG: 176, carbsG: 263, fatG: 79 })
    expect(withAdjustment(day, 0)).toBe(day)
  })

  it('karbohidratet nuk bien nën 50 g: kaloritë ulen vetëm deri atje', () => {
    const low = { ...day, kcal: 1800, carbsG: 70 }
    expect(withAdjustment(low, -150)).toEqual({ kcal: 1720, proteinG: 176, carbsG: MIN_CARBS_G, fatG: 79 })
  })

  it('zbërthimi ndjek ditët e korrigjuara', () => {
    const result = calculateTargets(owner)
    const adjusted = adjustedTargets(result, 90)
    expect([adjusted.rest.kcal, adjusted.training.kcal]).toEqual([result.rest.kcal + 90, result.training.kcal + 90])
    expect([adjusted.breakdown.rest, adjusted.breakdown.training]).toEqual([result.breakdown.rest + 90, result.breakdown.training + 90])
  })
})

// Dyshemeja vlen kudo (V190): mungesa e vërtetë e objektivave dhe korrigjimet që nuk e kalojnë kufirin.
describe('dyshemeja (V190)', () => {
  // Grua, 150 cm, 45 kg, ulur, humbje 1%: BMR 1 076,5, mirëmbajtja 1 399 në pushim dhe 1 552 në stërvitje.
  const floored: ProfileInput = { ...owner, sex: 'female', heightCm: 150, weightKg: 45, goal: 'lose', ratePctPerWeek: 1 }
  // Grua, 165 cm, 60 kg, ulur, humbje 0,5%: pushimi 1 390, BMR-ja 1 320.
  const woman: ProfileInput = { ...owner, sex: 'female', heightCm: 165, weightKg: 60, goal: 'lose' }

  it('pa kufij, mungesa dhe ritmi i vërtetë janë ata të kërkuarit, me shenjë', () => {
    const gain = calculateTargets(owner)
    expect(gain.effectiveAdjustmentKcal).toBeCloseTo(176, 5)
    expect(gain.effectiveRatePct).toBeCloseTo(0.25, 5)
    const lose = calculateTargets({ ...owner, goal: 'lose' })
    expect(lose.limits).toEqual([])
    expect(lose.effectiveAdjustmentKcal).toBeCloseTo(-484, 5)
    expect(lose.effectiveRatePct).toBeCloseTo(-0.5, 5)
    const maintain = calculateTargets({ ...owner, goal: 'maintain' })
    expect([maintain.effectiveAdjustmentKcal, maintain.effectiveRatePct]).toEqual([0, 0])
  })

  it('te dyshemeja mungesa është ajo që mbetet, jo ajo e kërkuara', () => {
    const result = calculateTargets(floored)
    expect([result.rest.kcal, result.training.kcal, result.floorKcal]).toEqual([1200, 1200, 1200])
    expect(result.ratePctPerWeek).toBe(1)
    const maintenance = 1399.45 + (4 * 3.4 * 45) / 7
    expect(result.effectiveAdjustmentKcal).toBeCloseTo(1200 - maintenance, 5)
    expect(result.effectiveRatePct).toBeCloseTo((((1200 - maintenance) * 7) / 7700 / 45) * 100, 5)
  })

  it('kufiri i karbohidrateve e ngadalëson njësoj', () => {
    const result = calculateTargets({ ...owner, goal: 'lose', ratePctPerWeek: 1, proteinGPerKg: 2.4, fatGPerKg: 1.2, weightKg: 140, heightCm: 160 })
    expect(result.limits).toContain('carbs_floor')
    expect(result.effectiveRatePct).toBeGreaterThan(-1)
    expect(result.effectiveRatePct).toBeLessThan(0)
  })

  it('korrigjimi nuk e ul ditën nën dyshemenë; pa dyshemenë mbetet si më parë', () => {
    const day = { kcal: 1390, proteinG: 132, carbsG: 94, fatG: 54 }
    expect(withAdjustment(day, -150, 1320)).toEqual({ ...day, kcal: 1320, carbsG: 77 })
    expect(withAdjustment({ ...day, kcal: 1320 }, -150, 1320)).toEqual({ ...day, kcal: 1320 })
    expect(withAdjustment(day, 60, 1320).kcal).toBe(1450)
    expect(withAdjustment(day, -150).kcal).toBe(1240)
  })

  it('edhe kur mblidhen, korrigjimet ndalen te BMR-ja dhe rreshtat mblidhen saktë', () => {
    const result = calculateTargets(woman)
    expect([result.rest.kcal, result.floorKcal]).toEqual([1390, 1320])
    const adjusted = adjustedTargets(result, -300)
    expect([adjusted.rest.kcal, adjusted.training.kcal]).toEqual([1320, 1320])
    expect(adjusted.limits).toContain('kcal_floor')
    expect(adjusted.averageKcal).toBe(1320)
    expect(adjusted.breakdown.rest + adjusted.breakdown.trainingExtra).toBe(adjusted.breakdown.training)
    // Mirëmbajtja e korrigjuar është 300 kcal më e ulët, ndaj mungesa e vërtetë është ajo që mbetet
    // deri te 1 320 (objektivat rrumbullakohen në 10 kcal).
    const maintenance = 1320.25 * 1.3 + (4 * 3.4 * 60) / 7 - 300
    expect(Math.abs(adjusted.effectiveAdjustmentKcal - (1320 - maintenance))).toBeLessThan(5)
  })

  it('një korrigjim brenda kufirit nuk e ndryshon ritmin: ndreq mirëmbajtjen, jo mungesën', () => {
    const result = calculateTargets(owner)
    const adjusted = adjustedTargets(result, -150)
    expect(adjusted.effectiveAdjustmentKcal).toBeCloseTo(result.effectiveAdjustmentKcal, 5)
    expect(adjusted.effectiveRatePct).toBeCloseTo(0.25, 5)
    expect(adjusted.averageKcal).toBeCloseTo(result.averageKcal - 150, 5)
  })

  it('sa mund të hiqet nga të dyja ditët, në hapa 10', () => {
    expect(correctionRoom(calculateTargets(floored))).toBe(0)
    expect(correctionRoom(calculateTargets(woman))).toBe(70)
    expect(correctionRoom(adjustedTargets(calculateTargets(woman), -30))).toBe(40)
    expect(correctionRoom(calculateTargets(owner))).toBeGreaterThan(150)
  })
})

describe('navyBodyFat', () => {
  // Koeficientët e Hodgdon dhe Beckett janë për inç: matjet në cm kthehen para formulës.
  const inch = (cm: number) => cm / 2.54

  it('burrat: nga qafa dhe beli', () => {
    const pct = navyBodyFat({ sex: 'male', heightCm: 185, neckCm: 40, waistCm: 85 })!
    expect(pct).toBeCloseTo(86.01 * Math.log10(inch(45)) - 70.041 * Math.log10(inch(185)) + 36.76, 5)
    // E njëjta formulë në cm (dendësia e trupit, pastaj Siri) jep të njëjtin numër.
    expect(pct).toBeCloseTo(495 / (1.0324 - 0.19077 * Math.log10(45) + 0.15456 * Math.log10(185)) - 450, 0)
    expect(pct).toBeCloseTo(13.7, 1)
  })

  it('gratë: edhe ijet', () => {
    const pct = navyBodyFat({ sex: 'female', heightCm: 165, neckCm: 32, waistCm: 72, hipCm: 98 })!
    expect(pct).toBeCloseTo(163.205 * Math.log10(inch(72 + 98 - 32)) - 97.684 * Math.log10(inch(165)) - 78.387, 5)
    expect(pct).toBeCloseTo(27.7, 1)
  })

  it('kthen null kur matjet nuk kanë kuptim', () => {
    expect(navyBodyFat({ sex: 'male', heightCm: 185, neckCm: 45, waistCm: 40 })).toBeNull()
    expect(navyBodyFat({ sex: 'female', heightCm: 165, neckCm: 32, waistCm: 72 })).toBeNull()
    expect(navyBodyFat({ sex: 'male', heightCm: 185, neckCm: 30, waistCm: 200 })).toBeNull()
  })
})
