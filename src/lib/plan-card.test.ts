import { planCard } from './plan-card'

describe('karta e Planit tim te Ushqimi', () => {
  afterEach(() => window.localStorage.clear())

  it('shfaqet derisa përdoruesi të shtypë "Jo tani"; pastaj nuk kthehet', () => {
    expect(planCard.dismissed()).toBe(false)
    planCard.dismiss()
    expect(planCard.dismissed()).toBe(true)
    expect(window.localStorage.getItem('th-plan-card')).toBe('1')
  })
})
