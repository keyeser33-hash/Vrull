import { i18nFor } from '@/i18n'
import { rangeText } from './programme-format'

const { fmt } = i18nFor('sq')

it('një synim me një numër të vetëm nuk shkruhet "10–10"', () => {
  expect(rangeText(fmt, { kind: 'reps', min: 10, max: 10, beyond: false })).toBe('10')
  expect(rangeText(fmt, { kind: 'reps', min: 10, max: 10, beyond: true })).toBe('10+')
})
