import { dayRemaining } from './remaining'

// Sa mbetet gjatë shtimit (V150): objektivat − të shënuarat − shporta, një rrumbullakim në fund.
const macros = (kcal: number, proteinG: number) => ({ kcal, proteinG, carbsG: 0, fatG: 0 })
const targets = macros(3200, 180)

describe('dayRemaining', () => {
  it('pa objektiva nuk ka rresht', () => {
    expect(dayRemaining(null, macros(500, 30), macros(100, 10))).toBeNull()
  })

  it('shporta bosh: objektivat pa të shënuarat', () => {
    expect(dayRemaining(targets, macros(152, 10), macros(0, 0))).toEqual({ kcal: 3048, proteinG: 170, overKcal: null, proteinClosed: false })
  })

  it('me shportë: zbritet edhe totali i shportës, rrumbullakimi vetëm në fund', () => {
    // 3200 − 100,4 − 50,4 = 3049,2; 180 − 4,4 − 5,4 = 170,2
    expect(dayRemaining(targets, macros(100.4, 4.4), macros(50.4, 5.4))).toEqual({ kcal: 3049, proteinG: 170, overKcal: null, proteinClosed: false })
    // 0,5 rrumbullakoset lart njësoj sa herë
    expect(dayRemaining(macros(1000, 100), macros(0.25, 0.25), macros(0.25, 0.25))?.kcal).toBe(1000)
    expect(dayRemaining(macros(1000, 100), macros(0, 0), macros(0.5, 0.5))).toMatchObject({ kcal: 1000, proteinG: 100 })
  })

  it('mbi objektiv: kalorit e tepërta, pa të mbetura', () => {
    expect(dayRemaining(targets, macros(3000, 100), macros(320, 20))).toMatchObject({ kcal: -120, overKcal: 120 })
  })

  it('kalorit saktësisht në objektiv nuk janë "mbi"', () => {
    expect(dayRemaining(targets, macros(3000, 100), macros(200, 0))).toMatchObject({ kcal: 0, overKcal: null })
  })

  it('proteina e mbyllur kur mbetja është ≤ 0', () => {
    expect(dayRemaining(targets, macros(1000, 150), macros(0, 30))).toMatchObject({ proteinG: 0, proteinClosed: true })
    expect(dayRemaining(targets, macros(1000, 150), macros(0, 45))).toMatchObject({ proteinG: -15, proteinClosed: true })
  })
})
