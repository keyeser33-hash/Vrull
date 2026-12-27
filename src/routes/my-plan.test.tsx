import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ushqimi › Plani im (V34, V2-E2-05): e hënë 7 dhjetor, ditë stërvitjeje; 88 kg, ulur, shtim, që
// objektivat janë 2 930 kcal dhe 176 g proteinë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`plan-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, db, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

// Fleta mbyllet pasi ruhet shkrimi; me makinën e ngarkuar një sekondë nuk mjafton.
const CLOSES = { timeout: 10_000 }

describe('Plani im', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T10:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' })
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain' }, '2026-12-01')
    await data.store.put('foods', { source: 'custom', name: 'Gjoks pule', kcal: 165, protein_g: 31, carbs_g: 0, fat_g: 3.6 })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(async () => {
    language.set('sq')
    const { resetMyPlan } = await import('@/data/my-plan')
    await resetMyPlan(data.store, 'training')
    await resetMyPlan(data.store, 'rest')
    const { savePlanBase } = await import('@/data/plan-base')
    await savePlanBase(data.store, 'jim')
  })

  async function renderPage() {
    const { MyPlanPage } = await import('./my-plan')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi', element: <p>Ushqimi</p> },
        { path: '/ushqimi/plani', element: <MyPlanPage /> },
      ],
      { initialEntries: ['/ushqimi', '/ushqimi/plani'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return router
  }
  const meals = () => screen.getByRole('list', { name: 'Vaktet e ditës' })
  const lunchRow = () => within(meals()).getByRole('button', { name: /Dreka/ })

  it('dita e stërvitjes bie te objektivat; dreka ndryshon porcionin dhe plani bëhet yti', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByText('nga 2 930 kcal')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Ditë stërvitjeje' })).toBeChecked()
    expect(screen.getByText('Brenda objektivave')).toBeInTheDocument()
    expect(within(meals()).getAllByRole('listitem')).toHaveLength(9)
    expect(screen.queryByRole('button', { name: 'Kthe planin e Jimit' })).not.toBeInTheDocument()

    await user.click(lunchRow())
    const sheet = screen.getByRole('dialog', { name: 'Dreka' })
    expect(within(sheet).getByText('14:20 · Ditë stërvitjeje')).toBeInTheDocument()
    const save = within(sheet).getByRole('button', { name: 'Ruaj vaktin' })
    expect(save).toBeDisabled()
    const portion = within(sheet).getByRole('group', { name: 'Porcioni: ton albacore në ujë' })
    const before = within(portion).getByText(/kanoçe/).textContent
    await user.click(within(portion).getByRole('button', { name: 'Më shumë ton albacore në ujë' }))
    expect(within(portion).getByText(/kanoçe/).textContent).not.toBe(before)
    expect(within(sheet).getByText(/^Dita me këtë: .* nga 2 930 kcal/)).toBeInTheDocument()
    await user.click(save)

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    expect(await screen.findByText(/^Plani yt\./)).toBeInTheDocument()
    const rows = await data.store.all('meal_templates')
    // Ruhet vetëm vakti i ndryshuar; të tjerët vazhdojnë të ndjekin objektivat (V202).
    expect(rows.filter((row) => row.day_type === 'training')).toMatchObject([{ meal: 'lunch' }])
    expect(rows.filter((row) => row.day_type === 'rest')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Kthe planin e Jimit' }))
    await user.click(screen.getByRole('button', { name: 'Po, ktheje' }))
    expect(await screen.findByText(/^Nga plani i Jimit, me porcionet/)).toBeInTheDocument()
    expect(await data.store.all('meal_templates')).toHaveLength(0)
  })

  it('te "Ndërro" rreshtat që s\'e mbajnë proteinën thonë sa ndryshon; të tjerët jo (V260d)', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: /Dreka/ }))
    await user.click(screen.getByRole('button', { name: 'Ndërro' }))
    const swap = screen.getByRole('dialog', { name: 'Ndërro ton albacore në ujë' })
    expect(swap).toHaveTextContent('kur del një sasi e arsyeshme')
    const rows = await within(swap).findAllByRole('button', { name: /g proteinë/ })
    const target = Number(swap.textContent!.match(/e njëjtë, (\d+)\s?g/)![1])
    let off = 0
    for (const row of rows) {
      const protein = Number(row.textContent!.match(/(\d+)\sg proteinë ·/)![1])
      const said = /g proteinë (më pak|më shumë)/.test(row.textContent!)
      if (Math.abs(protein - target) > Math.max(4, target * 0.1)) expect(said, row.textContent!).toBe(true)
      if (Math.abs(protein - target) <= 2) expect(said, row.textContent!).toBe(false)
      if (said) off += 1
    }
    expect(off).toBeGreaterThan(0)
  })

  it('ndërrimi i tonit me salmon mban proteinën; "Shto ushqim" shton një ushqim tëndin', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: /Dreka/ }))
    await user.click(screen.getByRole('button', { name: 'Ndërro' }))

    const swap = screen.getByRole('dialog', { name: 'Ndërro ton albacore në ujë' })
    expect(within(swap).getByText(/^Porcioni përshtatet që proteina të mbetet e njëjtë/)).toBeInTheDocument()
    const confirm = within(swap).getByRole('button', { name: 'Ndërro' })
    expect(confirm).toBeDisabled()
    // Zëvendësimet e PDF-së së pari: mishrat, me porcionin që mban proteinën.
    const pdf = within(swap).getByRole('region', { name: 'Zëvendësimet e PDF-së' })
    expect(within(pdf).getAllByRole('button')).toHaveLength(16)
    expect(within(pdf).getAllByRole('button')[0]).toHaveAccessibleName(/^Gjoks pule · \d+\s?g/)
    await user.click(within(swap).getByRole('button', { name: /^Salmon · \d+\s?g/ }))
    await user.click(within(swap).getByRole('button', { name: 'Ndërro me salmon' }))

    const sheet = screen.getByRole('dialog', { name: 'Dreka' })
    expect(within(sheet).getByRole('group', { name: 'Porcioni: salmon' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Shto ushqim' }))
    const add = screen.getByRole('dialog', { name: 'Shto ushqim' })
    await user.type(within(add).getByRole('searchbox', { name: 'Kërko ushqim tjetër' }), 'pule')
    const yours = within(add).getByRole('region', { name: 'Nga ushqimet e tua' })
    await user.click(await within(yours).findByRole('button', { name: /^Gjoks pule · 100\s?g/ }))
    // Kërkimi gjen edhe ushqimet e listave të PDF-së.
    expect(within(within(add).getByRole('region', { name: 'Zëvendësimet e PDF-së' })).getByRole('button', { name: /^Kofshë pule pa lëkurë · 100\s?g/ })).toBeInTheDocument()
    await user.click(within(add).getByRole('button', { name: 'Shto gjoks pule' }))

    const updated = screen.getByRole('dialog', { name: 'Dreka' })
    expect(within(updated).getByRole('group', { name: 'Porcioni: gjoks pule' })).toBeInTheDocument()
    await user.click(within(updated).getByRole('button', { name: 'Ruaj vaktin' }))
    expect(await within(meals()).findByText(/^Salmon \d+\s?g, bukë integrale .*, gjoks pule 100\s?g$/)).toBeInTheDocument()
  })

  it('"Shto ushqim" kërkon edhe te Lista e Vrullit dhe e ruan zgjedhjen (V204)', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: /Dreka/ }))
    await user.click(screen.getByRole('button', { name: 'Shto ushqim' }))
    const add = screen.getByRole('dialog', { name: 'Shto ushqim' })
    await user.type(within(add).getByRole('searchbox', { name: 'Kërko ushqim tjetër' }), 'spinaq')
    const list = await within(add).findByRole('region', { name: 'Lista e Vrullit' }, CLOSES)
    await user.click(within(list).getAllByRole('button')[0])
    await user.click(within(add).getByRole('button', { name: /^Shto spinaq/ }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Dreka' })).toHaveTextContent(/spinaq/i), CLOSES)
    expect((await data.store.all('foods')).filter((row) => row.source === 'catalog')).toHaveLength(1)
  })

  it('me "Plani i Jimit" (V62): sasitë e PDF-së pa shkallëzim dhe "Si te PDF-ja", jo "Larg objektivave"', async () => {
    const { setTargetsChoice } = await import('@/data/targets-profile')
    await setTargetsChoice(data.store, 'jim', '2026-12-07')
    try {
      await renderPage()
      expect(await screen.findByText('nga 3 700 kcal')).toBeInTheDocument()
      expect(screen.getByText('Si te PDF-ja')).toBeInTheDocument()
      expect(screen.queryByText('Larg objektivave')).not.toBeInTheDocument()
      await waitFor(() => expect(within(meals()).getByRole('button', { name: /Mëngjesi 2/ })).toHaveTextContent('3 vezë'))
    } finally {
      await setTargetsChoice(data.store, 'personal', '2026-12-07')
    }
  })

  it('dita e pushimit ka shtatë vakte, pa vaktet e stërvitjes', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Ditë pushimi' }))
    expect(await screen.findByText('nga 2 630 kcal')).toBeInTheDocument()
    expect(within(meals()).getAllByRole('listitem')).toHaveLength(7)
    expect(within(meals()).queryByText('Para stërvitjes')).not.toBeInTheDocument()
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(await screen.findByText('of 2,930 kcal')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'My plan' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Training day' })).toBeChecked()
    expect(screen.getByText('Within your targets')).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(within(screen.getByRole('list', { name: 'Meals of the day' })).getByRole('button', { name: /Lunch/ }))
    await user.click(screen.getByRole('button', { name: 'Swap' }))
    const pdf = within(screen.getByRole('dialog', { name: /^Swap / })).getByRole('region', { name: 'Swaps from Jim’s PDF' })
    expect(within(pdf).getAllByRole('button')[0]).toHaveAccessibleName(/^Chicken breast · /)
    expect(within(pdf).getByRole('button', { name: /^Prawns · / })).toBeInTheDocument()
  })

  // Plani i Vrullit (V106): kalimi, konfirmimi kur ka ndryshime, dhe kthimi te plani i Jimit.
  it('pa ndryshime: "Kalo te Plani i Vrullit" ruan bazën, vaktet bëhen me ushqime të Listës dhe "Kthehu te plani i Jimit" e kthen', async () => {
    const user = userEvent.setup()
    await renderPage()
    const card = await screen.findByRole('region', { name: 'Plani i Vrullit' })
    expect(card).toHaveTextContent('Ushqime të zakonshme këtu, në sasitë e objektivave të tua')
    expect(screen.queryByRole('button', { name: 'Kthehu te plani i Jimit' })).not.toBeInTheDocument()
    expect(lunchRow()).toHaveTextContent(/ton/i)
    await user.click(within(card).getByRole('button', { name: 'Kalo te Plani i Vrullit' }))
    await vi.waitFor(() => expect(lunchRow()).toHaveTextContent(/pule/i))
    expect(screen.queryByRole('region', { name: 'Plani i Vrullit' })).not.toBeInTheDocument()
    expect(screen.getByText(/^Nga plani i Vrullit, me ushqime/)).toBeInTheDocument()
    const { readPlanBase } = await import('@/data/plan-base')
    expect(await readPlanBase(data.store)).toBe('vrull')

    // Artikulli i Vrullit ka ikonën e vet dhe ndërrohet me ushqime të Vrullit.
    await user.click(lunchRow())
    const sheet = screen.getByRole('dialog', { name: 'Dreka' })
    await user.click(within(sheet).getAllByRole('button', { name: /^Ndërro / })[0])
    const swaps = screen.getByRole('dialog', { name: /^Ndërro / })
    expect(within(swaps).getByRole('region', { name: 'Nga plani i Vrullit' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mbyll' }))

    await user.click(await screen.findByRole('button', { name: 'Kthehu te plani i Jimit' }))
    await vi.waitFor(() => expect(lunchRow()).toHaveTextContent(/ton/i))
    expect(await readPlanBase(data.store)).toBe('jim')
  })

  it('me ndryshime: i njëjti buton hap konfirmimin; "Kalo" heq ndryshimet e të dy llojeve të ditës', async () => {
    const user = userEvent.setup()
    await renderPage()
    const { saveMyPlanMeal } = await import('@/data/my-plan')
    for (const dayType of ['training', 'rest'] as const) {
      await saveMyPlanMeal(data.store, dayType, 'lunch', [])
    }
    const switchButton = await screen.findByRole('button', { name: 'Kalo te Plani i Vrullit' }, { timeout: 3000 })
    await user.click(switchButton)
    const sheet = await screen.findByRole('dialog', { name: 'Ndryshimet e tua te plani hiqen' })
    expect(within(sheet).getByText(/për ditën e stërvitjes dhe atë të pushimit/)).toBeInTheDocument()
    expect(await data.store.all('meal_templates')).not.toHaveLength(0)
    await user.click(within(sheet).getByRole('button', { name: 'Anulo' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    expect(await data.store.all('meal_templates')).not.toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Kalo te Plani i Vrullit' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Ndryshimet e tua te plani hiqen' })).getByRole('button', { name: 'Kalo' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    expect(await data.store.all('meal_templates')).toHaveLength(0)
    const { readPlanBase } = await import('@/data/plan-base')
    expect(await readPlanBase(data.store)).toBe('vrull')
    // Me bazë 'vrull' "Kthe planin bazë" del vetëm pas një ndryshimi të ri; kthimi te Jimi kërkon konfirmim vetëm me ndryshime.
    expect(await screen.findByRole('button', { name: 'Kthehu te plani i Jimit' })).toBeInTheDocument()
  })

  it('me "Plani i Jimit" te objektivat asgjë nga kalimi nuk del', async () => {
    const { setTargetsChoice } = await import('@/data/targets-profile')
    await setTargetsChoice(data.store, 'jim', '2026-12-07')
    try {
      await renderPage()
      expect(await screen.findByText('nga 3 700 kcal')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Plani i Vrullit' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Kalo te Plani i Vrullit' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Kthehu te plani i Jimit' })).not.toBeInTheDocument()
    } finally {
      await setTargetsChoice(data.store, 'personal', '2026-12-07')
    }
  })

  it('në anglisht: karta, konfirmimi dhe "Back to the base plan" me bazë të Vrullit', async () => {
    language.set('en')
    const user = userEvent.setup()
    const { saveMyPlanMeal } = await import('@/data/my-plan')
    // Ndryshimi para hapjes, që karta të dalë me ndryshimet që në vizatimin e parë (pa garë me rivizatimin).
    await saveMyPlanMeal(data.store, 'training', 'lunch', [])
    await renderPage()
    const card = await screen.findByRole('region', { name: 'Vrull plan' })
    expect(card).toHaveTextContent('Common local foods, in the amounts for your targets')
    await user.click(within(card).getByRole('button', { name: 'Switch to the Vrull plan' }))
    const sheet = await screen.findByRole('dialog', { name: 'Your changes to the plan are removed' })
    await user.click(within(sheet).getByRole('button', { name: 'Switch' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    expect(await screen.findByRole('button', { name: 'Back to Jim’s plan' })).toBeInTheDocument()
    expect(screen.getByText(/^From the Vrull plan, with common local foods/)).toBeInTheDocument()
    // Pas një ndryshimi të ri me bazë 'vrull': "Back to the base plan".
    await saveMyPlanMeal(data.store, 'training', 'lunch', [])
    expect(await screen.findByRole('button', { name: 'Back to the base plan' })).toBeInTheDocument()
  })

  it('një ditë e javës merr vaktet e veta, dhe hiqet; edhe në anglisht (V237c)', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Një ditë ndryshe' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Një ditë ndryshe' })).getByRole('button', { name: 'E diel' }))
    expect(await screen.findByRole('heading', { name: 'E diela ndryshe' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'E diel' })).toBeChecked()
    expect(screen.getByText(/vlejnë çdo të diel\./)).toBeInTheDocument()

    await user.click(lunchRow())
    const sheet = screen.getByRole('dialog', { name: 'Dreka' })
    expect(within(sheet).getByText(/· E diel$/)).toBeInTheDocument()
    await user.click(within(within(sheet).getByRole('group', { name: 'Porcioni: ton albacore në ujë' })).getByRole('button', { name: 'Më shumë ton albacore në ujë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj vaktin' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    await waitFor(async () => expect(await data.store.all('meal_templates')).toEqual([]))
    const { readSchedule } = await import('@/data/schedule-settings')
    expect((await readSchedule(data.store)).plan.weekday_7?.lunch).toBeDefined()

    act(() => language.set('en'))
    expect(await screen.findByRole('heading', { name: 'Sunday differs' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove this day’s plan' }))
    await user.click(screen.getByRole('button', { name: 'Yes, remove' }))
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Sunday' })).not.toBeInTheDocument())
    expect(screen.getByRole('radio', { name: 'Training day' })).toBeChecked()
  })

  it('një vakt i ditës së javës kthehet te plani i zakonshëm, dhe kalimi i bazës i përmend ditët e veçanta', async () => {
    const user = userEvent.setup()
    const { removeWeekday, saveWeekdayMeal } = await import('@/data/plan-week')
    const { readSchedule } = await import('@/data/schedule-settings')
    await saveWeekdayMeal(data.store, 7, 'lunch', [])
    await saveWeekdayMeal(data.store, 7, 'dinner', [])
    const router = await renderPage()

    await user.click(await screen.findByRole('button', { name: 'Kalo te Plani i Vrullit' }))
    const toVrull = await screen.findByRole('dialog', { name: 'Ndryshimet e tua te plani hiqen' })
    expect(toVrull).toHaveTextContent('edhe ato te ditët e veçanta')
    act(() => language.set('en'))
    expect(toVrull).toHaveTextContent('including those on your own weekdays')
    act(() => language.set('sq'))
    await user.click(within(toVrull).getByRole('button', { name: 'Anulo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await act(() => router.navigate('/ushqimi/plani?dita=7'))
    await user.click(await within(await screen.findByRole('list', { name: 'Vaktet e ditës' })).findByRole('button', { name: /Dreka/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Dreka' })
    await user.click(within(sheet).getByRole('button', { name: 'Kthe te plani i zakonshëm' }))
    await user.click(within(sheet).getByRole('button', { name: 'Po, ktheje' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), CLOSES)
    expect(Object.keys((await readSchedule(data.store)).plan.weekday_7!)).toEqual(['dinner'])
    await user.click(lunchRow())
    expect(within(await screen.findByRole('dialog', { name: 'Dreka' })).queryByRole('button', { name: 'Kthe te plani i zakonshëm' })).not.toBeInTheDocument()
    await removeWeekday(data.store, 7)
  })
})
