// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { contrastRatio, readThemeTokens } from '@/lib/contrast'

// Widget-i "Vrull sot" (V155) vizatohet nga Android-i, jo nga CSS-i: ngjyrat e tij te `colors.xml` janë pasqyrë e
// tokenave OLED (gjithnjë OLED, si karta për ndarje). Kjo provë bie kur një token ndryshon dhe widget-i jo, ose kur
// teksti i tij del nën 4,5:1.

const css = readFileSync(new URL('../styles/globals.css', import.meta.url), 'utf8')
const oled = readThemeTokens(css).oled
const xml = readFileSync(new URL('../../android/app/src/main/res/values/colors.xml', import.meta.url), 'utf8')
const color = (name: string) => xml.match(new RegExp(`<color name="${name}">(#[0-9A-Fa-f]{6,8})</color>`))?.[1]?.toUpperCase()

const MIRROR: Record<string, string> = {
  widget_background: 'background',
  widget_border: 'border',
  widget_foreground: 'foreground',
  widget_muted: 'muted-foreground',
  widget_key: 'surface-2',
  widget_ember: 'ember',
  widget_on_ember: 'on-ember',
}

describe('ngjyrat e widget-it', () => {
  it.each(Object.entries(MIRROR))('%s është tokeni OLED %s', (name, token) => {
    expect(color(name)).toBe(oled[token]?.toUpperCase())
  })

  it('teksti mbi sfondin dhe mbi butonat ka të paktën 4,5:1', () => {
    const pairs = [
      ['widget_foreground', 'widget_background'],
      ['widget_muted', 'widget_background'],
      ['widget_on_ember', 'widget_ember'],
      ['widget_foreground', 'widget_key'],
    ]
    for (const [text, background] of pairs) expect({ text, ratio: contrastRatio(color(text)!, color(background)!) >= 4.5 }).toEqual({ text, ratio: true })
  })
})
