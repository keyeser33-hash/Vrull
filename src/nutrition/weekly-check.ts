import type { Goal } from './calculator'

// Kontrolli javor (V33, SPEC §9): nga ushqimi i regjistruar dhe pesha trend e javës së kaluar del
// mirëmbajtja e vërtetë; propozimi është gjysma e diferencës me mirëmbajtjen që supozojnë objektivat,
// në hapa 10 kcal dhe të shumtën ±150 kcal në javë. Pa UI dhe pa bazë.

/** Sa ditë të plota i duhen kontrollit (V173). */
export const MIN_FULL_DAYS = 4
export const MIN_WEIGH_INS = 1
export const MAX_STEP_KCAL = 150
/** Një ditë numërohet si e regjistruar kur ka të paktën gjysmën e objektivit të saj. */
export const LOGGED_SHARE = 0.5

/** Dita e regjistruar (`LOGGED_SHARE`): kontrolli javor dhe mesatarja e ushqimit te përmbledhja e së dielës. */
export const isLoggedDay = (day: { kcal: number; targetKcal: number | null }) => day.targetKcal !== null && day.kcal >= day.targetKcal * LOGGED_SHARE
/** Ditë e plotë për kontrollin (V173): pjesa e objektivit që mjafton vetë, pa e parë planin. */
export const FULL_SHARE = 0.85
/** Me planin e mbyllur (vaktet e ngrëna ose të kapërcyera, së shumti një e kapërcyer) mjafton gjysma. */
export const CLOSED_SHARE = 0.5
/** Sa larg nga mirëmbajtja e supozuar quhet se regjistrimet nuk përputhen me peshën. */
export const MAX_MISMATCH = 0.2

export const isFullDay = (day: { kcal: number; targetKcal: number | null; planClosed?: boolean }) =>
  day.targetKcal !== null && (day.kcal >= day.targetKcal * FULL_SHARE || (day.planClosed === true && day.kcal >= day.targetKcal * CLOSED_SHARE))
/** Energjia e një kg, si te kalkulatori: shtimi 5 600 kcal (muskul dhe yndyrë), humbja 7 700. */
const KCAL_PER_KG = { gain: 5600, other: 7700 }

export interface Weight {
  date: string
  kg: number
}

export interface WeeklyCheckInput {
  /** E hëna e javës që rishikohet. */
  weekStart: string
  goal: Goal
  weights: readonly Weight[]
  /** Shtatë ditët e javës: kaloritë e regjistruara dhe objektivi i secilës. */
  days: readonly { date: string; kcal: number; targetKcal: number | null; planClosed?: boolean }[]
  /** Objektivi mesatar ditor i javës sot, me korrigjimet e pranuara. */
  averageTargetKcal: number
  /** Teprica (+) ose mungesa (−) ditore që objektivat kanë vërtet, pas dyshemesë (V190). */
  plannedAdjustmentKcal: number
  /** Ndryshimi i synuar i peshës në javë, kg. */
  plannedChangeKg: number
  /**
   * Teprica ose mungesa dhe ndryshimi që zgjodhi përdoruesi, kur një kufi i mban objektivat më afër mirëmbajtjes (V190b); pa to,
   * sa të vërtetat. Kush te dyshemeja humb me ritmin që zgjodhi është në ritëm: "Shto kalori" do ta largonte nga synimi i vet.
   */
  requestedAdjustmentKcal?: number
  requestedChangeKg?: number
  /** Sa kcal në ditë mund të hiqen pa kaluar dyshemenë (`correctionRoom`, V190); pa të, pa kufi. */
  roomKcal?: number
}

export type WeeklyCheck =
  /** `loggedDays`: ditët e plota. `mismatch`: ka të dhëna, por nuk përputhen me peshën. */
  | { kind: 'insufficient'; reason: 'days' | 'weighIns' | 'mismatch'; loggedDays: number; weighIns: number }
  | {
      kind: 'proposal'
      loggedDays: number
      averageKcal: number
      previousTrendKg: number
      trendKg: number
      changeKg: number
      plannedChangeKg: number
      maintenanceKcal: number
      /** Korrigjimi ditor i propozuar; 0 kur java ishte në ritëm ose kur objektivat janë te dyshemeja. */
      kcal: number
      /** Ulja nuk u propozua sepse objektivat janë te dyshemeja (V190). */
      atFloor: boolean
    }

const shift = (date: string, days: number) => {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + days))
  return next.toISOString().slice(0, 10)
}
const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

/** Pesha trend: mesatarja e peshimeve të 7 ditëve deri te data (përfshirë); null pa peshim. */
export function trendWeight(weights: readonly Weight[], date: string): number | null {
  const from = shift(date, -6)
  const inWindow = weights.filter((weight) => weight.date >= from && weight.date <= date)
  return inWindow.length > 0 ? inWindow.reduce((sum, weight) => sum + weight.kg, 0) / inWindow.length : null
}

export function weeklyCheck(input: WeeklyCheckInput): WeeklyCheck {
  const weekEnd = shift(input.weekStart, 6)
  const logged = input.days.filter(isFullDay)
  const weekWeights = [...input.weights].filter((weight) => weight.date >= input.weekStart && weight.date <= weekEnd).sort((a, b) => a.date.localeCompare(b.date))
  const before = [...input.weights].filter((weight) => weight.date < input.weekStart).sort((a, b) => a.date.localeCompare(b.date))
  // Pika e nisjes: trendi i javës para, pesha e fundit para javës, ose peshimi i parë i javës kur ka dy.
  const baseline = trendWeight(input.weights, shift(input.weekStart, -1)) ?? before.at(-1)?.kg ?? (weekWeights.length >= 2 ? weekWeights[0].kg : null)
  const trend = trendWeight(input.weights, weekEnd)
  const insufficient = (reason: 'days' | 'weighIns' | 'mismatch'): WeeklyCheck => ({ kind: 'insufficient', reason, loggedDays: logged.length, weighIns: weekWeights.length })
  if (logged.length < MIN_FULL_DAYS) return insufficient('days')
  if (weekWeights.length < MIN_WEIGH_INS || trend === null || baseline === null) return insufficient('weighIns')
  const averageKcal = logged.reduce((sum, day) => sum + day.kcal, 0) / logged.length
  const changeKg = trend - baseline
  const perKg = input.goal === 'gain' ? KCAL_PER_KG.gain : KCAL_PER_KG.other
  const maintenance = averageKcal - (changeKg * perKg) / 7
  const assumed = input.averageTargetKcal - input.plannedAdjustmentKcal
  if (Math.abs(maintenance - assumed) > assumed * MAX_MISMATCH) return insufficient('mismatch')
  // Shtimi krahasohet me ritmin e kërkuar, ulja me atë që objektivat japin vërtet; mes të dyve java është në ritëm.
  const assumedForMore = input.averageTargetKcal - (input.requestedAdjustmentKcal ?? input.plannedAdjustmentKcal)
  const half = (maintenance > assumedForMore ? maintenance - assumedForMore : Math.min(0, maintenance - assumed)) / 2
  const requestedChangeKg = input.requestedChangeKg ?? input.plannedChangeKg
  const plannedChangeKg = Math.min(Math.max(changeKg, Math.min(input.plannedChangeKg, requestedChangeKg)), Math.max(input.plannedChangeKg, requestedChangeKg))
  const wanted = Math.round(half / 10) * 10
  const kcal = Math.max(-MAX_STEP_KCAL, -(input.roomKcal ?? MAX_STEP_KCAL), Math.min(MAX_STEP_KCAL, wanted))
  return {
    kind: 'proposal',
    loggedDays: logged.length,
    averageKcal: Math.round(averageKcal),
    previousTrendKg: round(baseline, 2),
    trendKg: round(trend, 2),
    changeKg: round(changeKg, 2),
    plannedChangeKg: round(plannedChangeKg, 2),
    maintenanceKcal: Math.round(maintenance),
    kcal: kcal === 0 ? 0 : kcal,
    atFloor: wanted < 0 && kcal === 0,
  }
}
