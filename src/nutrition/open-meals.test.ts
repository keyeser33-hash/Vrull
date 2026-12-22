import { dueMeals, plannedDueMeals, type OpenMealInput } from './open-meals'

const meal = (status: OpenMealInput['status'], minutes: number, items = 1) => ({ status, minutes, template: Array(items).fill(null) })

describe('vaktet që presin (V172)', () => {
  const meals = [meal('done', 480), meal('skipped', 600), meal('missed', 780), meal('missed', 900, 0), meal('next', 1200), meal('todo', 1380)]

  it('të hapura me orën e ardhur; me ushqime në plan për "Krejt si në plan"', () => {
    expect(dueMeals(meals, 1200).map((entry) => entry.minutes)).toEqual([780, 900, 1200])
    expect(plannedDueMeals(meals, 1200).map((entry) => entry.minutes)).toEqual([780, 1200])
  })

  it('një ditë e kaluar: të gjitha', () => {
    expect(plannedDueMeals(meals, Infinity).map((entry) => entry.minutes)).toEqual([780, 1200, 1380])
  })
})
