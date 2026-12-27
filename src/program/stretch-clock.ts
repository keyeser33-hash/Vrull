import { STRETCH_SECONDS } from './stretches'

// Ora e shtrirjes (V191): gjendja e numërimit si vlerë, pa UI. Koha vjen nga ora (kur nisi pjesa e tanishme), jo nga numri i
// goditjeve të `setInterval`, ndaj një telefon i ngarkuar nuk e zgjat mbajtjen. Numërohet si e mbajtur vetëm mbajtja vetë,
// jo vendosja dhe jo ndalimi. Hapat i jep `stretchSteps`.

const SETTLE_MS = STRETCH_SECONDS.settle * 1000
const HOLD_MS = STRETCH_SECONDS.hold * 1000

/** Numri i hapave (secili me mbajtjen e shtrirjes), ose mbajtja e secilit hap në ms (ngrohja me hapa, V229). */
export type ClockPlan = number | readonly number[]

const stepCount = (plan: ClockPlan) => (typeof plan === 'number' ? plan : plan.length)
const holdOf = (plan: ClockPlan, index: number) => (typeof plan === 'number' ? HOLD_MS : (plan[index] ?? HOLD_MS))

export interface StretchClock {
  /** Hapi i tanishëm; sa numri i hapave kur mbaroi. */
  index: number
  /** Sa mbetej te vendosja dhe te mbajtja në çastin `since`. */
  settleMs: number
  holdMs: number
  /** Kur nisi të ecë kjo pjesë; null i ndalur ose i mbaruar. */
  since: number | null
  /** Mbajtja e vërtetë deri tani, në të gjithë hapat. */
  heldMs: number
  /** Hapat e mbajtur deri në fund. */
  full: number[]
  done: boolean
}

export const startClock = (now: number, plan: ClockPlan = 1): StretchClock => ({ index: 0, settleMs: SETTLE_MS, holdMs: holdOf(plan, 0), since: now, heldMs: 0, full: [], done: false })

/** Gjendja te `now`, me aq hapa sa kaluan ndërkohë. I ndalur ose i mbaruar mbetet i njëjti objekt. */
export function advance(clock: StretchClock, plan: ClockPlan, now: number): StretchClock {
  if (clock.since === null) return clock
  const steps = stepCount(plan)
  let { index, settleMs, holdMs, heldMs, full } = clock
  let left = Math.max(0, now - clock.since)
  while (left >= settleMs + holdMs) {
    left -= settleMs + holdMs
    heldMs += holdMs
    full = full.includes(index) ? full : [...full, index]
    index += 1
    settleMs = SETTLE_MS
    holdMs = holdOf(plan, index)
    if (index >= steps) return { index: steps, settleMs, holdMs, since: null, heldMs, full, done: true }
  }
  const settled = Math.min(settleMs, left)
  const held = left - settled
  return { index, settleMs: settleMs - settled, holdMs: holdMs - held, since: now, heldMs: heldMs + held, full, done: false }
}

export const pause = (clock: StretchClock, plan: ClockPlan, now: number): StretchClock => ({ ...advance(clock, plan, now), since: null })

/** Pas një ndalimi gjatë mbajtjes: sërish 5 sekonda për t'u kthyer te qëndrimi, pastaj pjesa që mbeti. */
export const resume = (clock: StretchClock, now: number): StretchClock => (clock.done ? clock : { ...clock, settleMs: clock.settleMs || SETTLE_MS, since: now })

function goTo(clock: StretchClock, index: number, plan: ClockPlan, now: number): StretchClock {
  const done = index >= stepCount(plan)
  return { ...clock, index, settleMs: SETTLE_MS, holdMs: holdOf(plan, index), since: done || clock.since === null ? null : now, done }
}

export function skip(clock: StretchClock, plan: ClockPlan, now: number): StretchClock {
  const at = advance(clock, plan, now)
  return at.done ? at : goTo(at, at.index + 1, plan, now)
}

/** Si te lojtari i muzikës: gjatë mbajtjes rinis të njëjtin hap, gjatë vendosjes kthehet te i mëparshmi. */
export function restartOrBack(clock: StretchClock, plan: ClockPlan, now: number): StretchClock {
  const at = advance(clock, plan, now)
  if (at.done) return at
  return goTo(at, at.settleMs === 0 ? at.index : Math.max(0, at.index - 1), plan, now)
}

/** Çfarë tregon ekrani: vendosja ose mbajtja, me sekondat që mbeten. */
export const secondsLeft = ({ settleMs, holdMs }: StretchClock): { phase: 'settle' | 'hold'; seconds: number } =>
  settleMs > 0 ? { phase: 'settle', seconds: Math.ceil(settleMs / 1000) } : { phase: 'hold', seconds: Math.ceil(holdMs / 1000) }
