import { i18nFor, NBSP } from '@/i18n'
import { gramsText, kcalText, macrosLine, parseAmount, parseGrams, relativeTime } from './nutrition-format'

// Tekstet e ushqimit në të dyja gjuhët: mijëshet sipas gjuhës (2 900 / 2,900), gramët me hapësirë që
// nuk thyhet, makrot dhe koha relative e vaktit nga katalogu.

const sq = i18nFor('sq')
const en = i18nFor('en')

describe('tekstet e ushqimit', () => {
  it('kcal pa presje dhjetore, me mijëshet e gjuhës', () => {
    expect(kcalText(sq, 1487.4)).toBe(`1${NBSP}487`)
    expect(kcalText(en, 3625)).toBe('3,625')
    expect(kcalText(sq, 495.2)).toBe('495')
    expect(kcalText(en, 0)).toBe('0')
  })

  it('gramët pa zero të tepërta, me presjen e gjuhës', () => {
    expect(gramsText(sq, 142)).toBe(`142${NBSP}g`)
    expect(gramsText(sq, 13.5)).toBe(`13,5${NBSP}g`)
    expect(gramsText(en, 13.5)).toBe(`13.5${NBSP}g`)
  })

  it('makrot në një rresht', () => {
    const macros = { kcal: 495, proteinG: 40.2, carbsG: 61.6, fatG: 9.4 }
    // Numri, njësia dhe fjala nuk ndahen në dy rreshta (pamja në 390 px, vala 0.35).
    expect(macrosLine(sq, macros)).toBe(`40${NBSP}g${NBSP}proteinë · 62${NBSP}g${NBSP}karbo · 9${NBSP}g${NBSP}yndyrë`)
    expect(macrosLine(en, macros)).toBe(`40${NBSP}g${NBSP}protein · 62${NBSP}g${NBSP}carbs · 9${NBSP}g${NBSP}fat`)
  })

  it('koha relative e vaktit', () => {
    const now = 12 * 60 + 40
    const at = (hours: number, minutes: number) => hours * 60 + minutes
    expect(relativeTime(sq, at(13, 0), now)).toBe(`pas 20${NBSP}min`)
    expect(relativeTime(sq, at(12, 40), now)).toBe('tani')
    expect(relativeTime(sq, at(15, 30), now)).toBe('pas 2 orë 50 min')
    expect(relativeTime(sq, at(14, 40), now)).toBe('pas 2 orë')
    expect(relativeTime(sq, at(12, 10), now)).toBe(`para 30${NBSP}min`)
    expect(relativeTime(en, at(13, 0), now)).toBe(`in 20${NBSP}min`)
    expect(relativeTime(en, at(13, 40), now)).toBe('in 1 hr')
    expect(relativeTime(en, at(15, 30), now)).toBe('in 2 hr 50 min')
    expect(relativeTime(en, at(12, 10), now)).toBe(`30${NBSP}min ago`)
    expect(relativeTime(en, at(12, 40), now)).toBe('now')
    // Brenda ditës së ushqimit (V207): vakti i 00:30 është minuta 1470, edhe kur ora është 23:45 ose 00:20.
    expect(relativeTime(sq, 1470, at(23, 45))).toBe(`pas 45${NBSP}min`)
    expect(relativeTime(sq, 1470, 1440 + 20)).toBe(`pas 10${NBSP}min`)
    expect(relativeTime(en, 1470, at(22, 30))).toBe('in 2 hr')
  })

  it('gramët e shkruar: presje ose pikë dhjetore, mijëshet e të dyja gjuhëve', () => {
    expect(parseAmount('0')).toBe(0)
    expect(parseAmount('0,0')).toBe(0)
    expect(parseAmount('1,5')).toBe(1.5)
    expect(parseAmount('-1')).toBeNull()
    expect(parseGrams('0')).toBeNull()
    expect(parseGrams('40')).toBe(40)
    expect(parseGrams('12,5')).toBe(12.5)
    expect(parseGrams('12.5')).toBe(12.5)
    expect(parseGrams(`1${NBSP}200`)).toBe(1200)
    expect(parseGrams('1 200')).toBe(1200)
    expect(parseGrams('1,200')).toBe(1200)
    expect(parseGrams('1,200.5')).toBe(1200.5)
    expect(parseGrams('')).toBeNull()
    expect(parseGrams('abc')).toBeNull()
    expect(parseGrams('-5')).toBeNull()
  })
})
