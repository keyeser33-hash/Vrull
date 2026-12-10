import catalog from '@/catalog/data/foods-common.json'
import { MEAL_SETS } from '@/data/schedule-settings'
import { planTotals, withinPlanTargets } from './my-plan'
import { scaleVrullPlan, VRULL_FOODS, VRULL_MEALS, vrullKey, vrullPlan, vrullRole } from './vrull-plan'

// Plani i Vrullit (V106): ushqimet janë ato të Listës së Vrullit, dhe plani bie te objektivat nga 1 600 deri 3 200
// kcal për 3, 4 dhe 5 vakte, në ditën e pushimit dhe të stërvitjes.

const fields = catalog.fields as string[]
const col = (name: string) => fields.indexOf(name)
const rows = new Map((catalog.rows as unknown[][]).map((row) => [`${catalog.idPrefixes[row[col('source')] as number]}${row[col('source_id')]}`, row]))

describe('Plani i Vrullit', () => {
  it('çdo ushqim ka emrin dhe vlerat e rreshtit të vet te Lista e Vrullit', () => {
    for (const [key, food] of Object.entries(VRULL_FOODS)) {
      const row = rows.get(food.catalogId)
      expect(row, key).toBeDefined()
      expect([row![col('name_sq')], row![col('name_en')], row![col('kcal')], row![col('protein_g')], row![col('carbs_g')], row![col('fat_g')]], key).toEqual([
        food.name,
        food.nameEn,
        food.kcal,
        food.proteinG,
        food.carbsG,
        food.fatG,
      ])
    }
  })

  it('vaktet përdorin vetëm ushqimet e planit', () => {
    for (const items of Object.values(VRULL_MEALS)) for (const item of items ?? []) expect(VRULL_FOODS[item.food]).toBeDefined()
    expect(vrullKey('vrull:egg')).toBe('egg')
    expect(vrullKey('jim:egg')).toBeNull()
    expect(vrullKey('vrull:salmon')).toBeNull()
  })

  // Objektivat e provës: proteina 1,6–2,2 g/kg për 50–100 kg, yndyra 25–30% e kalorive.
  const GRID = [
    [1600, 110, 0.3],
    [2000, 130, 0.28],
    [2400, 150, 0.27],
    [2800, 170, 0.26],
    [3200, 190, 0.25],
  ] as const

  for (const count of [3, 4, 5] as const) {
    for (const training of [false, true]) {
      it(`${count} vakte, ${training ? 'ditë stërvitjeje' : 'ditë pushimi'}: kaloritë ±5% dhe proteina ±10 g nga 1 600 deri 3 200 kcal`, () => {
        const meals = training ? [...MEAL_SETS[count], 'pre_workout' as const, 'post_workout' as const] : MEAL_SETS[count]
        for (const [kcal, proteinG, fatShare] of GRID) {
          const fatG = (kcal * fatShare) / 9
          const target = { kcal, proteinG, fatG, carbsG: (kcal - proteinG * 4 - fatG * 9) / 4 }
          const base = vrullPlan(meals)
          const { meals: scaled, totals } = scaleVrullPlan(base, target)
          // Me tri vakte e 3 200 kcal nuk futet nën 350 g për ushqim (V145, 18): mbetet mungesë, jo porcione më të mëdha.
          const short = count === 3 && !training && kcal === 3200
          if (short) expect(totals.kcal).toBeLessThan(target.kcal)
          else expect(withinPlanTargets(totals, target), `${kcal} kcal: ${Math.round(totals.kcal)} kcal, ${Math.round(totals.proteinG)} g`).toBe(true)
          // Kaloritë e Listës kundrejt 4·P + 4·K + 9·Y: brenda 10% (karbohidratet e disa burimeve janë pa fibrat).
          const atwater = totals.proteinG * 4 + totals.carbsG * 4 + totals.fatG * 9
          expect(Math.abs(atwater - totals.kcal) / totals.kcal).toBeLessThanOrEqual(0.1)
          // Asnjë porcion bosh; perimet si në plan, mjalti dhe molla jo mbi të; mishi, vezët dhe kosi jo nën 0,4×.
          scaled.forEach((meal, mealIndex) =>
            meal.items.forEach((item, itemIndex) => {
              expect(item.grams).toBeLessThanOrEqual(350 + 1e-9)
              const from = base[mealIndex].items[itemIndex]
              expect(item.count).toBeGreaterThan(0)
              if (vrullRole(item) === 'fixed') expect(item.count, `${kcal} ${item.food}`).toBe(from.count)
              if (vrullRole(item) === 'sweet') expect(item.count, `${kcal} ${item.food}`).toBeLessThanOrEqual(from.count)
              if (vrullRole(item) === 'protein') expect(item.count, `${kcal} ${item.food}`).toBeGreaterThanOrEqual(from.count * 0.4 - from.step)
              if (vrullRole(item) === 'carbs') expect(item.count, `${kcal} ${item.food}`).toBeLessThanOrEqual(from.count * 2.5 + from.step)
            }),
          )
        }
      })
    }
  }

  it('plani bazë me 5 vakte është rreth 2 200 kcal dhe 160 g proteinë', () => {
    const totals = planTotals(vrullPlan(MEAL_SETS[5]))
    expect(Math.round(totals.kcal / 100) * 100).toBe(2200)
    expect(Math.round(totals.proteinG / 10) * 10).toBe(160)
  })
})
