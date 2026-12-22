import { addFoodNowPath, addFoodPath, askedFoodDate, foodDayPath, mealNow } from './food-route'

const TODAY = '2026-12-22'

describe('dita te lidhjet e Ushqimit (V167a)', () => {
  it('data e kërkuar vlen kur ka formën VVVV-MM-DD dhe nuk kalon nesër', () => {
    expect(askedFoodDate('2026-12-20', TODAY)).toBe('2026-12-20')
    expect(askedFoodDate('2026-12-23', TODAY)).toBe('2026-12-23')
    expect(askedFoodDate(null, TODAY)).toBe(TODAY)
    expect(askedFoodDate('', TODAY)).toBe(TODAY)
    expect(askedFoodDate('dje', TODAY)).toBe(TODAY)
    expect(askedFoodDate('2026-12-2', TODAY)).toBe(TODAY)
    // Përtej sot + 1: kufiri i Ushqimit.
    expect(askedFoodDate('2027-01-05', TODAY)).toBe('2026-12-23')
  })

  it('shtegu e mban ditën vetëm kur nuk është sot, bashkë me parametrat e tjerë', () => {
    const today = { date: TODAY, isToday: true }
    const past = { date: '2026-12-20', isToday: false }
    expect(addFoodPath('lunch', today)).toBe('/ushqimi/shto/lunch')
    expect(addFoodPath('lunch', today, { barkod: '1' })).toBe('/ushqimi/shto/lunch?barkod=1')
    expect(addFoodPath('lunch', past)).toBe('/ushqimi/shto/lunch?data=2026-12-20')
    expect(addFoodPath('lunch', past, { barkod: '1' })).toBe('/ushqimi/shto/lunch?data=2026-12-20&barkod=1')
    expect(new URLSearchParams(addFoodPath('lunch', past, { q: 'dy vezë & kos' }).split('?')[1]).get('q')).toBe('dy vezë & kos')
    expect(foodDayPath(today)).toBe('/ushqimi')
    expect(foodDayPath(past)).toBe('/ushqimi?data=2026-12-20')
  })
})

describe('vakti pa zgjedhje (fusha "Çfarë hëngre?" dhe shkurtorja "Shto ushqim", V193)', () => {
  const meals = [{ meal: 'breakfast_1' as const }, { meal: 'lunch' as const }, { meal: 'dinner' as const }]

  it('i radhësi; pas vaktit të fundit, i fundit i ditës; pa vakte asnjë', () => {
    expect(mealNow({ next: { meal: 'lunch' }, meals })).toBe('lunch')
    expect(mealNow({ next: null, meals })).toBe('dinner')
    expect(mealNow({ next: null, meals: [] })).toBeNull()
  })

  it('hap vendin ku shkruhet ushqimi, ose Ushqimin kur dita nuk ka vakte', () => {
    const today = { date: TODAY, isToday: true }
    expect(addFoodNowPath({ ...today, next: { meal: 'lunch' }, meals })).toBe('/ushqimi/shto/lunch')
    expect(addFoodNowPath({ ...today, next: null, meals })).toBe('/ushqimi/shto/dinner')
    expect(addFoodNowPath({ ...today, next: null, meals: [] })).toBe('/ushqimi')
  })
})
