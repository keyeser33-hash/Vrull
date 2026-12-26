// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cite } from './cite'
import type { GuideFile } from './exercise-guides'

const dir = fileURLToPath(new URL('./guides', import.meta.url))
const guides = readdirSync(dir).flatMap((file) => (JSON.parse(readFileSync(join(dir, file), 'utf8')) as GuideFile).guides)
const texts = guides.flatMap((guide) => [...guide.tips.map((tip) => tip.who), ...Object.values(guide.sources).map((source) => source.label)])

// Fjalë shqip që s'kanë ë/ç (ose mund të dalin pa to); emrat e njerëzve nuk janë këtu.
const ALBANIAN = /(?<![\p{L}])(dhe|autori|studimi|videos|lexuar|orkestruesi|kanali|profesor|universiteti|universitetit|kabllo|ushtrimet|bicepsit|nga|nr|janar|shkurt|prill|qershor|korrik|gusht|shtator|tetor|dhjetor)(?![\p{L}])/iu

describe('burimet e udhëzuesve (V225g)', () => {
  it('në anglisht asnjë udhëzues nuk mban fjalë shqip', () => {
    expect(texts.length).toBeGreaterThan(300)
    expect(texts.map((text) => cite(text, 'en')).filter((text) => /[ëçËÇ]/.test(text) || ALBANIAN.test(text))).toEqual([])
  })

  it('shqipja mbetet si është ruajtur', () => {
    expect(texts.filter((text) => cite(text, 'sq') !== text)).toEqual([])
  })

  it('format e zakonshme', () => {
    expect(cite('Faigenbaum dhe Westcott', 'en')).toBe('Faigenbaum and Westcott')
    expect(cite('Androulakis Korakakis dhe kolegët, 2023', 'en')).toBe('Androulakis Korakakis et al., 2023')
    expect(cite('Jim Stoppani, PhD · autori i Shortcut to Size (Bench Press Master Class)', 'en')).toBe('Jim Stoppani, PhD · author of Shortcut to Size (Bench Press Master Class)')
  })
})
