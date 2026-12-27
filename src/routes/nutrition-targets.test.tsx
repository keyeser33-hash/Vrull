import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ushqimi › Objektivat (V2-E2-03) me store të vërtetë: 88 kg, katër seanca në javë, e mërkurë.
// Testing Library e kthen hapësirën që nuk thyhet (2 930) në hapësirë të zakonshme.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`targets-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    store,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

describe('Objektivat', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  async function renderPage() {
    const { TargetsPage } = await import('./nutrition-targets')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi', element: <p>Ushqimi</p> },
        { path: '/ushqimi/objektivat', element: <TargetsPage /> },
      ],
      { initialEntries: ['/ushqimi', '/ushqimi/objektivat'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  // Profili i provës së parë, që provat e tjera të mos varen prej saj.
  async function savedOwner() {
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain' }, '2026-12-09')
  }

  async function fillOwner(user: ReturnType<typeof userEvent.setup>, names: { male: string; height: string; up: string; activity: string }) {
    await user.click(await screen.findByRole('radio', { name: names.male }))
    await user.click(screen.getByRole('button', { name: names.height }))
    for (let step = 0; step < 10; step++) await user.click(screen.getByRole('button', { name: names.up }))
    await user.click(screen.getByRole('radio', { name: new RegExp(`^${names.activity}`) }))
  }

  it('nga zgjedhjet te numrat e Shtojcës C, pastaj ruhen nga sot', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    expect(await screen.findByText('Zgjidh gjininë, gjatësinë dhe aktivitetin që të dalin objektivat e tua.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj objektivat' })).toBeDisabled()

    await fillOwner(user, { male: 'Burrë', height: 'Shto gjatësinë', up: 'Rrit gjatësinë me 1 cm', activity: 'Ulur' })
    expect(screen.getByText('185 cm')).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'Objektivat' })
    expect(within(card).getByText('2 930')).toBeInTheDocument()
    expect(within(card).getByText('2 630')).toBeInTheDocument()
    expect(within(card).getByRole('row', { name: /^Karbohidratet 379\s+g 304\s+g$/ })).toBeInTheDocument()
    expect(screen.getByText('Masë muskulore · +0,25% në javë')).toBeInTheDocument()
    const how = screen.getByRole('region', { name: 'Si u llogarit' })
    expect(within(how).getByText('Mirëmbajtja, me "Ulur" ×1,3')).toBeInTheDocument()
    expect(within(how).getByText('2 460')).toBeInTheDocument()
    expect(within(how).getByText('+170')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ruaj objektivat' }))
    expect(await screen.findByText('Ushqimi')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/ushqimi')
    const { readTargetsProfile } = await import('@/data/targets-profile')
    expect(await readTargetsProfile(data.store)).toMatchObject({ sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain', from: '2026-12-09' })
    const { nutritionDay } = await import('@/data/nutrition')
    expect((await nutritionDay(data.store, '2026-12-09', new Date())).targets).toEqual({ kcal: 2630, proteinG: 176, carbsG: 304, fatG: 79 })
    // Kalimi i parë te "Të miat" (V106, V109): baza e Planit tim bëhet Plani i Vrullit dhe suplementet janë lista e re.
    const { readPlanBase } = await import('@/data/plan-base')
    expect(await readPlanBase(data.store)).toBe('vrull')
    const { supplementList } = await import('@/data/supplements')
    expect((await supplementList(data.store)).map((item) => item.name)).toEqual(['Pluhur proteine', 'Kreatinë', 'Vitaminë D'])
  })

  it('yndyra me metër: 14% dhe objektivat me masën pa yndyrë', async () => {
    const user = userEvent.setup()
    await savedOwner()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: /^Di yndyrën time/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Yndyra e trupit' })
    await user.type(within(sheet).getByLabelText('Qafa, cm'), '40')
    await user.type(within(sheet).getByLabelText('Beli, te kërthiza, cm'), '85')
    expect(within(sheet).getByText('14% yndyrë')).toBeInTheDocument()
    expect(within(sheet).getByText('Me këtë: stërvitje 3 290, pushim 2 990 kcal')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Përdor 14%' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Objektivat' })).getByText('3 290')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Di yndyrën time/ })).toHaveTextContent('14%')
  })

  it('yndyra e ruajtur para ndreqjes së formulës (V239): shënimi del derisa të matet sërish; edhe në anglisht', async () => {
    const user = userEvent.setup()
    await savedOwner()
    // Si e la versioni i vjetër: vlera te rreshti, pa shenjën e formulës.
    const [settings] = await data.store.all('user_settings')
    await data.store.put('user_settings', { id: settings!.id, body_fat_pct: 20 })
    await renderPage()
    expect(await screen.findByText(/^Yndyra 20% u ruajt para ndreqjes së formulës/)).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText(/^Body fat 20% was saved before the tape formula was fixed/)).toBeInTheDocument()
    act(() => language.set('sq'))

    await user.click(screen.getByRole('button', { name: 'Mate sërish' }))
    const sheet = await screen.findByRole('dialog', { name: 'Yndyra e trupit' })
    await user.type(within(sheet).getByLabelText('Qafa, cm'), '40')
    await user.type(within(sheet).getByLabelText('Beli, te kërthiza, cm'), '85')
    await user.click(within(sheet).getByRole('button', { name: 'Përdor 14%' }))
    expect(screen.queryByText(/u ruajt para ndreqjes/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj objektivat' }))
    expect(await screen.findByText('Ushqimi')).toBeInTheDocument()
    cleanup()
    await renderPage()
    expect(await screen.findByRole('button', { name: /^Di yndyrën time/ })).toHaveTextContent('14%')
    expect(screen.queryByText(/u ruajt para ndreqjes/)).not.toBeInTheDocument()
  })

  it('në anglisht', async () => {
    language.set('en')
    await savedOwner()
    await renderPage()
    const card = await screen.findByRole('region', { name: 'Targets' })
    expect(screen.getByRole('heading', { level: 1, name: 'Targets' })).toBeInTheDocument()
    expect(within(card).getByText('2,930')).toBeInTheDocument()
    expect(screen.getByText('Muscle gain · +0.25% a week')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Sitting/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Save targets' })).toBeEnabled()
  })

  it('korrigjimet nuk e ulin asnjë ditë nën BMR-në, dhe rreshtat mblidhen (V190)', async () => {
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    // Grua, 165 cm, 60 kg te kalkulatori: pushimi 1 390, BMR-ja 1 320; dy korrigjime të vjetra bëjnë −250.
    const [weighed] = await data.store.all('body_measurements')
    await data.store.put('body_measurements', { id: weighed.id, weight_kg: 60 })
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'sedentary', goal: 'lose' }, '2026-12-09')
    await data.store.put('weekly_checks', { week_start: '2026-11-23', status: 'accepted', kcal: -150, applies_from: '2026-11-30' })
    await data.store.put('weekly_checks', { week_start: '2026-11-30', status: 'accepted', kcal: -100, applies_from: '2026-12-07' })
    try {
      await renderPage()
      const how = await screen.findByRole('region', { name: 'Si u llogarit' })
      expect(within(how).getByText('Korrigjimet javore').nextElementSibling).toHaveTextContent('−70')
      expect(within(how).getAllByText('1 320')).toHaveLength(2)
      expect(within(how).queryByText('1 140')).not.toBeInTheDocument()
      expect(within(screen.getByRole('region', { name: 'Objektivat' })).getByText('Kaloritë nuk ulen nën kufirin e sigurt, ndaj ritmi del më i ngadaltë.')).toBeInTheDocument()
    } finally {
      for (const row of await data.store.all('weekly_checks')) await data.store.remove('weekly_checks', row.id)
      await data.store.put('body_measurements', { id: weighed.id, weight_kg: 88 })
    }
  })

  it('me lb (V115): pesha, ritmi dhe masa pa yndyrë në lb; anglisht', async () => {
    const { weightUnit } = await import('@/lib/weight-unit')
    const user = userEvent.setup()
    act(() => weightUnit.set('lb'))
    try {
      language.set('en')
      await savedOwner()
      await renderPage()
      // 88 kg = 194,0 lb; +0,25% në javë = 0,22 kg = 0,5 lb; ×4,35 = 2,1 lb në muaj.
      expect(await screen.findByText('≈ 0.5 lb a week, 2.1 lb a month')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /^I know my body fat/ }))
      const sheet = await screen.findByRole('dialog')
      await user.type(within(sheet).getByLabelText(/^Neck/), '40')
      await user.type(within(sheet).getByLabelText(/^Waist/), '85')
      // 86% e 88 kg = 75,7 kg = 167 lb.
      expect(within(sheet).getByText('Lean mass ≈ 167 lb')).toBeInTheDocument()
      // Raportet e ushqimit (g/kg, kcal për kg) mbeten metrike; asnjë peshë trupi në kg.
      expect(document.body.textContent).not.toMatch(/\d\s?kg\b/)
    } finally {
      act(() => weightUnit.set('kg'))
    }
  })

  it('viti i lindjes: vendmbajtësja lexohet si shembull, jo si vlerë (F4)', async () => {
    await renderPage()
    expect(await screen.findByLabelText(/^Viti i lindjes/)).toHaveAttribute('placeholder', 'p.sh. 1996')
    expect(screen.getByLabelText(/^Viti i lindjes/)).toHaveValue('')
    act(() => language.set('en'))
    expect(await screen.findByLabelText(/^Year of birth/)).toHaveAttribute('placeholder', 'e.g. 1996')
  })

  it('viti i paplotë ose jashtë kufijve tregon gabimin dhe "Ruaj" nuk ruan (V224b); edhe në anglisht', async () => {
    const user = userEvent.setup()
    await savedOwner()
    await renderPage()
    const field = await screen.findByLabelText(/^Viti i lindjes/)
    const { readTargetsProfile } = await import('@/data/targets-profile')
    const before = (await readTargetsProfile(data.store)).birthYear
    await user.clear(field)
    await user.type(field, '70')
    await user.tab()
    expect(screen.getByRole('alert')).toHaveTextContent(/Shkruaj vitin me katër shifra/)
    await user.click(screen.getByRole('button', { name: 'Ruaj objektivat' }))
    expect((await readTargetsProfile(data.store)).birthYear).toBe(before)
    expect(field).toHaveValue('70')
    act(() => language.set('en'))
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter the year with four digits/)
  })

  it('"Plani i Jimit": totalet e PDF-së me burimin, pa kalkulator; "Të miat" rikthen të dhënat', async () => {
    const user = userEvent.setup()
    await savedOwner()
    await renderPage()
    const group = await screen.findByRole('radiogroup', { name: 'Burimi i objektivave' })
    expect(within(group).getByRole('radio', { name: 'Të miat' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(group).getByRole('radio', { name: 'Plani i Jimit' }))
    expect(await screen.findByText('3 700')).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'Objektivat' })
    expect(within(card).getByText('3 100')).toBeInTheDocument()
    expect(screen.getByText(/faqja 13: "for a typical 180-pound guy, but will suffice for men and women between 160–200 pounds"/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ruaj objektivat' })).not.toBeInTheDocument()
    const { readTargetsProfile } = await import('@/data/targets-profile')
    expect(await readTargetsProfile(data.store)).toMatchObject({ choice: 'jim', sex: 'male', heightCm: 185 })

    const { readPlanBase, savedPlanBase } = await import('@/data/plan-base')
    // Baza pa vlerë (llogari e vjetër ose "Plani i Jimit" te hapat e parë).
    const clearBase = async () => {
      const [row] = await data.store.all('user_settings')
      const reminders = Object.fromEntries(Object.entries((row.reminders ?? {}) as Record<string, unknown>).filter(([key]) => key !== 'plan_base'))
      await data.store.put('user_settings', { id: row.id, reminders })
    }
    await clearBase()
    await user.click(screen.getByRole('radio', { name: 'Të miat' }))
    expect(await screen.findByRole('radio', { name: /^Ulur/ })).toHaveAttribute('aria-checked', 'true')
    // Kalimi i parë nga "Plani i Jimit" te "Të miat" pa ndryshime te Plani im: baza bëhet 'vrull'.
    await vi.waitFor(async () => expect(await readPlanBase(data.store)).toBe('vrull'))
    // Llogari e vjetër me objektivat personale (baza pa vlerë): "Plani i Jimit" e ngul 'jim', dhe kthimi te
    // "Të miat" nuk e ndryshon vetë (V106).
    await clearBase()
    await user.click(screen.getByRole('radio', { name: 'Plani i Jimit' }))
    await screen.findByText('3 700')
    await vi.waitFor(async () => expect(await savedPlanBase(data.store)).toBe('jim'))
    await user.click(screen.getByRole('radio', { name: 'Të miat' }))
    await screen.findByRole('radio', { name: /^Ulur/ })
    expect(await readPlanBase(data.store)).toBe('jim')
    // Me ndryshime te Plani im baza nuk preket, edhe pa vlerë.
    await user.click(screen.getByRole('radio', { name: 'Plani i Jimit' }))
    await screen.findByText('3 700')
    await clearBase()
    await data.store.put('meal_templates', { name: 'my_plan', meal: 'lunch', day_type: 'training', items: [], position: 0 })
    await user.click(screen.getByRole('radio', { name: 'Të miat' }))
    await screen.findByRole('radio', { name: /^Ulur/ })
    expect(await savedPlanBase(data.store)).toBeNull()
    for (const row of await data.store.all('meal_templates')) await data.store.remove('meal_templates', row.id)
    expect(within(screen.getByRole('region', { name: 'Objektivat' })).getByText('2 930')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Ulur/ })).toHaveAttribute('aria-checked', 'true')
    expect(await readTargetsProfile(data.store)).toMatchObject({ choice: null, sex: 'male' })
  })

  it('"Plani i Jimit" në anglisht', async () => {
    language.set('en')
    const { setTargetsChoice } = await import('@/data/targets-profile')
    await savedOwner()
    await setTargetsChoice(data.store, 'jim', '2026-12-09')
    await renderPage()
    const group = await screen.findByRole('radiogroup', { name: 'Source of your targets' })
    expect(within(group).getByRole('radio', { name: 'Jim’s plan' })).toHaveAttribute('aria-checked', 'true')
    expect(within(screen.getByRole('region', { name: 'Targets' })).getByText('3,700')).toBeInTheDocument()
    expect(screen.getByText(/page 13: "for a typical 180-pound guy/)).toBeInTheDocument()
    await setTargetsChoice(data.store, 'personal', '2026-12-09')
  })
})

// Pesha e synuar (V189): rreshti nën ritmin dhe fleta `?flete=pesha`, me 88 kg më 9 dhjetor dhe humbje 0,5%.
describe('Objektivat › Pesha e synuar', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    if (!(await data.store.all('user_settings')).length) {
      await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' })
    }
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  const LOSING = { sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'lose' } as const
  async function setup(profile: Record<string, unknown> = {}, weights: [string, number][] = [['2026-12-09', 88]]) {
    for (const row of await data.store.all('body_measurements')) await data.store.remove('body_measurements', row.id)
    const { saveMeasurement } = await import('@/data/progress')
    for (const [date, kg] of weights) await saveMeasurement(data.store, date, { weight_kg: kg })
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, ...LOSING, ...profile }, '2026-12-09')
    const { TargetsPage } = await import('./nutrition-targets')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi', element: <p>Ushqimi</p> },
        { path: '/ushqimi/objektivat', element: <TargetsPage /> },
      ],
      { initialEntries: ['/ushqimi', '/ushqimi/objektivat'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return userEvent.setup()
  }
  const saved = async () => (await import('@/data/targets-profile')).readTargetsProfile(data.store)
  const goalWeight = { kg: 82, startKg: 88, setOn: '2026-12-01' }

  it('vendoset nga fleta me datën që del nga ritmi, dhe ruhet vetëm me "Ruaj objektivat"', async () => {
    const user = await setup()
    await user.click(await screen.findByRole('button', { name: /^Pesha e synuar.*Vendose$/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha e synuar' })
    expect(within(sheet).getByText('Tani 88 kg, pesha e fundit.')).toBeInTheDocument()
    const field = within(sheet).getByLabelText('Pesha, kg')
    await user.clear(field)
    expect(within(sheet).getByRole('button', { name: 'Vendos peshën' })).toBeDisabled()
    await user.type(field, '82,5')
    await user.click(within(sheet).getByRole('button', { name: 'Ul peshën me 0,5 kg' }))
    expect(field).toHaveValue('82')
    // ln(82 ÷ 88) ÷ ln(0,995) = 14,1 javë = 99 ditë.
    expect(within(sheet).getByText('−0,5% në javë, rreth 18 mars.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: /^Vendos 82\skg$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Pesha e synuar/ })).toHaveTextContent('rreth 18 mars82 kg')
    // Ritmi e lëviz datën menjëherë: me 0,45% janë 110 ditë.
    await user.click(screen.getByRole('button', { name: 'Ul ritmin' }))
    expect(screen.getByRole('button', { name: /^Pesha e synuar/ })).toHaveTextContent('rreth 29 mars')
    expect((await saved()).goalWeight).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ruaj objektivat' }))
    await screen.findByText('Ushqimi')
    expect(await saved()).toMatchObject({ goal: 'lose', ratePct: 0.45, goalWeight: { kg: 82, startKg: 88, setOn: '2026-12-09' } })
  })

  it('data e zgjedhur ndryshon ritmin; kur kufijtë nuk mjaftojnë, thuhet data më e afërt', async () => {
    const user = await setup({ goalWeight })
    await user.click(await screen.findByRole('button', { name: /^Pesha e synuar.*82\skg$/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha e synuar' })
    const date = within(sheet).getByLabelText('Data')
    expect(date).toHaveAttribute('min', '2026-12-10')
    expect(date).toHaveValue('2027-03-18')
    // 88 → 82 me 0,35% janë 141 ditë: hapi më i afërt me 26 prillin.
    fireEvent.change(date, { target: { value: '2027-04-26' } })
    expect(within(sheet).getByText('−0,35% në javë, rreth 29 prill.')).toBeInTheDocument()
    // Një muaj: dyshemeja e kalorive nuk lejon më shumë se 0,77% në javë.
    fireEvent.change(date, { target: { value: '2027-01-09' } })
    expect(within(sheet).getByText('Data më e afërt e mundshme është 11 shkurt.')).toBeInTheDocument()
    expect(within(sheet).getByText('−0,77% në javë, rreth 11 shkurt.')).toBeInTheDocument()
    expect(within(sheet).getByText('Kaloritë nuk ulen nën kufirin e sigurt, ndaj ritmi del më i ngadaltë.')).toBeInTheDocument()
    fireEvent.change(date, { target: { value: '2027-04-26' } })
    await user.click(within(sheet).getByRole('button', { name: /^Vendos 82\skg$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('Humbje yndyre · −0,35% në javë')).toBeInTheDocument()
    expect((await saved()).ratePct).toBeNull()
  })

  it('nën IMT-në 18,5 nuk pranohet dhe thuhet më e ulëta; "Hiqe" e heq nga drafti', async () => {
    const user = await setup({ goalWeight })
    await user.click(await screen.findByRole('button', { name: /^Pesha e synuar.*82\skg$/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha e synuar' })
    const field = within(sheet).getByLabelText('Pesha, kg')
    await user.clear(field)
    await user.type(field, '60')
    expect(within(sheet).getByText('Më e ulëta për gjatësinë tënde është 63,4 kg.')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Vendos peshën' })).toBeDisabled()
    await user.clear(field)
    await user.type(field, '90')
    expect(within(sheet).getByText('Për humbje, shkruaj një peshë nën 88 kg.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Hiqe' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Pesha e synuar.*Vendose$/ })).toBeInTheDocument()
    expect((await saved()).goalWeight).toEqual(goalWeight)
  })

  it('shtim: një peshë mbi 300 kg thotë kufirin, dhe një datë larg mban vitin', async () => {
    const user = await setup({ goal: 'gain', ratePct: 0.1 })
    await user.click(await screen.findByRole('button', { name: /^Pesha e synuar.*Vendose$/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Pesha e synuar' })
    const field = within(sheet).getByLabelText('Pesha, kg')
    await user.clear(field)
    await user.type(field, '301')
    expect(within(sheet).getByText('Shkruaj një peshë deri në 300 kg.')).toBeInTheDocument()
    await user.clear(field)
    await user.type(field, '92,3')
    expect(within(sheet).getByText(/^\+0,1% në javë, rreth \d+ [a-zë]+ 2027\.$/)).toBeInTheDocument()
  })

  it('ndryshimi i qëllimit heq një peshë që tregon nga ana tjetër; mirëmbajtja nuk ka peshë të synuar', async () => {
    const user = await setup({ goalWeight })
    await screen.findByRole('button', { name: /^Pesha e synuar.*82\skg$/ })
    await user.click(screen.getByRole('radio', { name: 'Mirëmbajtje' }))
    expect(screen.queryByText('Pesha e synuar')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Humbje yndyre' }))
    expect(screen.getByRole('button', { name: /^Pesha e synuar.*82\skg$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Masë muskulore' }))
    expect(screen.getByRole('button', { name: /^Pesha e synuar.*Vendose$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Humbje yndyre' }))
    expect(screen.getByRole('button', { name: /^Pesha e synuar.*Vendose$/ })).toBeInTheDocument()
  })

  it('kur arrihet, e thotë dhe ofron "Mirëmbajtje"; përdoruesi e ruan', async () => {
    const user = await setup({ goalWeight }, [['2026-12-05', 82.1], ['2026-12-07', 81.8], ['2026-12-09', 81.9]])
    expect(await screen.findByRole('button', { name: /^Pesha e synuar/ })).toHaveTextContent('E arrite82 kg')
    expect(screen.getByText('Mesatarja e 7 ditëve është 81,9 kg. Objektivat nuk ndryshojnë vetë.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kalo te Mirëmbajtje' }))
    expect(screen.getByRole('radio', { name: 'Mirëmbajtje' })).toHaveAttribute('aria-checked', 'true')
    expect(await saved()).toMatchObject({ goal: 'lose', goalWeight })
    await user.click(screen.getByRole('button', { name: 'Ruaj objektivat' }))
    await screen.findByText('Ushqimi')
    expect(await saved()).toMatchObject({ goal: 'maintain', goalWeight: null })
  })

  it('nën 18 vjeç dhe nën kufirin e gjatësisë: një shpjegim i qetë, pa buton', async () => {
    await setup({ birthYear: 2010 })
    expect(await screen.findByText('Për humbje vendoset nga mosha 18 vjeç.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pesha e synuar/ })).not.toBeInTheDocument()
    cleanup()
    await setup({}, [['2026-12-09', 62]])
    expect(await screen.findByText('Për gjatësinë tënde nuk vendoset një peshë më e ulët se e tanishmja.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pesha e synuar/ })).not.toBeInTheDocument()
  })

  it('pa peshim në 14 ditë: pesha pa datë, me ftesën për t\'u peshuar', async () => {
    const user = await setup({ goalWeight }, [['2026-11-20', 86]])
    const row = await screen.findByRole('button', { name: /^Pesha e synuar/ })
    expect(row).toHaveTextContent('Peshohu që të dalë data82 kg')
    await user.click(row)
    const sheet = await screen.findByRole('dialog', { name: 'Pesha e synuar' })
    expect(within(sheet).queryByLabelText('Data')).not.toBeInTheDocument()
    expect(within(sheet).getByText('Peshohu që të dalë data')).toBeInTheDocument()
  })

  it('në anglisht dhe në lb: më e ulëta që thuhet pranohet, dhe asnjë peshë në kg', async () => {
    const { weightUnit } = await import('@/lib/weight-unit')
    act(() => weightUnit.set('lb'))
    language.set('en')
    try {
      // 165 cm: IMT 18,5 = 50,4 kg = 111,2 lb (lart, që numri i thënë të pranohet).
      const user = await setup({ sex: 'female', heightCm: 165 }, [['2026-12-09', 60]])
      await user.click(await screen.findByRole('button', { name: /^Goal weight.*Set it$/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Goal weight' })
      expect(within(sheet).getByText('Now 132.3 lb, your latest weight.')).toBeInTheDocument()
      const field = within(sheet).getByLabelText('Weight, lb')
      await user.clear(field)
      await user.type(field, '100')
      expect(within(sheet).getByText('The lowest for your height is 111.2 lb.')).toBeInTheDocument()
      await user.clear(field)
      await user.type(field, '111.2')
      await user.click(within(sheet).getByRole('button', { name: /^Set 111\.2\slb$/ }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: /^Goal weight/ })).toHaveTextContent('111.2 lb')
      expect(document.body.textContent).not.toMatch(/\d\s?kg\b/)
      expect(document.body.textContent).not.toMatch(/[ëç]/)
    } finally {
      act(() => weightUnit.set('kg'))
    }
  })
})
