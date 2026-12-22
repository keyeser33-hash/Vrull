import { isFullDay, weeklyCheck, type WeeklyCheckInput, trendWeight } from './weekly-check'

// Kontrolli javor (V33, V2-E2-04): java e rishikuar 9–15 nëntor 2026, pesha 88 kg, shtim 0,25% në
// javë (synimi +0,22 kg, teprica e planit 176 kcal), objektivat mesatare 2 801 kcal (2 930 × 4 + 2 630 × 3).
const WEEK = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']
const TRAINING = new Set(['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13'])

function input(overrides: { kcal?: (number | null)[]; weights?: { date: string; kg: number }[] } = {}): WeeklyCheckInput {
  const kcal = overrides.kcal ?? [2800, 2800, 2800, 2800, 2800, 2800, null]
  return {
    weekStart: WEEK[0],
    goal: 'gain',
    weights: overrides.weights ?? [
      { date: '2026-11-04', kg: 88 },
      { date: '2026-11-08', kg: 88 },
      { date: '2026-11-15', kg: 88 },
    ],
    days: WEEK.map((date, index) => ({ date, kcal: kcal[index] ?? 0, targetKcal: TRAINING.has(date) ? 2930 : 2630 })),
    averageTargetKcal: (2930 * 4 + 2630 * 3) / 7,
    plannedAdjustmentKcal: 176,
    plannedChangeKg: 0.22,
  }
}

describe('pesha trend', () => {
  it('mesatarja e peshave të 7 ditëve deri te data', () => {
    const weights = [
      { date: '2026-11-01', kg: 90 },
      { date: '2026-11-10', kg: 88 },
      { date: '2026-11-14', kg: 88.6 },
    ]
    expect(trendWeight(weights, '2026-11-15')).toBeCloseTo(88.3)
    expect(trendWeight(weights, '2026-11-09')).toBeNull()
  })
})

describe('kontrolli javor', () => {
  it('pesha nuk lëvizi me 2 800 kcal: shto 90 kcal (bordi)', () => {
    expect(weeklyCheck(input())).toMatchObject({ kind: 'proposal', changeKg: 0, loggedDays: 6, averageKcal: 2800, maintenanceKcal: 2800, kcal: 90, trendKg: 88 })
  })

  it('shtim i ngadaltë: +kcal', () => {
    const result = weeklyCheck(input({ weights: [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 88.05 }] }))
    expect(result).toMatchObject({ kind: 'proposal', changeKg: 0.05 })
    expect(result.kind === 'proposal' && result.kcal).toBe(70)
  })

  it('shtim i shpejtë: −kcal, të shumtën 150', () => {
    const result = weeklyCheck(input({ kcal: [2900, 2900, 2900, 2900, 2900, 2900, 2900], weights: [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 88.9 }] }))
    // Mirëmbajtja 2 900 − 0,9 × 800 = 2 180; e planit 2 625; gjysma e diferencës −222 → −150.
    expect(result).toMatchObject({ kind: 'proposal', maintenanceKcal: 2180, kcal: -150 })
  })

  it('në ritëm: pa korrigjim', () => {
    const average = (2930 * 4 + 2630 * 3) / 7
    const result = weeklyCheck(input({ kcal: Array(7).fill(average), weights: [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 88.22 }] }))
    expect(result).toMatchObject({ kind: 'proposal', kcal: 0 })
  })

  it('ditët nën 85% të objektivit nuk numërohen (V173)', () => {
    const result = weeklyCheck(input({ kcal: [2800, 2800, 2800, 2400, 2200, 900, 0] }))
    expect(result).toEqual({ kind: 'insufficient', reason: 'days', loggedDays: 3, weighIns: 1 })
  })

  it('katër ditë në 55% nuk heqin kalori, edhe kur pesha u rrit; katër ditë në 90% propozojnë', () => {
    const weights = [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 88.6 }]
    const half = [1612, 1612, 1446, 1612, 0, 0, 0]
    expect(weeklyCheck(input({ kcal: half, weights }))).toMatchObject({ kind: 'insufficient', reason: 'days', loggedDays: 0 })
    const most = [2637, 2637, 2367, 2637, 0, 0, 0]
    expect(weeklyCheck(input({ kcal: most }))).toMatchObject({ kind: 'proposal', loggedDays: 4 })
  })

  it('dita e plotë: 85% e objektivit, ose plani i mbyllur me të paktën 50%', () => {
    expect(isFullDay({ kcal: 2550, targetKcal: 3000 })).toBe(true)
    expect(isFullDay({ kcal: 2549, targetKcal: 3000 })).toBe(false)
    expect(isFullDay({ kcal: 1500, targetKcal: 3000, planClosed: true })).toBe(true)
    expect(isFullDay({ kcal: 1499, targetKcal: 3000, planClosed: true })).toBe(false)
    expect(isFullDay({ kcal: 2000, targetKcal: 3000, planClosed: false })).toBe(false)
    expect(isFullDay({ kcal: 3000, targetKcal: null })).toBe(false)
  })

  it('mirëmbajtja mbi 20% larg asaj të supozuar: regjistrimet nuk përputhen me peshën, pa propozim', () => {
    // E supozuar 2 625 (2 801 − 176); 20% janë 525. Pa lëvizje të peshës mirëmbajtja është vetë mesatarja.
    const flat = (kcal: number) => weeklyCheck({ ...input({ kcal: Array(7).fill(kcal) }), days: WEEK.map((date) => ({ date, kcal, targetKcal: 2400 })) })
    expect(flat(3150)).toMatchObject({ kind: 'proposal' })
    expect(flat(3151)).toEqual({ kind: 'insufficient', reason: 'mismatch', loggedDays: 7, weighIns: 1 })
    expect(flat(2100)).toMatchObject({ kind: 'insufficient', reason: 'mismatch' })
  })

  it('pa peshim këtë javë: pa propozim', () => {
    expect(weeklyCheck(input({ weights: [{ date: '2026-11-08', kg: 88 }] }))).toEqual({ kind: 'insufficient', reason: 'weighIns', loggedDays: 6, weighIns: 0 })
  })

  it('pa peshë para javës: pesha e parë e javës është pika e nisjes', () => {
    const result = weeklyCheck(input({ weights: [{ date: '2026-11-09', kg: 88 }, { date: '2026-11-15', kg: 88.2 }] }))
    expect(result).toMatchObject({ kind: 'proposal', previousTrendKg: 88, trendKg: 88.1 })
  })

  it('humbja përdor 7 700 kcal për kg', () => {
    const result = weeklyCheck({
      ...input({ weights: [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 87.9 }] }),
      days: WEEK.map((date) => ({ date, kcal: 2200, targetKcal: 2200 })),
      goal: 'lose',
      averageTargetKcal: 2200,
      plannedAdjustmentKcal: -484,
      plannedChangeKg: -0.44,
    })
    // Mirëmbajtja 2 200 + 0,1 × 1 100 = 2 310; e planit 2 684; gjysma e diferencës −187 → −150.
    expect(result).toMatchObject({ kind: 'proposal', maintenanceKcal: 2310, kcal: -150 })
  })

  it('ulja pritet te aq sa lejon dyshemeja, dhe te dyshemeja nuk ka ulje (V190)', () => {
    const fast = input({ kcal: Array(7).fill(2900), weights: [{ date: '2026-11-08', kg: 88 }, { date: '2026-11-15', kg: 88.9 }] })
    expect(weeklyCheck({ ...fast, roomKcal: 150 })).toMatchObject({ kcal: -150, atFloor: false })
    expect(weeklyCheck({ ...fast, roomKcal: 70 })).toMatchObject({ kcal: -70, atFloor: false })
    const floored = weeklyCheck({ ...fast, roomKcal: 0 })
    expect(floored).toMatchObject({ kind: 'proposal', kcal: 0, atFloor: true })
    // Te dyshemeja mungesa e vërtetë (−260) është më e vogël se e kërkuara (−495): kush humb deri te ritmi që zgjodhi është në ritëm,
    // dhe vetëm ajo që e kalon atë kthehet si kalori.
    const slow = (kg: number) =>
      weeklyCheck({
        ...input({ weights: [{ date: '2026-11-08', kg: 45 }, { date: '2026-11-15', kg: 45 + kg }] }),
        days: WEEK.map((date) => ({ date, kcal: 1200, targetKcal: 1200 })),
        goal: 'lose',
        averageTargetKcal: 1200,
        plannedAdjustmentKcal: -286,
        plannedChangeKg: -0.26,
        requestedAdjustmentKcal: -495,
        requestedChangeKg: -0.45,
        roomKcal: 0,
      })
    expect(slow(-0.26)).toMatchObject({ kcal: 0, atFloor: false, plannedChangeKg: -0.26 })
    expect(slow(-0.35)).toMatchObject({ kcal: 0, atFloor: false, plannedChangeKg: -0.35 })
    expect(slow(-0.45)).toMatchObject({ kcal: 0, atFloor: false, plannedChangeKg: -0.45 })
    // Pak mbi 20% larg mungesës së vërtetë, por afër ritmit të zgjedhur: regjistrimet nuk quhen të gabuara.
    expect(slow(-0.6)).toMatchObject({ kcal: 80, plannedChangeKg: -0.45 })
    expect(slow(0)).toMatchObject({ kcal: 0, atFloor: true, plannedChangeKg: -0.26 })
    // Shtimi nuk varet nga dyshemeja.
    expect(weeklyCheck({ ...input(), roomKcal: 0 })).toMatchObject({ kcal: 90, atFloor: false })
  })
})
