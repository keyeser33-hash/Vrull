import { platesPerSide } from './plates'
import type { Tracking } from './types'

// Ngrohja para setit të parë të rëndë (V156, SPEC §0.3v), pa UI: 40 % × 8, 60 % × 5 dhe 80 % × 3 e peshës
// së punës, poshtë te hapi i pajisjes (në njësinë e shfaqur, nga thirrësi). Te shufra asnjë set nën shufrën
// bosh: setet që bien aty (ose sa ajo) bëhen një "Shufra bosh × 10"; disqet për anë si te tastiera
// (`plates.ts`). Ngrohja nuk ruhet si set: nuk hyn te volumi, rekordet apo historiku.

/** Pesha e punës nga e cila del ngrohja (V156). */
export const WARMUP_MIN_KG = 30
export const WARMUP_STEPS = [
  { percent: 40, reps: 8 },
  { percent: 60, reps: 5 },
  { percent: 80, reps: 3 },
] as const
export const EMPTY_BAR_REPS = 10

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
export function warmupSets({ workKg, round, barKg = null, gymPlates }: { workKg: number; round: (kg: number) => number; barKg?: number | null; gymPlates?: readonly number[] }): WarmupSet[] {
  if (!Number.isFinite(workKg) || workKg < WARMUP_MIN_KG) return []
  const plates = (weightKg: number) => (barKg === null ? null : (platesPerSide(weightKg, barKg, gymPlates)?.plates ?? null))
  const sets: WarmupSet[] = []
  for (const step of WARMUP_STEPS) {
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

/**
 * A del ngrohja te seti në ekran: ushtrim me peshë (`weight_reps`), pesha e punës nga 30 kg, asnjë set i
 * ruajtur i tij, dhe asnjë set i ruajtur më parë në seancë me peshë pune nga 30 kg (ngrohja i përket
 * ushtrimit të parë të rëndë, sipas radhës që i bën përdoruesi). Ikën pasi ruhet seti i parë i punës.
 */
export function warmupDue(input: {
  tracking: Tracking
  workKg: number
  doneInSlot: number
  saved: readonly { weightKg: number | null; tracking: Tracking }[]
}): boolean {
  if (input.tracking !== 'weight_reps' || !(input.workKg >= WARMUP_MIN_KG) || input.doneInSlot > 0) return false
  return !input.saved.some((set) => set.tracking === 'weight_reps' && (set.weightKg ?? 0) >= WARMUP_MIN_KG)
}
