import { i18nFor } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'
import type { DrawOp, Measure } from '@/share/week-card'
import { EMPTY, NOVEMBER } from './report-fixture'
import { PAGE, reportPages } from './pages'

// Faqet e PDF-së së raportit mujor (V120): A4 (595 × 842 pt) në 1190 × 1684 px, si karta e javës (tema OLED, shenja e
// Vrullit, `DrawOp`): kreu me shenjën, titulli i muajit në faqen e parë, pjesët me numrat dhe rreshtat, numri i faqes.
// Një pjesë që s'nxë kalon në faqen tjetër; asnjë tekst jashtë kufijve.

/** Gjerësia e përafërt: 0,5 em për shkronjë (fonti nuk ngarkohet në jsdom). */
const measure: Measure = (text, font, spacing = 0) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
  return Array.from(text).length * size * 0.5 + spacing * Math.max(Array.from(text).length - 1, 0)
}

const texts = (ops: DrawOp[]) => ops.flatMap((op) => (op.kind === 'text' ? [op.text] : []))
const MARGIN = 80

function inside(ops: DrawOp[]) {
  for (const op of ops) {
    if (op.kind === 'text') {
      const width = measure(op.text, op.font, op.letterSpacing)
      const [left, right] = op.align === 'left' ? [op.x, op.x + width] : [op.x - width, op.x]
      expect(left, op.text).toBeGreaterThanOrEqual(MARGIN - 0.01)
      expect(right, op.text).toBeLessThanOrEqual(PAGE.width - MARGIN + 0.01)
      expect(op.y, op.text).toBeGreaterThan(MARGIN)
      expect(op.y, op.text).toBeLessThanOrEqual(PAGE.height - MARGIN + 0.01)
    } else if (op.kind === 'fill' || op.kind === 'speed-lines') {
      expect(op.x + op.w).toBeLessThanOrEqual(PAGE.width)
      expect(op.y + op.h).toBeLessThanOrEqual(PAGE.height)
    }
  }
}

describe('faqet e raportit', () => {
  it('madhësia A4 dhe faqja e parë: shenja, VRULL, periudha, titulli i muajit', () => {
    expect(PAGE.width / PAGE.height).toBeCloseTo(595 / 842, 3)
    const pages = reportPages(NOVEMBER, i18nFor('sq'), measure)
    expect(pages.length).toBeGreaterThan(1)
    for (const ops of pages) {
      expect(ops[0]).toEqual({ kind: 'fill', x: 0, y: 0, w: PAGE.width, h: PAGE.height, color: 'background' })
      expect(ops.filter((op) => op.kind === 'mark')).toHaveLength(1)
      inside(ops)
    }
    const first = texts(pages[0])
    expect(first.slice(0, 4)).toEqual(['VRULL', '1–30 nëntor 2026', 'RAPORTI I MUAJIT', 'NËNTORI 2026'])
    expect(pages.map((ops) => texts(ops).at(-1))).toEqual(pages.map((_, index) => `Faqja ${index + 1} nga ${pages.length}`))
  })

  it('pjesët me radhë, titujt me shkronja të mëdha, numrat dhe rreshtat; prushi vetëm te stërvitjet', () => {
    const pages = reportPages(NOVEMBER, i18nFor('sq'), measure)
    const all = pages.flatMap(texts)
    const titles = ['STËRVITJA', 'TRUPI', 'USHQIMI', 'KARDIO', 'ZAKONET', 'GATISHMËRIA'].map((title) => all.indexOf(title))
    expect(titles.every((index) => index > 0)).toBe(true)
    expect([...titles].sort((a, b) => a - b)).toEqual(titles)
    for (const text of ['4', 'stërvitje', '15', 'sete pune', '4,4', 'orë', 'Bench Press', '84 → 86,7\u00A0kg', '7 sete · +2,7\u00A0kg', '88,2\u00A0kg', 'Beli', '53%', '76%']) {
      expect(all).toContain(text)
    }
    const ember = pages.flatMap((ops) => ops.filter((op) => op.kind === 'text' && op.color === 'ember'))
    expect(ember).toEqual([expect.objectContaining({ text: '4' })])
  })

  it('një pjesë që s\'nxë kalon në faqen tjetër, pa dalë nga fundi i faqes', () => {
    const many = {
      ...NOVEMBER,
      body: {
        ...NOVEMBER.body!,
        measurements: (['neck_cm', 'shoulders_cm', 'chest_cm', 'waist_cm', 'hips_cm', 'arm_left_cm', 'arm_right_cm', 'forearm_left_cm', 'forearm_right_cm', 'thigh_left_cm', 'thigh_right_cm', 'calf_left_cm', 'calf_right_cm', 'body_fat_pct'] as const).map(
          (key, index) => ({ key, from: 40 + index, to: 41 + index }),
        ),
      },
    }
    const pages = reportPages(many, i18nFor('sq'), measure)
    expect(pages.length).toBeGreaterThan(reportPages(NOVEMBER, i18nFor('sq'), measure).length)
    for (const ops of pages) inside(ops)
    // Çdo rresht matjeje del një herë.
    expect(pages.flatMap(texts).filter((text) => text.startsWith('Pulpa')).length).toBe(2)
  })

  it('me lb (V115): e1RM, vëllimi dhe pesha në lb; perimetrat në cm', () => {
    weightUnit.set('lb')
    try {
      const all = reportPages(NOVEMBER, i18nFor('sq'), measure).flatMap(texts)
      for (const text of ['185,2 → 191,1\u00A0lb', 'vëllimi, lb', '194,4\u00A0lb', '86 → 84,5\u00A0cm']) expect(all).toContain(text)
      expect(all.some((text) => text.includes('kg'))).toBe(false)
    } finally {
      weightUnit.set('kg')
    }
  })

  it('muaji pa të dhëna: një faqe me fjalinë; në anglisht', () => {
    const [only, ...rest] = reportPages(EMPTY, i18nFor('sq'), measure)
    expect(rest).toEqual([])
    expect(texts(only)).toEqual(['VRULL', '1–30 shtator 2026', 'RAPORTI I MUAJIT', 'SHTATORI 2026', 'Asnjë e dhënë për këtë muaj.', 'Faqja 1 nga 1'])
    const english = reportPages(NOVEMBER, i18nFor('en'), measure)
    expect(texts(english[0]).slice(0, 4)).toEqual(['VRULL', '1–30 November 2026', 'MONTHLY REPORT', 'NOVEMBER 2026'])
    expect(english.flatMap(texts)).toContain('TRAINING')
    expect(texts(english[0]).at(-1)).toBe(`Page 1 of ${english.length}`)
  })
})
