import { i18nFor } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'
import { EMPTY, NOVEMBER } from './report-fixture'
import { monthName, monthRangeText, monthTitle, reportSections } from './sections'

// Tekstet e raportit mujor (V120): të njëjtat te faqja dhe te PDF-ja, në gjuhën e app-it, numrat me `fmt` dhe
// peshat me njësinë e përdoruesit (V115).

const sq = i18nFor('sq')
const en = i18nFor('en')
/** Hapësira që nuk thyhet: mes numrit dhe njësisë dhe te mijëshet e shqipes. */
const _ = '\u00A0'

describe('tekstet e raportit', () => {
  afterEach(() => weightUnit.set('kg'))

  it('titulli, emri i muajit dhe periudha', () => {
    expect(monthTitle(sq, '2026-11')).toBe('Nëntor 2026')
    expect(monthTitle(en, '2026-11')).toBe('November 2026')
    expect(monthName(sq, '2026-01')).toBe('Janari')
    expect(monthRangeText(sq, NOVEMBER)).toBe('1–30 nëntor 2026')
    expect(monthRangeText(en, NOVEMBER)).toBe('1–30 November 2026')
    expect(monthRangeText(sq, { first: '2026-12-01', until: '2026-12-03', current: true })).toBe('1–3 dhjetor 2026, deri sot')
    expect(monthRangeText(en, { first: '2026-12-01', until: '2026-12-01', current: true })).toBe('1 December 2026, so far')
  })

  it('pjesët e nëntorit në shqip, me rendin e raportit', () => {
    const sections = reportSections(NOVEMBER, sq)
    expect(sections.map((section) => section.title)).toEqual(['Stërvitja', 'Trupi', 'Ushqimi', 'Kardio', 'Zakonet', 'Gatishmëria'])
    const [training, body, food, cardio, habits, readiness] = sections
    expect(training.stats).toEqual([
      { value: '4', label: 'stërvitje', accent: true },
      { value: '15', label: 'sete pune' },
      { value: '4,4', label: 'orë' },
      { value: `11${_}880`, label: 'vëllimi, kg' },
      { value: '5', label: 'rekorde' },
    ])
    expect(training.rowsTitle).toBe('e1RM dhe ndryshimi në 28 ditë')
    expect(training.rows).toEqual([
      { name: 'Bench Press', value: `84 → 86,7${_}kg`, detail: `7 sete · +2,7${_}kg` },
      { name: 'Squat', value: `106,7 → 114${_}kg`, detail: `5 sete · +7,3${_}kg` },
      { name: 'Romanian Deadlift', value: `98 → 105${_}kg`, detail: `2 sete · +7${_}kg` },
    ])
    expect(body.stats).toEqual([
      { value: `88,2${_}kg`, label: 'mesatarja e javës së parë' },
      { value: `87${_}kg`, label: 'mesatarja e javës së fundit' },
      { value: `−1,2${_}kg`, label: 'ndryshimi' },
    ])
    expect(body.rowsTitle).toBe('Matjet që ndryshuan')
    expect(body.rows).toEqual([
      { name: '% e yndyrës', value: `18 → 17,5${_}%`, detail: `−0,5${_}%` },
      { name: 'Beli', value: `86 → 84,5${_}cm`, detail: `−1,5${_}cm` },
      { name: 'Krahu, ana tjetër', value: `38 → 38,5${_}cm`, detail: `+0,5${_}cm` },
    ])
    expect(food.stats).toEqual([
      { value: '3', label: 'ditë të shënuara nga 30' },
      { value: `2${_}500`, label: `kcal në ditë, objektivi 3${_}100` },
      { value: `160${_}g`, label: `proteinë në ditë, objektivi 176${_}g` },
      { value: '2', label: 'ditë me ujin e plotë' },
    ])
    expect(cardio.stats).toEqual([
      { value: '75', label: 'minuta' },
      { value: '2', label: 'seanca' },
    ])
    expect(habits.stats).toEqual([
      { value: '25', label: 'të kryera nga 47 të planifikuara' },
      { value: '53%', label: 'e planit' },
    ])
    expect(readiness.stats).toEqual([{ value: '76%', label: 'mesatarja e 2 ditëve' }])
  })

  it('në anglisht', () => {
    const [training, body, food, , habits, readiness] = reportSections(NOVEMBER, en)
    expect(training.title).toBe('Training')
    expect(training.stats.map((stat) => `${stat.value} ${stat.label}`)).toEqual(['4 workouts', '15 working sets', '4.4 hours', '11,880 volume, kg', '5 records'])
    expect(training.rows[0]).toEqual({ name: 'Bench Press', value: `84 → 86.7${_}kg`, detail: `7 sets · +2.7${_}kg` })
    expect(body.stats.map((stat) => stat.label)).toEqual(['first week average', 'last week average', 'change'])
    expect(body.rows[1].name).toBe('Waist')
    expect(food.stats.map((stat) => stat.label)).toEqual(['days logged of 30', 'kcal a day, target 3,100', `protein a day, target 176${_}g`, 'days with full water'])
    expect(habits.stats[0].label).toBe('done of 47 planned')
    expect(readiness.stats[0].label).toBe('average of 2 days')
  })

  it('me lb (V115): vëllimi, e1RM dhe pesha në lb; perimetrat mbeten në cm', () => {
    weightUnit.set('lb')
    const [training, body] = reportSections(NOVEMBER, sq)
    expect(training.stats[3]).toEqual({ value: `26${_}191`, label: 'vëllimi, lb' })
    expect(training.rows[0].value).toBe(`185,2 → 191,1${_}lb`)
    expect(body.stats[0].value).toBe(`194,4${_}lb`)
    expect(body.rows[1].value).toBe(`86 → 84,5${_}cm`)
  })

  it('pa asnjë krahasim titulli i ushtrimeve thotë vetëm "e1RM"', () => {
    const report = { ...EMPTY, training: { sessions: 1, workSets: 3, minutes: 45, volumeKg: 900, records: 0, muscles: [], lifts: [{ exerciseId: 'bench', name: 'Bench Press', sets: 3, startKg: null, endKg: 94 }] } }
    expect(reportSections(report, sq)[0].rowsTitle).toBe('e1RM')
    expect(reportSections(report, en)[0].rowsTitle).toBe('e1RM')
  })

  it('pa kohë të matur (stërvitje të shënuara pas faktit) nuk ka "0 minuta" (V250c)', () => {
    const report = { ...EMPTY, training: { sessions: 2, workSets: 6, minutes: 0, volumeKg: 900, records: 0, muscles: [], lifts: [] } }
    expect(reportSections(report, sq)[0].stats.map((stat) => stat.label)).toEqual(['stërvitje', 'sete pune', 'vëllimi, kg', 'rekorde'])
    expect(reportSections(report, en)[0].stats.map((stat) => stat.label).join(' ')).not.toMatch(/minute|hour/)
  })

  it('ndryshimi i peshës merr shenjën nga vlera e treguar, në kg dhe në lb', () => {
    const withWeights = (startKg: number, endKg: number, firstKg: number, lastKg: number) => ({
      ...EMPTY,
      training: { sessions: 1, workSets: 3, minutes: 45, volumeKg: 900, records: 0, muscles: [], lifts: [{ exerciseId: 'bench', name: 'Bench Press', sets: 3, startKg, endKg }] },
      body: { weight: { first: { monday: '2026-11-02', averageKg: firstKg }, last: { monday: '2026-11-30', averageKg: lastKg } }, measurements: [] },
    })
    const change = (report: ReturnType<typeof withWeights>) => {
      const [training, body] = reportSections(report, sq)
      return { lift: training.rows[0].detail, weight: body.stats[2].value }
    }
    // 0,04 kg: në kg del zero pa shenjë; në lb është 0,088 lb, që del "+0,1 lb".
    expect(change(withWeights(80, 80.04, 80, 80.04))).toEqual({ lift: '3 sete', weight: `0${_}kg` })
    weightUnit.set('lb')
    expect(change(withWeights(80, 80.04, 80, 80.04))).toEqual({ lift: `3 sete · +0,1${_}lb`, weight: `+0,1${_}lb` })
    // 0,02 kg = 0,044 lb: zero pa shenjë në lb.
    expect(change(withWeights(80, 80.02, 80, 80.02))).toEqual({ lift: '3 sete', weight: `0${_}lb` })
    expect(change(withWeights(80, 79.96, 80, 79.96)).weight).toBe(`−0,1${_}lb`)
    weightUnit.set('kg')
    expect(change(withWeights(80, 80.04, 80, 79.96)).weight).toBe(`0${_}kg`)
    expect(change(withWeights(80, 82.7, 88, 86.8)).weight).toBe(`−1,2${_}kg`)
  })

  it('setet në javë për muskul (V244) dalin si pjesë më vete, me gjendjen kundrejt objektivit', () => {
    const report = { ...EMPTY, training: { sessions: 1, workSets: 3, minutes: 45, volumeKg: 900, records: 0, lifts: [], muscles: [{ group: 'shpina', sets: 12.5 }, { group: 'bicepsi', sets: 6 }] } }
    const section = reportSections(report, sq).find((entry) => entry.key === 'muscles')!
    expect(section.title).toBe('Sete në javë për muskul')
    expect(section.rows).toEqual([
      { name: 'Shpina', value: '12,5', detail: 'Në objektiv' },
      { name: 'Bicepsi', value: '6', detail: 'Nën objektiv' },
    ])
    expect(reportSections(report, en).find((entry) => entry.key === 'muscles')!.rows[0]).toEqual({ name: 'Back', value: '12.5', detail: 'On target' })
  })

  it('pjesët pa të dhëna nuk dalin; pjesët e pjesshme vetëm me atë që kanë', () => {
    expect(reportSections(EMPTY, sq)).toEqual([])
    const partial = reportSections(
      {
        ...EMPTY,
        training: { sessions: 1, workSets: 3, minutes: 45, volumeKg: 900, records: 0, muscles: [], lifts: [{ exerciseId: 'bench', name: 'Bench Press', sets: 3, startKg: 80, endKg: 80 }] },
        body: { weight: { first: { monday: '2026-09-07', averageKg: 88 }, last: null }, measurements: [] },
        food: { loggedDays: 0, averageKcal: null, averageProteinG: null, targetKcal: null, targetProteinG: null, waterDays: 1, waterLoggedDays: 2 },
      },
      sq,
    )
    expect(partial.map((section) => section.title)).toEqual(['Stërvitja', 'Trupi', 'Ushqimi'])
    expect(partial[0].stats[2]).toEqual({ value: '45', label: 'minuta' })
    // Një seancë: e1RM pa shigjetë.
    expect(partial[0].rows).toEqual([{ name: 'Bench Press', value: `80${_}kg`, detail: '3 sete' }])
    expect(partial[1]).toMatchObject({ stats: [{ value: `88${_}kg`, label: 'mesatarja e javës' }], rows: [] })
    expect(partial[2].stats).toEqual([{ value: '1', label: 'ditë me ujin e plotë' }])
  })
})
