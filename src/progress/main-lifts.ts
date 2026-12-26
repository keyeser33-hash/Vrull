import { isIsolation, muscleGroup } from '@/program/start-weight'
import type { Equipment, Tracking } from '@/program/types'
import { shiftDate } from '@/lib/calendar'
import { liftPercent } from './stage-review'
import type { StrengthRow } from './strength'
import { mondayOf } from './weekly-goals'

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

/**
 * Emra që përmbajnë fjalën e një lëvizjeje, por s'janë ajo (izolime, ndihmë, hedhje, ngritjet olimpike), dhe ushtrimet ku
 * matet vetëm pesha shtesë: tërheqjet në hekur dhe ato të pezulluara, ku 2,5 kg më shumë do të dilnin "+50%".
 */
const NOT_A_MAIN_LIFT =
  /pull[- ]?ups?\b|chin[- ]?ups?\b|\bchins?\b|inverted|suspended|sissy|upright|rear[- ]delt|face pull|straight[- ]arm|assist|shrug|calf|jump|\bhops?\b|jerk|\bclean\b(?! (grip|deadlift))|snatch(?! deadlift)|thruster|turkish|get-up|throw|push[- ]?ups?\b|\bdips?\b|pallof/i

function patternOfName(name: string, group: string | null): LiftPattern | null {
  if (/pull[- ]?downs?\b/i.test(name)) return 'pull'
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
  /** Vendi i ushtrimit në stërvitjen e asaj dite (0: i pari). */
  places?: ReadonlyMap<string, number>
}

/** 8 javë. */
const RECENT_DAYS = 56

const ONE_SIDE = /(one|single)[- ]?(arm|leg)/i
const BARBELL: readonly Equipment[] = ['barbell', 'ez_bar']

/**
 * Deri në gjashtë ushtrime kryesore, me radhën e lëvizjeve: brenda një lëvizjeje fiton ai me më shumë ditë në 8 javët e
 * fundit të plota, pastaj ai me shufër, pastaj ai me të dy krahët ose këmbët, pastaj ai që bëhet më herët në stërvitje,
 * pastaj emri. Java e hapur vlen vetëm kur lëvizja s'ka asgjë tjetër: lista nuk ndryshon brenda javës.
 */
export function mainLifts(list: readonly LiftCandidate[], today: string): string[] {
  const monday = mondayOf(today)
  const since = shiftDate(monday, -RECENT_DAYS)
  const candidates = list.flatMap((exercise) => {
    const pattern = exercise.tracking === 'weight_reps' ? liftPattern(exercise) : null
    return pattern ? [{ ...exercise, pattern }] : []
  })
  return PATTERNS.flatMap((pattern) => {
    const own = candidates.filter((exercise) => exercise.pattern === pattern)
    const within = (from: string, to: string) =>
      own.flatMap((exercise) => {
        const dates = [...new Set(exercise.dates.filter((date) => date >= from && date <= to))]
        if (dates.length === 0) return []
        const places = dates.map((date) => exercise.places?.get(date) ?? 0)
        return [{ ...exercise, days: dates.length, place: places.reduce((total, place) => total + place, 0) / places.length }]
      })
    const full = within(since, shiftDate(monday, -1))
    const [best] = (full.length > 0 ? full : within(monday, today)).sort(
      (a, b) =>
        b.days - a.days ||
        Number(BARBELL.includes(b.equipment)) - Number(BARBELL.includes(a.equipment)) ||
        Number(ONE_SIDE.test(a.name)) - Number(ONE_SIDE.test(b.name)) ||
        a.place - b.place ||
        a.name.localeCompare(b.name),
    )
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
