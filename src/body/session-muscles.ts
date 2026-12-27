import { facesBack, sideOf } from '@/body/model-focus'
import { MUSCLE_GROUPS } from '@/program/muscles'

// Muskujt e seancës te mbyllja (V232a): grupet sipas radhës që u punuan (muskujt kryesorë të seteve të
// punës), deri në gjashtë, që trupi t'i ndezë një nga një dhe të kthehet kur duhet.

export const MAX_GROUPS = 6
/** Koha e një grupi te ndezja. */
export const STEP_MS = 450

export interface MuscleStep {
  id: string
  /** Vetëm çelësat që u punuan, jo gjithë grupi. */
  keys: string[]
  /** `both`: duket nga të dyja anët, trupi nuk kthehet për të. */
  side: 'front' | 'back' | 'both'
}

export function sessionMuscles(sets: { exerciseId: string; loggedAt: string; isWarmup: boolean }[], primary: Record<string, readonly string[]>): MuscleStep[] {
  const worked = new Map<string, Set<string>>()
  for (const set of [...sets].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))) {
    if (set.isWarmup) continue
    for (const key of primary[set.exerciseId] ?? []) {
      const group = MUSCLE_GROUPS.find((candidate) => candidate.keys.includes(key))
      if (!group) continue
      const keys = worked.get(group.id) ?? new Set<string>()
      worked.set(group.id, keys.add(key))
    }
  }
  return [...worked].slice(0, MAX_GROUPS).map(([id, keys]) => {
    const list = [...keys]
    const sides = new Set(list.map(sideOf))
    const side = sides.size === 1 ? [...sides][0] : sides.has('front') && sides.has('back') ? (facesBack(list) ? 'back' : 'front') : sides.has('back') ? 'back' : 'front'
    return { id, keys: list, side }
  })
}

/** Ana që trupi tregon pasi u ndezën `lit` grupe: ajo e të fundit me anë; para tyre, e të parit. */
export function facingAt(steps: readonly MuscleStep[], lit: number): boolean {
  const sided = (list: readonly MuscleStep[]) => list.filter((step) => step.side !== 'both')
  const shown = sided(steps.slice(0, lit))
  const step = shown.length ? shown[shown.length - 1] : sided(steps)[0]
  return step?.side === 'back'
}

/** Çelësat e ndezur pasi u ndezën `lit` grupe. */
export function litKeys(steps: readonly MuscleStep[], lit: number): Set<string> {
  return new Set(steps.slice(0, lit).flatMap((step) => step.keys))
}
