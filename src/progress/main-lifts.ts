import { isIsolation, muscleGroup } from '@/program/start-weight'
import type { Equipment, Tracking } from '@/program/types'
import { shiftDate } from '@/lib/calendar'
import { liftPercent } from './stage-review'
import type { StrengthRow } from './strength'

// Ushtrimet kryesore (V218b–c), pa UI dhe pa bazë: nga një ushtrim i përbërë me peshë për çdo lëvizje, dhe mesatarja e
// ndryshimit të 1RM-së së tyre. E njëjta listë përdoret te Progresi › Forca dhe te raporti mujor (V120).

export type LiftPattern = 'squat' | 'hinge' | 'bench' | 'overhead' | 'row' | 'pull'
const PATTERNS: readonly LiftPattern[] = ['squat', 'hinge', 'bench', 'overhead', 'row', 'pull']

/** Grupet e muskujve që një lëvizje mund të ketë si kryesor: "Hip Thrust" i barkut nuk është hip thrust i vitheve. */
const GROUPS: Record<LiftPattern, readonly string[]> = {
  squat: ['quadriceps', 'glutes'],
  hinge: ['hamstrings', 'glutes', 'lower back', 'quadriceps'],
  bench: ['chest', 'triceps'],
  overhead: ['shoulders'],
  row: ['lats', 'middle back'],
  pull: ['lats', 'middle back', 'biceps'],
}

/** Emra që përmbajnë fjalën e një lëvizjeje, por s'janë ajo: izolime, ndihmë, hedhje dhe ngritjet olimpike. */
const NOT_A_MAIN_LIFT =
  /upright|rear[- ]delt|face pull|straight[- ]arm|assist|shrug|calf|jump|\bhops?\b|jerk|\bclean\b(?! (grip|deadlift))|snatch(?! deadlift)|thruster|turkish|get-up|throw|push[- ]?ups?\b|\bdips?\b|pallof/i

function patternOfName(name: string, group: string | null): LiftPattern | null {
  if (/pull[- ]?downs?\b|pull[- ]?ups?\b|chin[- ]?ups?\b|\bchins?\b/i.test(name)) return 'pull'
  if (/\brows?\b/i.test(name)) return 'row'
  if (/deadlift|good mornings?|hip thrust|\brdl\b/i.test(name)) return 'hinge'
  if (/squat|leg press|hack/i.test(name)) return 'squat'
  if (!/press/i.test(name)) return null
  if (/shoulder|overhead|military|arnold|push press/i.test(name)) return 'overhead'
  if (/bench|chest|incline|decline|floor/i.test(name)) return 'bench'
  return group === 'shoulders' ? 'overhead' : group === 'chest' ? 'bench' : null
}

/** Lëvizja e një ushtrimi të përbërë, ose null. Muskujt: çelësat e modelit ose grupet e bibliotekës. */
export function liftPattern({ name, primary }: { name: string; primary: readonly string[] }): LiftPattern | null {
  if (NOT_A_MAIN_LIFT.test(name) || isIsolation(name)) return null
  const group = muscleGroup(primary)
  const pattern = patternOfName(name, group)
  // Pa muskul të njohur (ushtrim i vjetër a i shkruar me dorë) vendos emri.
  return pattern && (group === null || GROUPS[pattern].includes(group)) ? pattern : null
}

export interface LiftCandidate {
  exerciseId: string
  name: string
  primary: readonly string[]
  equipment: Equipment
  tracking: Tracking
  /** Ditët me e1RM (YYYY-MM-DD). */
  dates: readonly string[]
}

/** 8 javë. */
const RECENT_DAYS = 56

/**
 * Deri në gjashtë ushtrime kryesore, me radhën e lëvizjeve: brenda një lëvizjeje fiton ai me më shumë ditë në 8 javët e
 * fundit, pastaj më i riu, pastaj emri. Një lëvizje pa asnjë ditë në to nuk ka ushtrim.
 */
export function mainLifts(list: readonly LiftCandidate[], today: string): string[] {
  const since = shiftDate(today, -RECENT_DAYS)
  const ranked = list.flatMap((exercise) => {
    const pattern = exercise.tracking === 'weight_reps' ? liftPattern(exercise) : null
    const recent = exercise.dates.filter((date) => date > since && date <= today)
    return pattern && recent.length > 0 ? [{ ...exercise, pattern, days: new Set(recent).size, last: recent.reduce((a, b) => (a > b ? a : b)) }] : []
  })
  ranked.sort((a, b) => b.days - a.days || b.last.localeCompare(a.last) || a.name.localeCompare(b.name))
  return PATTERNS.flatMap((pattern) => {
    const best = ranked.find((exercise) => exercise.pattern === pattern)
    return best ? [best.exerciseId] : []
  })
}

export interface StrengthAverage {
  /** Mesatarja e thjeshtë e përqindjeve, e rrumbullakosur. */
  percent: number
  /** Sa u rritën (nga +1%, si te Pasqyra e fazës, V184), nga sa hynë te mesatarja. */
  up: number
  total: number
}

/**
 * Ndryshimi mesatar i ushtrimeve kryesore në 28 ditë, nga i njëjti ndryshim që tregon rreshti. Një ushtrim pa ndryshim, ose
 * pa një vlerë në 28 ditët e fundit, nuk hyn; me më pak se dy nuk ka mesatare.
 */
export function strengthAverage(rows: readonly StrengthRow[], main: readonly string[], today: string): StrengthAverage | null {
  const since = shiftDate(today, -28)
  const lifts = rows.flatMap((row) =>
    main.includes(row.exerciseId) && row.change && row.latest.date > since ? [{ fromKg: row.change.from.value, toKg: row.latest.value }] : [],
  )
  if (lifts.length < 2) return null
  const mean = lifts.reduce((total, lift) => total + (lift.toKg / lift.fromKg - 1) * 100, 0) / lifts.length
  // `|| 0`: "−0" nuk shkruhet.
  return { percent: Math.round(mean) || 0, up: lifts.filter((lift) => liftPercent(lift) >= 1).length, total: lifts.length }
}
