// Cilat vakte presin ende (V172): për "Mbyll ditën" dhe për njoftimin e mbrëmjes. Logjikë pa UI.

export interface OpenMealInput {
  status: 'done' | 'next' | 'todo' | 'missed' | 'skipped'
  /** Minutat nga mesnata e ditës së ushqimit, si te `mealSchedule`. */
  minutes: number
  /** Artikujt e planit për këtë vakt. */
  template: readonly unknown[]
}

/** Vakti është i mbyllur: i ngrënë ose i kapërcyer. */
export const isClosedMeal = (meal: Pick<OpenMealInput, 'status'>) => meal.status === 'done' || meal.status === 'skipped'

/** Vaktet e hapura që u ka ardhur ora. Për një ditë të kaluar `nowMinutes` është `Infinity`. */
export const dueMeals = <T extends Pick<OpenMealInput, 'status' | 'minutes'>>(meals: readonly T[], nowMinutes: number): T[] =>
  meals.filter((meal) => !isClosedMeal(meal) && meal.minutes <= nowMinutes)

/** Ato që "Krejt si në plan" mund t'i regjistrojë: të hapura, me orën e ardhur dhe me ushqime në plan. */
export const plannedDueMeals = <T extends OpenMealInput>(meals: readonly T[], nowMinutes: number): T[] => dueMeals(meals, nowMinutes).filter((meal) => meal.template.length > 0)
