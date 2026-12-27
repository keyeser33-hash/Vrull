import { describe, expect, it } from 'vitest'
import { proteinChange } from './swap'

describe('"Ndërro" (V260d)', () => {
  it('pak gramë nga hapat e porcionit janë e njëjta proteinë', () => {
    expect(proteinChange(46.5, 45.5)).toBe(0)
    expect(proteinChange(46.5, 50)).toBe(0)
    expect(proteinChange(10, 13)).toBe(0)
  })
  it('më shumë se kaq thuhet, me shenjë', () => {
    expect(proteinChange(46.5, 13)).toBe(-34)
    expect(proteinChange(46.5, 61)).toBe(14)
  })
})
