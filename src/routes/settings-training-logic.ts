import { store } from '@/data/app-data'
import { isComplete, readTargetsProfile, saveTargetsProfile } from '@/data/targets-profile'
import { saveSex } from '@/data/training-profile'
import type { Sex } from '@/nutrition/calculator'

export type TrainingEditor = 'gjinia' | 'niveli' | 'qellimi' | 'vendi'
export const isTrainingEditor = (value: string | null): value is TrainingEditor => value === 'gjinia' || value === 'niveli' || value === 'qellimi' || value === 'vendi'

export const SEXES: readonly Sex[] = ['male', 'female']

/**
 * Gjinia e re. Me objektivat personale aktive (të dhënat e plota dhe jo "Plani i Jimit") rillogariten
 * objektivat nga sot, si te ekrani i objektivave; përndryshe ruhet vetëm kolona (`saveSex`).
 */
export async function changeSex(sex: Sex, today: string) {
  const current = await readTargetsProfile(store)
  if (current.from !== null && current.choice !== 'jim' && isComplete({ ...current, sex })) {
    const { from: _from, adjustments: _adjustments, choice: _choice, past: _past, ...input } = current
    await saveTargetsProfile(store, { ...input, sex }, today)
    return
  }
  await saveSex(store, sex)
}

