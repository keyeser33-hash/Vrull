import type { Equipment } from './types'

// Pajisjet e palestrës (V227c, d), pa UI: disqet, hapi i shufrës dhe dumbbell-i më i rëndë. Disqet dhe dumbbell-i
// ruhen te `user_settings.reminders.gym`, hapat e dumbbell-ave, kabllove dhe makinave te `weight_steps`.

export const GYM_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] as const
export const DUMBBELL_STEPS = [1, 2, 2.5] as const
export const STACK_STEPS = [2.5, 5, 10] as const

export interface Gym {
  /** Disqet e një ane që ka palestra, nga më i madhi. */
  plates: number[]
  /** Dumbbell-i më i rëndë; null: pa kufi. */
  maxDumbbellKg: number | null
}

export const DEFAULT_GYM: Gym = { plates: GYM_PLATES.filter((plate) => plate !== 0.5), maxDumbbellKg: null }

const object = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {})

/** Disqet e ruajtura të njohura; null kur përdoruesi s'ka zgjedhur ende. */
function savedPlates(reminders: unknown): number[] | null {
  const raw = object(object(reminders).gym).plates
  const plates = Array.isArray(raw) ? GYM_PLATES.filter((plate) => raw.includes(plate)) : []
  return plates.length ? plates : null
}

/** Përdoruesi ka thënë çfarë ka palestra (çdo zgjedhje te "Pajisjet e palestrës"); pa këtë, peshat e bëra mbeten siç janë. */
export const gymKnown = (reminders: unknown) => Object.keys(object(object(reminders).gym)).length > 0

export function parseGym(reminders: unknown): Gym {
  const max = object(object(reminders).gym).maxDumbbellKg
  return { plates: savedPlates(reminders) ?? DEFAULT_GYM.plates, maxDumbbellKg: typeof max === 'number' && max > 0 ? max : null }
}

/** Hapat e motorit (kg) për rreshtin e cilësimeve: me disqe të zgjedhura, shufra dhe EZ marrin dyfishin e diskut më të vogël. */
export function stepsWithGym(row: object | null | undefined): Partial<Record<Equipment, number>> {
  const steps = object(object(row).weight_steps) as Partial<Record<Equipment, number>>
  const plates = savedPlates(object(row).reminders)
  if (!plates) return steps
  const barbell = plates.at(-1)! * 2
  return { ...steps, barbell, ez_bar: barbell }
}

/** Pesha e propozuar e një dumbbell-i nuk kalon më të rëndin e palestrës (V227d). */
export function capDumbbell(weightKg: number, equipment: Equipment, maxKg: number | null | undefined): number {
  return equipment === 'dumbbell' && maxKg && weightKg > maxKg ? maxKg : weightKg
}
