import { type Goal, RATE_LIMITS } from './calculator'

// Pesha e synuar (V189, SPEC §0.3ab): vetëm një destinacion. Qëllimi dhe ritmi mbeten të vetmit që
// caktojnë kaloritë; data llogaritet nga ritmi që objektivat japin vërtet (`effectiveRatePct`, V190).
// Pesha e tanishme është kudo mesatarja 7-ditore (`weightNow` te data/goal-weight.ts). Pa UI dhe pa bazë.

export interface GoalWeight {
  kg: number
  /** Mesatarja 7-ditore kur u vendos: drejtimi i saj dhe pika e nisjes. */
  startKg: number
  setOn: string
}

/** Mesatarja 7-ditore e fundit: data e peshimit të fundit dhe sa peshime ka në ato 7 ditë. */
export interface WeightNow {
  kg: number
  date: string
  weighIns: number
}

export type GoalWeightState = 'ahead' | 'reached' | 'inactive' | 'stale' | 'far'

export interface GoalWeightView {
  state: GoalWeightState
  kg: number
  currentKg: number | null
  /** Sa mbeten; 0 kur mesatarja e ka kaluar (edhe kur pret ende tri peshime). */
  remainingKg: number | null
  /** Data e përafërt; null kur nuk ka nga çfarë të dalë. */
  date: string | null
}

type Direction = Exclude<Goal, 'maintain'>

/** IMT-ja më e ulët për një peshë të synuar (kufiri i peshës së shëndetshme për të rritur). */
export const MIN_BMI = 18.5
export const ADULT_AGE = 18
/** Pa peshim kaq ditë, data nuk jepet më. */
export const STALE_DAYS = 14
/** Mbi kaq javë thuhet pesha pa datë. */
export const FAR_WEEKS = 52
export const REACHED_WEIGH_INS = 3
const MAX_KG = 300
const RATE_STEP_CENTS = 5
/** Gjysma e hapit të peshores: 82,04 lexohet 82,0. */
const TOLERANCE_KG = 0.05

const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
const up1 = (value: number) => Math.ceil(value * 10 - 1e-6) / 10
const down1 = (value: number) => Math.floor(value * 10 + 1e-6) / 10
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Pesha më e ulët e lejuar për gjatësinë, lart në 0,1 kg. */
export const minGoalKg = (heightCm: number) => up1(MIN_BMI * (heightCm / 100) ** 2)

const underage = (birthYear: number | null, today: string) => birthYear !== null && Number(today.slice(0, 4)) - birthYear < ADULT_AGE

export interface GoalWeightBounds {
  min: number
  max: number
}

/** Pesha që mund të vendoset, kg: për humbje nga IMT-ja 18,5 deri pak nën të tanishmen, për shtim mbi të. */
export function goalWeightBounds(goal: Direction, currentKg: number, heightCm: number): GoalWeightBounds {
  return goal === 'lose' ? { min: minGoalKg(heightCm), max: down1(currentKg - 0.1) } : { min: up1(currentKg + 0.1), max: MAX_KG }
}

/** Pse nuk vendoset një peshë e synuar për humbje; null kur lejohet. Shtimi nuk ka kufi. */
export function goalWeightBlock(input: { goal: Direction; birthYear: number | null; heightCm: number; currentKg: number; today: string }): 'underage' | 'underweight' | null {
  if (input.goal !== 'lose') return null
  if (underage(input.birthYear, input.today)) return 'underage'
  const { min, max } = goalWeightBounds('lose', input.currentKg, input.heightCm)
  return max < min ? 'underweight' : null
}

/** Pesha e synuar tregon nga ana e qëllimit; mirëmbajtja nuk ka drejtim. */
export function goalWeightFits(goal: Goal | null, goalWeight: GoalWeight | null): goalWeight is GoalWeight {
  if (goalWeight === null) return false
  return goal === 'lose' ? goalWeight.kg < goalWeight.startKg : goal === 'gain' ? goalWeight.kg > goalWeight.startKg : false
}

/** Javët deri te pesha me ritmin me shenjë, në % të peshës së çastit; null kur ritmi nuk çon atje. */
export function weeksToGoal(currentKg: number, goalKg: number, ratePct: number): number | null {
  const weeks = Math.log(goalKg / currentKg) / Math.log(1 + ratePct / 100)
  return Number.isFinite(weeks) && weeks > 0 ? weeks : null
}

const dateIn = (today: string, weeks: number) => dateOf(dayNumber(today) + Math.max(1, Math.round(weeks * 7)))

export interface DateRate {
  ratePct: number
  /** Data që del vërtet me këtë ritëm. */
  date: string
  /** 'soonest': data e kërkuar është më herët se e mundshmja; 'latest': edhe ritmi më i ngadaltë arrin para saj. */
  limit: 'soonest' | 'latest' | null
}

/**
 * Ritmi për një datë: hapi 0,05 brenda `RATE_LIMITS` që i afrohet më shumë. `effectivePct` jep ritmin e
 * vërtetë të objektivave për çdo hap (dyshemeja e kalorive mund ta ngadalësojë); mes hapave që japin të
 * njëjtën datë merret më i vogli. Null kur asnjë ritëm nuk çon te pesha.
 */
export function rateForDate(input: {
  goal: Direction
  currentKg: number
  goalKg: number
  today: string
  date: string
  effectivePct: (ratePct: number) => number | null
}): DateRate | null {
  const limits = RATE_LIMITS[input.goal]
  const options: { ratePct: number; date: string }[] = []
  for (let cents = Math.round(limits.min * 100); cents <= Math.round(limits.max * 100); cents += RATE_STEP_CENTS) {
    const weeks = weeksToGoal(input.currentKg, input.goalKg, input.effectivePct(cents / 100) ?? 0)
    if (weeks !== null) options.push({ ratePct: cents / 100, date: dateIn(input.today, weeks) })
  }
  if (options.length === 0) return null
  const wanted = dayNumber(input.date)
  const away = (option: { date: string }) => Math.abs(dayNumber(option.date) - wanted)
  const best = options.reduce((closest, option) => (away(option) < away(closest) ? option : closest))
  const dates = options.map((option) => option.date).sort()
  return { ...best, limit: input.date < dates[0] ? 'soonest' : input.date > dates.at(-1)! ? 'latest' : null }
}

/** Pesha e synuar siç tregohet: gjendja, sa mbeten dhe data. Null kur përdoruesi nuk ka vendosur një. */
export function goalWeightView(input: {
  goalWeight: GoalWeight | null
  goal: Goal | null
  /** "Plani i Jimit" (V62) nuk ka ritëm, ndaj as datë. */
  jim: boolean
  birthYear: number | null
  heightCm: number | null
  now: WeightNow | null
  /** Ritmi që japin objektivat, me shenjë; null kur nuk ka objektiva. */
  effectiveRatePct: number | null
  today: string
}): GoalWeightView | null {
  const { goalWeight, goal, now } = input
  if (goalWeight === null) return null
  const base = { kg: goalWeight.kg, currentKg: now?.kg ?? null, remainingKg: null, date: null }
  // Kontrolli bëhet te çdo lexim: qëllimi dhe pesha e synuar bashkohen veç e veç mes dy telefonave.
  if (input.jim || !goalWeightFits(goal, goalWeight)) return { ...base, state: 'inactive' }
  if (goal === 'lose' && (underage(input.birthYear, input.today) || (input.heightCm !== null && goalWeight.kg < minGoalKg(input.heightCm)))) return { ...base, state: 'inactive' }
  const left = now === null ? null : goal === 'lose' ? now.kg - goalWeight.kg : goalWeight.kg - now.kg
  const remainingKg = left === null ? null : left <= TOLERANCE_KG ? 0 : Math.round(left * 100) / 100
  if (now === null || dayNumber(input.today) - dayNumber(now.date) >= STALE_DAYS) return { ...base, remainingKg, state: 'stale' }
  if (remainingKg === 0) return { ...base, remainingKg, state: now.weighIns >= REACHED_WEIGH_INS ? 'reached' : 'ahead' }
  const weeks = weeksToGoal(now.kg, goalWeight.kg, input.effectiveRatePct ?? 0)
  if (weeks !== null && weeks > FAR_WEEKS) return { ...base, remainingKg, state: 'far' }
  return { ...base, remainingKg, state: 'ahead', date: weeks === null ? null : dateIn(input.today, weeks) }
}

/** Pika ku hapet fleta: rreth 12 javë me ritmin e tanishëm, në hapa 0,5 kg dhe brenda kufijve. */
export function suggestedGoalKg(goal: Direction, currentKg: number, heightCm: number, ratePct: number): number {
  const { min, max } = goalWeightBounds(goal, currentKg, heightCm)
  const right = goal === 'lose' ? ratePct < 0 : ratePct > 0
  const target = right ? currentKg * (1 + ratePct / 100) ** 12 : currentKg + (goal === 'lose' ? -0.5 : 0.5)
  return clamp(Math.round(target * 2) / 2, min, max)
}

/** Vlera e ruajtur te `user_settings.reminders.goal_weight`; null kur mungon ose nuk lexohet. */
export function parseGoalWeight(raw: unknown): GoalWeight | null {
  if (!raw || typeof raw !== 'object') return null
  const { kg, startKg, setOn } = raw as Record<string, unknown>
  const weight = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 20 && value <= 400
  if (!weight(kg) || !weight(startKg) || typeof setOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(setOn)) return null
  return { kg: kg as number, startKg: startKg as number, setOn }
}
