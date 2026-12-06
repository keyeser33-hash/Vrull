import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'

// Progresi › Forca kundrejt garuesve (V121) me store të vërtetë: rreshtat me brezin, grupi i krahasimit,
// shënimi me burimin, njësia e peshës dhe anglishtja; pa peshë trupi ose pa ushtrimet e garës nuk del.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`strength-norms-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const NOW = new Date('2026-12-06T12:00:00')
// `fmt.unit` vendos hapësirën që nuk thyhet para njësisë.
const nb = (text: string) => text.replace(/ (kg|lb)\b/g, '\u00a0$1')
// Grupi i moshës ka lidhës fjalësh (U+2060) rreth vizës, që "18–35" të mos ndahet në dy rreshta.
const age = (text: string) => text.replace(/(\d+)–(\d+)/g, '$1\u2060–\u2060$2')
// Fshirja është e butë: çdo provë shkruan me id të reja.
let round = 0

async function reset() {
  for (const table of ['exercises', 'workout_sessions', 'set_logs', 'body_measurements', 'user_settings'] as const) {
    for (const row of await data.store.all(table)) await data.store.remove(table, row.id)
  }
}

async function seed({ weight = true, settings = true }: { weight?: boolean; settings?: boolean } = {}) {
  const { saveMeasurement } = await import('@/data/progress')
  const id = (name: string) => `${name}-${++round}`
  const [squat, bench, dead, session] = [id('squat'), id('bench'), id('dead'), id('w')]
  const exercises: [string, string, string][] = [
    [squat, 'Barbell_Full_Squat', 'Barbell Full Squat'],
    [bench, 'Barbell_Bench_Press_-_Medium_Grip', 'Barbell Bench Press - Medium Grip'],
    [dead, 'Barbell_Deadlift', 'Barbell Deadlift'],
  ]
  for (const [exerciseId, library, name] of exercises) await data.store.put('exercises', { id: exerciseId, library_id: library, name, equipment: 'barbell', tracking: 'weight_reps', primary_muscles: [] })
  await data.store.put('workout_sessions', { id: session, status: 'completed', started_at: '2026-12-01T17:00:00', ended_at: '2026-12-01T18:30:00', run: 1, week: 1 })
  // e1RM: squat 120 × 5 = 140; bench 90 × 5 = 105; deadlift 150 × 5 = 175.
  const sets: [string, number][] = [
    [squat, 120],
    [bench, 90],
    [dead, 150],
  ]
  for (const [index, [exercise, weightKg]] of sets.entries()) {
    await data.store.put('set_logs', { session_id: session, exercise_id: exercise, position: index, set_number: 1, weight_kg: weightKg, reps: 5, rir: 0, is_warmup: false, logged_at: `2026-12-01T17:1${index}:00` })
  }
  if (weight) await saveMeasurement(data.store, '2026-12-05', { weight_kg: 80 })
  if (settings) await data.store.put('user_settings', { sex: 'female', birth_year: 1990 })
}

async function renderSection() {
  const { StrengthNormsSection } = await import('./progress-strength-norms')
  render(<StrengthNormsSection />)
}

describe('Forca kundrejt garuesve', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await import('@/data/app-data')
  })
  afterAll(() => vi.useRealTimers())
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    language.set('sq')
    weightUnit.set('kg')
  })

  it('një rresht për çdo ushtrim gare, me brezin, e1RM-në dhe raportin; grupi nga profili dhe burimi', async () => {
    await seed()
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Forca kundrejt garuesve' })
    const rows = within(section).getAllByRole('listitem')
    // Gratë 36–59 (2026 − 1990): squat 1,75 ≥ 70 (1.73); bench 1,31 ≥ 90 (1.28); deadlift 2,19 ≥ 70 (2.13).
    expect(rows.map((row) => row.textContent)).toEqual(
      [
        'Barbell Full Squat70–90%e1RM 140 kg · 1,75 × pesha e trupit',
        'Barbell Bench Press - Medium GripMbi 90%e1RM 105 kg · 1,31 × pesha e trupit',
        'Barbell Deadlift70–90%e1RM 175 kg · 2,19 × pesha e trupit',
      ].map(nb),
    )
    expect(rows[1].querySelector('[data-band]')).toHaveAttribute('data-band', '5')
    expect(within(section).getByText(age('e1RM më i mirë i 8 javëve ÷ pesha e trupit, krahasuar me gratë 36–59 vjeç që garojnë pa pajisje.'))).toBeInTheDocument()
    expect(within(section).queryByText(/^Profili nuk ka/)).toBeNull()
    expect(within(section).getByText(/^Garuesit janë më të fortë se shumica e njerëzve në palestër, ndaj krahasimi është vetëm orientim\. Burimi: van den Hoek et al\. 2024, Normative data for the squat, bench press and deadlift exercises in powerlifting/)).toBeInTheDocument()
  })

  it('pa gjini dhe vit lindjeje: burrat 18–35, me rreshtin që e thotë; me lb e1RM del në lb', async () => {
    await seed({ settings: false })
    weightUnit.set('lb')
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Forca kundrejt garuesve' })
    // Burrat 18–35: squat 1,75 = decili 10 (brezi 10–30); bench 1,31 nën 30 (1.40); deadlift 2,19 mes 10 (2.03) dhe 30 (2.40).
    expect(within(section).getAllByRole('listitem').map((row) => row.textContent)).toEqual(
      [
        'Barbell Full Squat10–30%e1RM 308,6 lb · 1,75 × pesha e trupit',
        'Barbell Bench Press - Medium Grip10–30%e1RM 231,5 lb · 1,31 × pesha e trupit',
        'Barbell Deadlift10–30%e1RM 385,8 lb · 2,19 × pesha e trupit',
      ].map(nb),
    )
    expect(within(section).getByText(age('Profili nuk ka gjininë dhe vitin e lindjes: krahasuar me burrat 18–35 vjeç.'))).toBeInTheDocument()
  })

  it('në anglisht, pa asnjë tekst shqip', async () => {
    await seed({ settings: false })
    language.set('en')
    await renderSection()
    const section = await screen.findByRole('region', { name: 'Strength against lifters' })
    expect(within(section).getAllByRole('listitem')[0].textContent).toBe(nb('Barbell Full Squat10–30%e1RM 140 kg · 1.75 × body weight'))
    expect(within(section).getByText(age('Best e1RM of the last 8 weeks ÷ body weight, compared with men aged 18–35 who compete without equipment.'))).toBeInTheDocument()
    expect(within(section).getByText(age('Your profile has no sex or year of birth: compared with men aged 18–35.'))).toBeInTheDocument()
    expect(within(section).getByText(/^Competitive lifters are stronger than most people in the gym, so this is only a rough guide\. Source: van den Hoek/)).toBeInTheDocument()
    expect(section.textContent).not.toMatch(/[ëç]/)
  })

  it('pa peshë trupi: seksioni nuk del', async () => {
    await seed({ weight: false })
    await renderSection()
    const { strengthAgainstNorms } = await import('@/data/strength-norms')
    await act(async () => {
      expect(await strengthAgainstNorms(data.store, NOW)).toBeNull()
    })
    expect(screen.queryByRole('region')).toBeNull()
  })
})
