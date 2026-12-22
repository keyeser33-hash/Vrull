import { adjustedTargets } from '@/nutrition/calculator'
import { type GoalWeightView, goalWeightView, type WeightNow } from '@/nutrition/goal-weight'
import { movingAverage } from '@/progress/metrics'
import { targetsWeight } from './nutrition'
import { readProfile } from './profile'
import { metricHistory } from './progress'
import type { LocalStore } from './store'
import { adjustmentOn, personalTargets, readTargetsProfile } from './targets-profile'

// Pesha e synuar (V189): pesha e tanishme dhe gjendja, nga një vend për Objektivat dhe Progresin.

const DAY_MS = 86_400_000
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)

/** Pesha e tanishme e synimit: mesatarja 7-ditore e fundit, e njëjta si te Progresi; null pa peshime. */
export async function weightNow(store: LocalStore): Promise<WeightNow | null> {
  const points = await metricHistory(store, 'weight_kg')
  const last = movingAverage(points).at(-1)
  if (!last) return null
  return { kg: last.value, date: last.date, weighIns: points.filter((point) => dayNumber(last.date) - dayNumber(point.date) < 7).length }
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
    effectiveRatePct: personal ? adjustedTargets(personal, adjustmentOn(targets.adjustments, today)).effectiveRatePct : null,
    today,
  })
}
