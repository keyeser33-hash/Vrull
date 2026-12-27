import { groupsOf } from './exercise-catalog'
import { platesPerSide } from './plates'
import { isCompound } from './start-weight'
import type { Tracking } from './types'

// Ngrohja para setit të parë të rëndë (V156, SPEC §0.3v), pa UI: 40 % × 8, 60 % × 5 dhe 80 % × 3 e peshës
// së punës, poshtë te hapi i pajisjes (në njësinë e shfaqur, nga thirrësi). Te shufra asnjë set nën shufrën
// bosh: setet që bien aty (ose sa ajo) bëhen një "Shufra bosh × 10"; disqet për anë si te tastiera
// (`plates.ts`). Ngrohja nuk ruhet si set: nuk hyn te volumi, rekordet apo historiku.
// V245: ushtrimi i parë i rëndë merr tri setet; një ushtrim i përbërë më vonë, me muskul kryesor ende të
// ftohtë atë ditë, merr 60 % dhe 80 %.

/** Pesha e punës nga e cila del ngrohja (V156). */
export const WARMUP_MIN_KG = 30
export const WARMUP_STEPS = [
  { percent: 40, reps: 8 },
  { percent: 60, reps: 5 },
  { percent: 80, reps: 3 },
] as const
export const EMPTY_BAR_REPS = 10

/** `first`: ushtrimi i parë i rëndë i seancës; `cold`: një ushtrim i përbërë më vonë me muskul të ftohtë. */
export type WarmupKind = 'first' | 'cold'

export interface WarmupSet {
  /** Përqindja e peshës së punës; null te shufra bosh. */
  percent: number | null
  weightKg: number
  reps: number
  /** Disqet për anë, më të mëdhenjtë së pari ([] te shufra bosh); null pa shufër ose kur disqet s'e bëjnë. */
  plates: number[] | null
}

/**
 * Setet e ngrohjes për një peshë pune. `round` e çon një peshë në kg poshtë te hapi i pajisjes; `barKg` është
 * shufra e ushtrimit (20, 15, 10 ose 0 = pa shufër), null kur ushtrimi s'është me shufër ose disqet s'tregohen.
 */
export function warmupSets({
  workKg,
  round,
  barKg = null,
  kind = 'first',
}: {
  workKg: number
  round: (kg: number) => number
  barKg?: number | null
  kind?: WarmupKind
}): WarmupSet[] {
  if (!Number.isFinite(workKg) || workKg < WARMUP_MIN_KG) return []
  const plates = (weightKg: number) => (barKg === null ? null : (platesPerSide(weightKg, barKg)?.plates ?? null))
  const sets: WarmupSet[] = []
  for (const step of kind === 'cold' ? WARMUP_STEPS.slice(1) : WARMUP_STEPS) {
    const weightKg = round((workKg * step.percent) / 100)
    const set: WarmupSet =
      barKg !== null && barKg > 0 && weightKg <= barKg
        ? { percent: null, weightKg: barKg, reps: EMPTY_BAR_REPS, plates: [] }
        : { percent: step.percent, weightKg, reps: step.reps, plates: plates(weightKg) }
    if (!(set.weightKg > 0) || set.weightKg >= workKg) continue
    // Shufra bosh del një herë, dhe një hap i madh nuk jep dy herë të njëjtën peshë.
    if (sets.at(-1)?.weightKg === set.weightKg) continue
    sets.push(set)
  }
  return sets
}

/** Ushtrimi me aq sa duhet për të ditur cilët muskuj punon (çelësat e Shtojcës D). */
export interface WarmupExercise {
  name: string
  primary: readonly string[]
  secondary: readonly string[]
}

/** Një set pune i ruajtur në këtë seancë. */
export interface WorkedSet {
  weightKg: number | null
  tracking: Tracking
  exercise?: WarmupExercise
}

/**
 * Grupet e muskujve që kanë punuar sot: kryesorët e çdo seti, dhe ndihmësit e lëvizjeve të përbëra (tricepsi
 * pas bench-it është i ngrohtë; trapezi pas një ngritjeje anash jo).
 */
function warmGroups(saved: readonly WorkedSet[]): Set<string> {
  return new Set(
    saved.flatMap(({ exercise }) => {
      if (!exercise) return []
      const helpers = isCompound({ name: exercise.name, secondary: [...exercise.secondary] })
      return groupsOf([...exercise.primary, ...(helpers ? exercise.secondary : [])])
    }),
  )
}

/**
 * Cila ngrohje del te seti në ekran, ose null. Gjithmonë: ushtrim me peshë (`weight_reps`), pesha e punës nga
 * 30 kg dhe asnjë set i ruajtur i tij. `first` kur asnjë set me peshë nga 30 kg s'është ruajtur ende në seancë
 * (sipas radhës që i bën përdoruesi); `cold` kur ushtrimi është i përbërë dhe asnjë nga grupet e tij kryesore
 * s'ka punuar sot. Ikën pasi ruhet seti i parë i punës.
 */
export function warmupDue(input: {
  tracking: Tracking
  workKg: number
  doneInSlot: number
  saved: readonly WorkedSet[]
  /** Ushtrimi në ekran; pa të (ose pa muskuj) del vetëm ngrohja e parë. */
  exercise?: WarmupExercise
  /** Superset-i ose qarku ka nisur: ushtrimet e tij shkojnë pa pushim, ndaj s'ka ngrohje mes raundit. */
  groupStarted?: boolean
}): WarmupKind | null {
  const { exercise } = input
  if (input.tracking !== 'weight_reps' || !(input.workKg >= WARMUP_MIN_KG) || input.doneInSlot > 0) return null
  if (!input.saved.some((set) => set.tracking === 'weight_reps' && (set.weightKg ?? 0) >= WARMUP_MIN_KG)) return 'first'
  if (input.groupStarted || !exercise || !isCompound({ name: exercise.name, secondary: [...exercise.secondary] })) return null
  const groups = groupsOf([...exercise.primary])
  const warm = warmGroups(input.saved)
  return groups.length && !groups.some((group) => warm.has(group)) ? 'cold' : null
}
