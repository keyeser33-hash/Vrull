// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Roja e njësisë së peshës (V115, SPEC §0.3l): asnjë ekran nuk e shkruan "kg" vetë dhe nuk shumëzon me 0,4536
// ose 2,2046; pesha formatohet dhe kthehet vetëm te `src/lib/weight-unit.ts` (`formatWeight`, `toKg`, `fromKg`).
// Një peshë që del me `fmt.unit(…, 'kg')` do të mbetej në kg kur përdoruesi zgjedh lb.

// Përjashtimet e arsyetuara: rreshti i skedarit, pjesa e rreshtit që lejohet.
const ALLOWED: Record<string, string[]> = {
  // Lista e blerjes: gramë ushqimi që kalojnë në kg kur janë mbi 1000 (ushqimi mbetet metrik).
  'src/routes/shopping-list.tsx': ["fmt.unit(amount.grams / 1000, 'kg')"],
  // Shufra dhe disqet janë në kg; me lb ndarja e disqeve nuk tregohet (session-keypad.tsx).
  'src/routes/session-keypad.tsx': ["fmt.unit(barKg, 'kg')", "fmt.unit(option, 'kg')"],
}

const root = fileURLToPath(new URL('../..', import.meta.url))
const DIRS = ['src/routes', 'src/share', 'src/progress', 'src/components', 'src/today', 'src/lib']
// `fmt.unit(…, 'kg')` edhe me kllapa brenda, "kg" si tekst JSX (`>kg<`) ose pas një vlere në template (`} kg`).
const FORBIDDEN = [/fmt\.unit\(.*,\s*'kg'\s*(,|\))/, /\bunit="kg"/, />\s*kg\s*</, /\}\s?kg\b/, /0\.4536|2\.2046|0\.45359|2\.20462/]
// Vendi i vetëm që kthen njësitë.
const OWNER = 'src/lib/weight-unit.ts'

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) yield* sources(full)
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) yield full
  }
}

describe('roja e njësisë së peshës', () => {
  it('asnjë ekran nuk formaton ose konverton peshën jashtë src/lib/weight-unit.ts', () => {
    const found: string[] = []
    for (const dir of DIRS) {
      for (const file of sources(join(root, dir))) {
        const name = relative(root, file).replaceAll('\\', '/')
        if (name === OWNER) continue
        readFileSync(file, 'utf8')
          .split('\n')
          .forEach((line, index) => {
            if (!FORBIDDEN.some((pattern) => pattern.test(line))) return
            const allowed = ALLOWED[name]
            if (allowed?.some((text) => line.includes(text))) return
            found.push(`${name}:${index + 1}: ${line.trim()}`)
          })
      }
    }
    expect(found, 'përdor formatWeight / toKg / fromKg nga @/lib/weight-unit').toEqual([])
  })

  it('modelet kapin format e njohura', () => {
    const caught = (line: string) => FORBIDDEN.some((pattern) => pattern.test(line))
    expect(caught("fmt.unit(Math.round(x), 'kg')")).toBe(true)
    expect(caught('<span className="type-caption">kg</span>')).toBe(true)
    expect(caught('`${weight} kg`')).toBe(true)
    expect(caught("fmt.unit(cm, 'cm')")).toBe(false)
    expect(caught("t('x', { kg: 5 })")).toBe(false)
  })

  it('përjashtimet ekzistojnë ende (lista nuk mban skedarë të vjetër)', () => {
    for (const [name, texts] of Object.entries(ALLOWED)) for (const text of texts) expect(readFileSync(join(root, name), 'utf8')).toContain(text)
  })
})
