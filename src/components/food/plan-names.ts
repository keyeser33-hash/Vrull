import { type MealSlot, type NutritionDay } from '@/data/nutrition'
import { foodName, nameInSentence } from '@/i18n/domain'
import type { useI18n } from '@/i18n/use-i18n'

// Ndihmës të kartës së vaktit të radhës dhe të vijës së kohës (V149), pa komponentë.

/** Artikujt e planit në një rresht ("gjizë, ananas, Clif Bar"). */
export function planNames(t: ReturnType<typeof useI18n>['t'], lang: string, meal: MealSlot) {
  return meal.template.map((line, index) => (index === 0 ? foodName(t, { name: line.name, sourceId: line.sourceId }) : nameInSentence(foodName(t, { name: line.name, sourceId: line.sourceId }), lang))).join(', ')
}

/** Vakti i radhës që ngrihet në krye të Ushqimit: dita e sotme dhe vakti pa shënuar (V149). */
export function hoistedNext(day: NutritionDay): MealSlot | null {
  return day.isToday && day.next && day.next.status === 'next' ? day.next : null
}
