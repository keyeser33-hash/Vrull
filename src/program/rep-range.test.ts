import { repRangeText } from './rep-range'

const n = (value: number) => String(value)

it('intervali i përsëritjeve: "9–11", "10" (jo "10–10"), "8+", "20–30+", "10+"', () => {
  expect(repRangeText({ min: 9, max: 11 }, n)).toBe('9–11')
  expect(repRangeText({ min: 10, max: 10 }, n)).toBe('10')
  expect(repRangeText({ min: 8, max: null }, n)).toBe('8+')
  expect(repRangeText({ min: 20, max: 30, beyond: true }, n)).toBe('20–30+')
  expect(repRangeText({ min: 10, max: 10, beyond: true }, n)).toBe('10+')
})
