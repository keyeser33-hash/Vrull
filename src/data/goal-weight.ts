import { type GoalWeightView, goalWeightView, type WeightNow } from '@/nutrition/goal-weight'
import { targetsWeight } from './nutrition'
import { readProfile } from './profile'
import { currentWeight } from './progress'
import type { LocalStore } from './store'
import { correctedTargets, personalTargets, readTargetsProfile } from './targets-profile'

// Pesha e synuar (V189): pesha e tanishme dhe gjendja, nga një vend për Objektivat dhe Progresin.

/** Pesha e tanishme: ajo e Progresit dhe e Objektivave (`currentWeight`); null pa peshime. */
export async function weightNow(store: LocalStore): Promise<WeightNow | null> {
  return currentWeight(store)
}

/** Pesha e synuar e ruajtur, me sa mbeten dhe datën që del nga objektivat; null kur s'është vendosur. */
export async function weightGoalView(store: LocalStore, today: string): Promise<GoalWeightView | null> {
  const targets = await readTargetsProfile(store)
  if (targets.goalWeight === null) return null
  const [profile, now, weightKg] = await Promise.all([readProfile(store), weightNow(store), targetsWeight(store, today)])
  const personal = weightKg === null ? null : personalTargets(targets, { weightKg, sessionsPerWeek: profile.trainingDays.length, date: today })
  return goalWeightView({
    goalWeight: targets.goalWeight,
    goal: targets.goal,
    jim: targets.choice === 'jim',
    birthYear: targets.birthYear,
    heightCm: targets.heightCm,
    now,
    effectiveRatePct: personal ? correctedTargets(personal, targets.adjustments, today).effectiveRatePct : null,
    today,
  })
}
