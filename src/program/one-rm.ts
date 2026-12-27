import { e1rm } from './loads'

// 1RM-ja me dorë (V254): një peshë, ose një peshë me përsëritje që e jep me të njëjtën formulë si e1RM e app-it.

/** Kolona `one_rm_kg` është numeric(6, 2); një 1RM mbi këtë është gabim shtypi. */
export const ONE_RM_MAX_KG = 700
/** Sa përsëritje pranon formula. */
export const ONE_RM_MAX_REPS = 15

/** 1RM-ja nga pesha dhe përsëritjet: me një përsëritje është vetë pesha. Null jashtë kufijve. */
export function manualOneRmKg(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps) || reps < 1 || reps > ONE_RM_MAX_REPS) return null
  const value = reps === 1 ? weightKg : e1rm(weightKg, reps)!
  const rounded = Math.round(value * 100) / 100
  return rounded > 0 && rounded <= ONE_RM_MAX_KG ? rounded : null
}
