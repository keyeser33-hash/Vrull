import { waterTargetMl } from './water'

// Objektivi i ujit (V36) me shtesën e motit (V127) si parametër opsional.
describe('waterTargetMl', () => {
  it('pa shtesë mbetet objektivi i V36', () => {
    expect(waterTargetMl(80, 'rest')).toBe(2750)
    expect(waterTargetMl(80, 'training')).toBe(3250)
  })
  it('shtesa e motit mblidhet, e negativja nuk zbret', () => {
    expect(waterTargetMl(80, 'training', 500)).toBe(3750)
    expect(waterTargetMl(80, 'rest', 0)).toBe(2750)
    expect(waterTargetMl(80, 'rest', -250)).toBe(2750)
  })
})
