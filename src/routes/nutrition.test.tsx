import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { reminderRoute } from '@/reminders/plan'

// Ushqimi i ri (V59, SPEC §0.3h) me store të vërtetë, të mërkurën 9 dhjetor në 12:40 (ditë pushimi, 80 kg, ngrihet 07:00).
// Dreka (13:00) është e radhës; Mëngjesi 1 e 2 dhe Snack paradite kanë kaluar pa regjistrim. Testing Library e kthen
// hapësirën që nuk thyhet (3 037 kcal) në hapësirë të zakonshme para krahasimit.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`nutrition-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    store,
    db,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const TODAY = '2026-12-09'
const dayRows = async () => (await data.store.where('diary_entries', 'date', TODAY)).filter((row) => !row.deleted_at)

function Probe() {
  const location = useLocation()
  return <p data-testid="where">{`${location.pathname}${location.search}|${(location.state as { text?: string } | null)?.text ?? ''}`}</p>
}

describe('Ushqimi', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
    const { ensureSupplements } = await import('@/data/supplements')
    // Lista e §10 vlen me "Plani i Jimit" te objektivat (V109).
    const { setTargetsChoice } = await import('@/data/targets-profile')
    await setTargetsChoice(data.store, 'jim', '2026-12-01')
    await ensureSupplements(data.store)
    await setTargetsChoice(data.store, 'personal', '2026-12-01')
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => {
    language.set('sq')
    vi.restoreAllMocks()
  })

  /** Kalon gjysma e sekondës pas së cilës fleta e vaktit merr sërish prekje (si te V199). */
  let waited = 0
  const realNow = performance.now.bind(performance)
  const pause = () => {
    waited += 600
    vi.spyOn(performance, 'now').mockImplementation(() => realNow() + waited)
  }

  async function renderPage(entry: string | { pathname: string; state: unknown } = '/ushqimi') {
    const { NutritionPage } = await import('./nutrition')
    const router = createMemoryRouter(
      [
        {
          path: '/ushqimi',
          element: (
            <>
              <NutritionPage />
              <Probe />
            </>
          ),
        },
        { path: '/ushqimi/shto/:meal', element: <Probe /> },
        { path: '/kutia', element: <Probe /> },
      ],
      { initialEntries: [entry] },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  // Numrat e mëdhenj rrotullohen (RollingNumber): shifrat ndahen në elemente, ndaj kontrollohen me
  // `toHaveTextContent` te prindi ose me emrin e grupit, jo me `getByText`.
  const hero = (name: RegExp) => screen.findByRole('region', { name })
  const timeline = () => screen.findByRole('region', { name: 'Dita' })

  it('kreu me ditën dhe llojin, rreshti i ditës me ujin dhe "Plotëso makrot", lidhjet poshtë', async () => {
    await renderPage()
    expect(await screen.findByText('Sot · 9 dhjetor')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ushqimi' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dita e kaluar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Dita tjetër' })).toBeEnabled()
    const type = screen.getByRole('button', { name: /^Lloji i ditës: pushim/ })
    expect(type).toHaveTextContent('Pushim')
    expect(await hero(/^Sot: 0 nga 3\s037 kcal, mbeten 3\s037$/)).toHaveTextContent('0Proteina sotnga 260 gKalori0 / 3 037Karbohidratet0 / 255 gYndyrat0 / 108 g')
    // Proteina është numri i madh (V72); kaloritë zbresin te rreshti i makrove.
    expect(screen.getByRole('group', { name: 'Proteina 0 nga 260 gramë' })).toHaveTextContent('0Proteina sotnga 260 g')
    expect(screen.getByRole('group', { name: /^Kalori 0 nga 3\s037 kcal$/ })).toHaveTextContent('Kalori0 / 3 037')
    const water = await screen.findByRole('button', { name: 'Uji: 0,0 nga 2,75 litra. Hap gotat' })
    expect(water).toHaveTextContent('Uji0,0 / 2,75 L')
    expect(screen.getByRole('button', { name: 'Shto 250 ml ujë' })).toHaveTextContent('+250')
    const fill = screen.getByRole('link', { name: 'Plotëso makrot: mbeten 260 gramë proteinë' })
    expect(fill).toHaveAttribute('href', '/ushqimi/plotesomakrot')
    expect(fill).toHaveTextContent('Plotëso makrotmbeten 260 g proteinë')
    expect(within(screen.getByRole('navigation', { name: 'Plani i ushqimit' })).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Objektivat', '/ushqimi/objektivat'],
      ['Plani im', '/ushqimi/plani'],
      ['Oraret', '/ushqimi/oraret'],
    ])
    expect(screen.getByRole('textbox', { name: 'Çfarë hëngre?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dërgo' })).toBeDisabled()
    // Uji nuk është te Sot vetëm: një prekje shton 250 ml, "Zhbëj" e kthen.
    const user = userEvent.setup()
    await user.click(type)
    expect(await screen.findByRole('button', { name: /^Lloji i ditës: stërvitje/ })).toHaveTextContent('Stërvitje')
    expect(await hero(/^Sot: 0 nga 3\s625 kcal, mbeten 3\s625$/)).toBeInTheDocument()
    // Në ditë stërvitjeje vija e kohës ka rreshtin e stërvitjes me orën e saj, mes vakteve para dhe pas saj.
    const workout = (await within(await timeline()).findByText('Stërvitja 1')).closest('li')!
    expect(workout).toHaveTextContent('18:00Stërvitja 1Java 0 · pas 5 orë 20 min')
    expect(workout.previousElementSibling).toHaveTextContent('17:45Para stërvitjes')
    await user.click(screen.getByRole('button', { name: /^Lloji i ditës: stërvitje/ }))
    expect(await screen.findByRole('button', { name: /^Lloji i ditës: pushim/ })).toBeInTheDocument()
  })

  it('uji: një prekje shton 250 ml, njoftimi jep "Zhbëj"', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Shto 250 ml ujë' }))
    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('U shtua një gotë · 0,25 LZhbëj')
    expect(await screen.findByRole('button', { name: 'Uji: 0,25 nga 2,75 litra. Hap gotat' })).toBeInTheDocument()
    await user.click(within(toast).getByRole('button', { name: 'Zhbëj' }))
    expect(await screen.findByRole('button', { name: 'Uji: 0,0 nga 2,75 litra. Hap gotat' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('uji: pllaka hap fletën e gotave; dita tjetër ka gotat e veta dhe gota e re bie brenda saj (V203)', async () => {
    const user = userEvent.setup()
    const { waterLogs, undoWater } = await import('@/data/water')
    await renderPage('/ushqimi?data=2026-12-07')
    await user.click(await screen.findByRole('button', { name: 'Uji: 0,0 litra. Hap gotat' }))
    const sheet = await screen.findByRole('dialog', { name: 'Uji' })
    expect(await within(sheet).findByText('Asnjë gotë ende.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: /^500\sml$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByRole('status')).toHaveTextContent('U shtua një gotë · 0,5 L')
    const [glass] = await waterLogs(data.store, '2026-12-07')
    expect(new Date(glass.at)).toEqual(new Date('2026-12-07T12:40:00'))
    await undoWater(data.store, glass.id)
  })

  it('vija e kohës: pa regjistruar me "Si në plan", vakti i radhës i hapur, ato që vijnë të zbehta', async () => {
    await renderPage()
    const line = await screen.findByRole('region', { name: 'Dita' })
    expect([...line.querySelectorAll(':scope > ol > li')].map((row) => row.querySelector('span')?.textContent)).toEqual(['07:00', '07:45', '10:30', '13:00', '15:30', '18:30', '22:30'])
    expect(within(line).getByRole('button', { name: 'Mëngjesi 1, 07:00, pa regjistruar' })).toHaveTextContent('Pa regjistruar · Pluhur proteine')
    expect(within(line).getByRole('button', { name: 'Snack paradite, 10:30, pa regjistruar' })).toBeInTheDocument()
    expect(within(line).getByRole('button', { name: 'Si në plan: Snack paradite' })).toBeInTheDocument()
    // Vakti i radhës nuk përsëritet te Dita: rresht i thjeshtë me shenjën; karta e madhe është në krye (V149).
    expect(within(line).queryByRole('region', { name: 'Dreka' })).toBeNull()
    expect(within(line).getByRole('button', { name: 'Dreka, 13:00, i radhës' })).toHaveTextContent('DrekaI radhës · Ton albacore në ujë, bukë integrale, majonezë light, mollë')
    const next = screen.getByRole('region', { name: 'Dreka' })
    expect(within(next).getByText('I radhës · pas 20 min')).toBeInTheDocument()
    expect(within(next).getByText(/^495 kcal · 42 g proteinë$/)).toBeInTheDocument()
    expect(within(next).getByRole('heading', { name: 'Dreka' }).nextElementSibling).toHaveTextContent('13:00')
    expect(within(next).getByText('Ton albacore në ujë, bukë integrale, majonezë light, mollë')).toHaveClass('line-clamp-2')
    expect(within(next).queryAllByRole('listitem')).toHaveLength(0)
    expect(within(next).getByRole('button', { name: 'Si në plan' })).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: 'Ndrysho' })).toBeInTheDocument()
    // Karta vjen menjëherë pas kartës së makrove, para suplementeve dhe para "Dita".
    const hero0 = screen.getByRole('region', { name: /^Sot: / })
    const supplements = screen.getByRole('region', { name: /^Suplementet/ })
    expect(hero0.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(next.compareDocumentPosition(supplements) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(next.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const later = within(line).getByRole('button', { name: 'Snack pasdite, 15:30, në pritje' })
    expect(later).toHaveTextContent('Snack pasditePluhur proteine, gjalpë kikiriku, reçel, bukë')
    // Një prush për ekran: veprimi kryesor i kartës së radhës.
    expect(
      screen.getAllByRole('button').filter((button) => button.className.includes('bg-ember')),
    ).toHaveLength(1)
  })

  it('"Si në plan" te karta: njoftimi "U shtua te Dreka", rreshti i ngjeshur, dhe "Zhbëj" heq regjistrimet', async () => {
    const user = userEvent.setup()
    await renderPage()
    const next = (await screen.findByRole('region', { name: 'Dreka' })) as HTMLElement
    await user.click(within(next).getByRole('button', { name: 'Si në plan' }))
    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('U shtua te Dreka · 495 kcalZhbëj')
    expect(await hero(/^Sot: 495 nga 3\s037 kcal, mbeten 2\s542$/)).toHaveTextContent(/^42Proteina sotnga 260 gKalori495 \/ 3 037/)
    const row = await within(await timeline()).findByRole('button', { name: 'Dreka, 13:00, 495 kcal, 42 g proteinë' })
    expect(row).toHaveTextContent('Dreka495 kcal42 g proteinë')
    expect(row.querySelectorAll('span.size-6')).toHaveLength(4)
    // Karta kalon te vakti tjetër; te Dita nuk ka kurrë dy karta për të njëjtin vakt.
    const after = await screen.findByRole('region', { name: 'Snack pasdite' })
    expect(after).toHaveTextContent('I radhës')
    expect(screen.getAllByRole('region', { name: 'Snack pasdite' })).toHaveLength(1)
    expect(within(await timeline()).queryByRole('region', { name: 'Snack pasdite' })).toBeNull()
    await user.click(within(toast).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await dayRows()).toHaveLength(0))
    expect(await screen.findByRole('region', { name: 'Dreka' })).toBeInTheDocument()
    expect(await hero(/^Sot: 0 nga 3\s037 kcal, mbeten 3\s037$/)).toBeInTheDocument()
  })

  it('pas shtimit nga shporta (Shto ushqim): njoftimi "U shtua te Dreka" vjen nga `location.state`, një herë, dhe "Zhbëj" heq regjistrimet', async () => {
    const user = userEvent.setup()
    const { createCustomFood } = await import('@/data/foods')
    const { logFood } = await import('@/data/nutrition')
    const food = await createCustomFood(data.store, { name: 'Oriz kaf', kcal: 120, proteinG: 3, carbsG: 25, fatG: 1 })
    await logFood(data.store, { date: TODAY, meal: 'lunch', foodId: food, grams: 100 })
    await logFood(data.store, { date: TODAY, meal: 'lunch', foodId: food, grams: 150 })
    const ids = (await dayRows()).map((row) => row.id)
    expect(ids).toHaveLength(2)
    const router = await renderPage({ pathname: '/ushqimi', state: { added: { meal: 'lunch', kcal: 300, ids } } })
    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('U shtua te Dreka · 300 kcalZhbëj')
    // Gjendja pastrohet nga historia, që rifreskimi ose kthimi mbrapa të mos e tregojë përsëri.
    await waitFor(() => expect(router.state.location.state).toBeNull())
    await user.click(within(toast).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await dayRows()).toHaveLength(0))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('"Plotëso makrot" nga një ditë tjetër e mban datën te lidhja (V205)', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Dita tjetër' }))
    await waitFor(() => expect(screen.getByRole('link', { name: /^Plotëso makrot/ })).toHaveAttribute('href', '/ushqimi/plotesomakrot?data=2026-12-10'))
  })

  it('‹ › ndërrojnë ditën: deri te nesër, jo më tej; data te kreu kthen te sot', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Dita e kaluar' }))
    expect(await screen.findByRole('button', { name: 'Kthehu te sot' })).toHaveTextContent('8 dhjetor')
    // Pa peshë për atë ditë nuk ka objektiva: numri i ngrënë dhe asnjë pllakë "Plotëso makrot".
    expect(await hero(/^8 dhjetor: 0 kcal$/)).toBeInTheDocument()
    expect(screen.queryAllByRole('link', { name: /^Plotëso makrot/ })).toHaveLength(0)
    // Dita e kaluar: asnjë vakt i radhës; çdo vakt pa regjistrim është "pa regjistruar".
    expect(within(await timeline()).queryAllByText(/^I radhës/).length).toBe(0)
    expect(within(await timeline()).getByRole('button', { name: 'Darka, 20:00, pa regjistruar' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kthehu te sot' }))
    expect(await screen.findByText('Sot · 9 dhjetor')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dita tjetër' }))
    expect(await screen.findByRole('button', { name: 'Kthehu te sot' })).toHaveTextContent('10 dhjetor')
    expect(screen.getByRole('button', { name: 'Dita tjetër' })).toBeDisabled()
    expect(within(await timeline()).getByRole('region', { name: 'Mëngjesi 1' })).toHaveTextContent('I radhës')
    expect(within(await timeline()).queryAllByText(/pas \d+ min/).length).toBe(0)
  })

  it('rripi i suplementeve: gjurma e ditës, grupi i hapur, "E mora" me "Zhbëj", "Të N"', async () => {
    const user = userEvent.setup()
    await renderPage()
    const section = await screen.findByRole('region', { name: /^Suplementet/ })
    expect(section).toHaveTextContent('Suplementet0 nga 5')
    // Orët me suplemente; ora e vaktit të radhës është e hapur (korniza e prushit).
    expect(within(section).getByRole('group', { name: 'Orët e suplementeve' })).toHaveTextContent('07:001')
    const lunchSlot = within(section).getByRole('button', { name: '13:00: 1 suplement' })
    expect(lunchSlot).toHaveAttribute('aria-pressed', 'true')
    expect(lunchSlot.className).toContain('border-ember-text')
    expect(within(section).getByText('Dreka · 13:00')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'E mora: Multivitaminë' }))
    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('E mora: MultivitaminëZhbëj')
    expect(await within(section).findByRole('button', { name: '13:00: u morën' })).toBeInTheDocument()
    expect(section).toHaveTextContent('Suplementet1 nga 5')
    // Grupi u mbyll: hapet i pari me suplemente të mbetura. Ora e gjumit ka dy: "Të 2".
    await user.click(within(section).getByRole('button', { name: '22:30: 2 suplemente' }))
    expect(within(section).getByText('Para gjumit · 22:30')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Të 2 të marra: Para gjumit' }))
    expect(await within(section).findByRole('button', { name: '22:30: u morën' })).toBeInTheDocument()
    expect(section).toHaveTextContent('Suplementet3 nga 5')
    // "Zhbëj" kthen të dyja.
    await user.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Zhbëj' }))
    expect(await within(section).findByRole('button', { name: '22:30: 2 suplemente' })).toBeInTheDocument()
    // Chipi i marrë mbetet i zbehur; prekja e tij heq shenjën.
    await user.click(within(section).getByRole('button', { name: '13:00: u morën' }))
    const taken = within(section).getByRole('button', { name: 'Marrë: Multivitaminë. Prek për ta hequr shenjën' })
    expect(taken).toHaveAttribute('aria-pressed', 'true')
    expect(taken.className).toContain('opacity-60')
    await user.click(taken)
    expect(await within(section).findByRole('button', { name: '13:00: 1 suplement' })).toBeInTheDocument()
    expect(section).toHaveTextContent('Suplementet0 nga 5')
  })

  it('"N nga M" hap fletën e ditës me grupet, kutitë dhe evidencën; "Ndrysho listën" e çaktivizon një suplement', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Suplementet e ditës: 0 nga 5. Hap listën' }))
    const sheet = await screen.findByRole('dialog', { name: 'Suplementet e ditës' })
    expect(sheet).toHaveTextContent('0 nga 5 · e mërkurë, 9 dhjetor')
    const bedtime = within(sheet).getByRole('region', { name: 'Para gjumit · 22:30' })
    expect(within(bedtime).getByRole('checkbox', { name: /ZMA/ }).closest('label')).toHaveTextContent('ZMA1 dozëE dobët')
    expect(within(sheet).getByRole('link', { name: 'Shto suplement' })).toHaveAttribute('href', '/ushqimi/suplementi')
    await user.click(within(bedtime).getByRole('checkbox', { name: /ZMA/ }))
    await waitFor(() => expect(sheet).toHaveTextContent('1 nga 5'))
    await user.click(within(bedtime).getByRole('checkbox', { name: /ZMA/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Ndrysho listën' }))
    const zma = await within(sheet).findByRole('switch', { name: /ZMA/ })
    expect(zma.closest('label')).toHaveTextContent('E dobët pa mungesë')
    await user.click(zma)
    await user.click(within(sheet).getByRole('button', { name: 'Gata' }))
    await user.click(within(sheet).getByRole('button', { name: 'Mbyll' }))
    await waitFor(() => expect(screen.getByRole('region', { name: /^Suplementet/ })).toHaveTextContent('Suplementet0 nga 4'))
    // E kthen, që testet e tjera të kenë të njëjtën listë.
    const { setSupplementEnabled, supplementList } = await import('@/data/supplements')
    for (const item of await supplementList(data.store)) if (!item.enabled) await setSupplementEnabled(data.store, item.id, true)
  })

  it('fleta e vaktit: artikujt e planit me "Ndërro", veprimet e shpejta dhe "Si në plan" që mbyll fletën me njoftim', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await within(await screen.findByRole('region', { name: 'Dreka' })).findByRole('button', { name: 'Ndrysho' }))
    const sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(sheet).toHaveTextContent('Në plan · 495 kcal')
    expect(within(sheet).getByRole('region', { name: 'Pjata' })).toHaveTextContent(/Proteina42 g/)
    expect(within(sheet).getByRole('button', { name: 'Ndërro Ton albacore në ujë' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Ton albacore në ujë: 1 kanoçe$/ })).toHaveAttribute('aria-expanded', 'false')
    expect(within(sheet).getByRole('link', { name: 'Shto ushqim' })).toHaveAttribute('href', '/ushqimi/shto/lunch')
    expect(within(sheet).getByRole('link', { name: 'Barkodi' })).toHaveAttribute('href', '/ushqimi/shto/lunch?barkod=1')
    expect(within(sheet).getByRole('button', { name: 'Foto' })).toBeEnabled()
    expect(within(sheet).getByRole('button', { name: 'Makrot' })).toBeEnabled()
    expect(within(sheet).getByRole('button', { name: 'Si dje' })).toBeDisabled()
    expect(within(sheet).getByRole('button', { name: 'E mora: Multivitaminë' })).toHaveAttribute('aria-pressed', 'false')
    const plan = within(sheet).getByRole('button', { name: /^Si në plan/ })
    expect(plan).toHaveTextContent('4 ushqime · 495 kcal')
    expect(within(sheet).getAllByRole('button').filter((button) => button.className.includes('bg-ember'))).toHaveLength(1)
    await user.click(plan)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByRole('status')).toHaveTextContent('U shtua te Dreka · 495 kcalZhbëj')
    // Vakti i regjistruar: fleta tregon regjistrimet me heqjen.
    await user.click(await within(await timeline()).findByRole('button', { name: 'Dreka, 13:00, 495 kcal, 42 g proteinë' }))
    const logged = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(logged).getByRole('button', { name: 'Hiq Mollë' }))
    expect(await within(logged).findByText(/^379 kcal/)).toBeInTheDocument()
    expect(within(logged).queryByRole('button', { name: /^Si në plan/ })).toBeNull()
    await user.click(within(logged).getByRole('button', { name: 'Mbyll' }))
    // Vakti kthehet në gjendjen e mëparshme për provat tjera.
    for (const row of await dayRows()) await data.store.remove('diary_entries', row.id)
  })

  it('kutia kthehet me `state.boxed`: njoftimi me "Zhbëj" heq çfarë u shkrua (V201)', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await screen.findByRole('textbox', { name: 'Çfarë hëngre?' })
    const water = await data.store.put('water_logs', { date: '2026-12-09', ml: 500, logged_at: '2026-12-09T10:00:00.000Z' })
    const written = { diary_entries: [], water_logs: [water.id], supplement_logs: [], set_logs: [], workout_sessions: [], program_state: [], setsKept: false }
    await act(() => router.navigate('/ushqimi', { state: { boxed: { written, rows: 1, kcal: 0 } } }))
    const toast = await screen.findByText('U regjistrua 1 rresht')
    await user.click(within(toast.closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await data.store.get('water_logs', water.id)).toBeUndefined())
  })

  it('ushqimi i shënuar: sasia ndryshohet dhe heqja kthehet me "Zhbëj", brenda fletës së hapur (V201)', async () => {
    const user = userEvent.setup()
    const { logTemplateMeal } = await import('@/data/nutrition')
    await logTemplateMeal(data.store, TODAY, 'lunch')
    const before = (await dayRows()).find((row) => Number(row.kcal) > 0 && Number(row.grams) === 100) ?? (await dayRows())[0]
    await renderPage('/ushqimi?vakti=lunch')
    const sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Mollë: / }))
    const amount = await screen.findByRole('dialog', { name: 'Mollë' })
    // Molla e planit ka porcionin e vet (V204): hapi është një copë, jo 10 g.
    await user.click(within(amount).getByRole('button', { name: 'Një më shumë' }))
    await user.click(within(amount).getByRole('button', { name: /^Ruaj sasinë/ }))
    const back = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(await within(back).findByRole('status')).toHaveTextContent('Mollë: sasia u ndryshuaZhbëj')
    expect(screen.getAllByRole('status')).toHaveLength(1)
    const total = async () => (await dayRows()).reduce((sum, row) => sum + Number(row.kcal), 0)
    const changed = await total()
    expect(changed).toBeGreaterThan(495)
    pause()
    await user.click(within(back).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await total()).toBeCloseTo(495, 0))

    await user.click(within(back).getByRole('button', { name: 'Hiq Mollë' }))
    expect(await within(back).findByRole('status')).toHaveTextContent('Mollë u hoqZhbëj')
    await waitFor(async () => expect(await dayRows()).toHaveLength(3))
    expect(screen.getByRole('dialog', { name: 'Dreka · 13:00' })).toBeInTheDocument()
    await user.click(within(back).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await dayRows()).toHaveLength(4))
    expect((await dayRows()).map((row) => row.id)).toContain(before.id)
    await act(async () => language.set('en'))
    expect(within(back).getByRole('button', { name: /^Change the amount of Apple: / })).toBeInTheDocument()
    await user.click(within(back).getByRole('button', { name: 'Remove Apple' }))
    expect(await within(back).findByRole('status')).toHaveTextContent('Apple removedUndo')
    for (const row of await dayRows()) await data.store.remove('diary_entries', row.id)
  })

  it('"Ndrysho" te vakti i planit vlen vetëm sot; "Ruaje te Plani im" është veprim i dytë me "Zhbëj" (V202)', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await within(await screen.findByRole('region', { name: 'Dreka' })).findByRole('button', { name: 'Ndrysho' }))
    let sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).queryByRole('button', { name: 'Ruaje te Plani im' })).toBeNull()
    await user.click(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Ton albacore në ujë/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Më shumë ton albacore në ujë' }))
    const log = within(sheet).getByRole('button', { name: /^Regjistro listën/ })
    expect(log).toHaveTextContent(/4 ushqime · \d+ kcal/)
    expect(log).not.toHaveTextContent('495 kcal')
    expect(within(sheet).queryByRole('button', { name: /^Si në plan/ })).toBeNull()
    expect(await data.store.all('meal_templates')).toHaveLength(0)

    await user.click(within(sheet).getByRole('button', { name: 'Ruaje te Plani im' }))
    expect(await within(sheet).findByRole('status')).toHaveTextContent('Dreka: u ruajt te Plani imZhbëj')
    expect(await data.store.all('meal_templates')).toMatchObject([{ meal: 'lunch', day_type: 'rest' }])
    expect(await within(sheet).findByRole('button', { name: /^Si në plan/ })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await data.store.all('meal_templates')).toHaveLength(0))

    // Ndërrimi në vend: e njëjta fletë si te Plani im, për sot.
    await user.click(within(sheet).getByRole('button', { name: 'Ndërro Ton albacore në ujë' }))
    const swap = await screen.findByRole('dialog', { name: 'Ndërro ton albacore në ujë' })
    await user.click(within(swap).getAllByRole('button', { pressed: false })[0])
    await user.click(within(swap).getByRole('button', { name: /^Ndërro me / }))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).queryByRole('button', { name: /Ton albacore/ })).toBeNull()
    pause()
    await user.click(within(sheet).getByRole('button', { name: /^Regjistro listën/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await dayRows()).toHaveLength(4)
    expect(await data.store.all('meal_templates')).toHaveLength(0)
    for (const row of await dayRows()) await data.store.remove('diary_entries', row.id)
  })

  /** Dreka me tonin 1,5 kanoçe, e paregjistruar. */
  async function editedLunch(user: ReturnType<typeof userEvent.setup>) {
    const sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Ton albacore në ujë/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Më shumë ton albacore në ujë' }))
    expect(within(sheet).getByRole('button', { name: /^Regjistro listën/ })).toBeInTheDocument()
    return sheet
  }

  it('lista e ndryshuar e një vakti nuk kalon te vakti tjetër që hap njoftimi (V202)', async () => {
    const user = userEvent.setup()
    const router = await renderPage('/ushqimi?vakti=lunch')
    await editedLunch(user)
    await act(() => router.navigate('/ushqimi?vakti=bedtime'))
    const other = await screen.findByRole('dialog', { name: /· 22:30$/ })
    expect(within(other).queryByRole('button', { name: /Ton albacore/ })).toBeNull()
    expect(within(other).queryByRole('button', { name: /^Regjistro listën/ })).toBeNull()
  })

  it('mbrapa dhe ✕ te "Ndërro" dhe "Sasia" kthejnë te fleta e vaktit me listën e ndryshuar', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await user.click(await within(await screen.findByRole('region', { name: 'Dreka' })).findByRole('button', { name: 'Ndrysho' }))
    let sheet = await editedLunch(user)
    await user.click(within(sheet).getByRole('button', { name: /^Ndërro Bukë/ }))
    await screen.findByRole('dialog', { name: /^Ndërro bukë/ })
    await act(() => router.navigate(-1))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).getByRole('button', { name: /^Regjistro listën/ })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: /^Ndërro Bukë/ }))
    await user.click(within(await screen.findByRole('dialog', { name: /^Ndërro bukë/ })).getByRole('button', { name: 'Mbyll' }))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).getByRole('button', { name: /^Regjistro listën/ })).toBeInTheDocument()
    // Një hyrje e vetme për fletën e sipërme: mbrapa i radhës mbyll vaktin.
    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.search).toBe('')
  })

  it('"Sasia" rri te adresa; një adresë e vjetër ose e pavlefshme hap thjesht fletën e vaktit', async () => {
    const user = userEvent.setup()
    const { logTemplateMeal } = await import('@/data/nutrition')
    await logTemplateMeal(data.store, TODAY, 'lunch')
    const router = await renderPage('/ushqimi?vakti=lunch')
    let sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Mollë: / }))
    await screen.findByRole('dialog', { name: 'Mollë' })
    await act(() => router.navigate(-1))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Mollë: / })).toBeInTheDocument()
    for (const address of ['/ushqimi?vakti=lunch&sasia=nuk-ka', '/ushqimi?vakti=lunch&zevendeso=9', '/ushqimi?vakti=lunch&zevendeso=']) {
      await act(() => router.navigate(address))
      expect(screen.getByRole('dialog', { name: 'Dreka · 13:00' })).toBeInTheDocument()
    }
    for (const row of await dayRows()) await data.store.remove('diary_entries', row.id)
  })

  it('prekja e dyfishtë: menjëherë pas "Ndërro me…" dhe "Ruaj sasinë" butonat e fundit nuk marrin prekje', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await act(() => router.navigate('/ushqimi?vakti=lunch'))
    let sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    pause()
    await user.click(within(sheet).getByRole('button', { name: 'Ndërro Ton albacore në ujë' }))
    const swap = await screen.findByRole('dialog', { name: 'Ndërro ton albacore në ujë' })
    await user.click(within(swap).getAllByRole('button', { pressed: false })[0])
    await user.click(within(swap).getByRole('button', { name: /^Ndërro me / }))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: /^Regjistro listën/ }))
    // Regjistrimi është asinkron: pritet pak, që një prekje e pranuar të duket.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(screen.getByRole('dialog', { name: 'Dreka · 13:00' })).toBeInTheDocument()
    expect(await dayRows()).toHaveLength(0)
    pause()
    await user.click(within(sheet).getByRole('button', { name: /^Regjistro listën/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(await within(await timeline()).findByRole('button', { name: /^Dreka, 13:00, / }))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: /^Ndrysho sasinë e Mollë: / }))
    const amount = await screen.findByRole('dialog', { name: 'Mollë' })
    await user.click(within(amount).getByRole('button', { name: 'Një më shumë' }))
    await user.click(within(amount).getByRole('button', { name: /^Ruaj sasinë/ }))
    sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    const toast = await within(sheet).findByText('Mollë: sasia u ndryshua')
    await user.click(within(toast.closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Zhbëj' }))
    expect(within(sheet).getByText('Mollë: sasia u ndryshua')).toBeInTheDocument()
    for (const row of await dayRows()) await data.store.remove('diary_entries', row.id)
  })

  it('fusha "Çfarë hëngre?": Enter dhe butoni njësoj, emri te kërkimi dhe sasia te kutia (V206), barkodi', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    const field = await screen.findByRole('textbox', { name: 'Çfarë hëngre?' })
    await user.type(field, 'vezë')
    expect(screen.getByRole('button', { name: 'Kërko' })).toBeEnabled()
    expect(field).toHaveAttribute('enterkeyhint', 'search')
    await user.click(screen.getByRole('button', { name: 'Skano barkodin' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi/shto/lunch'))
    expect(router.state.location.search).toBe('?barkod=1')
    await router.navigate('/ushqimi')
    await user.type(await screen.findByRole('textbox', { name: 'Çfarë hëngre?' }), 'vezë{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi/shto/lunch'))
    expect(router.state.location.search).toBe('?q=vez%C3%AB')
    await router.navigate('/ushqimi')
    await user.type(await screen.findByRole('textbox', { name: 'Çfarë hëngre?' }), 'dy vezë{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'))
    expect(router.state.location.state).toEqual({ text: 'dy vezë', send: true, from: '/ushqimi' })
    await router.navigate('/ushqimi')
    await user.type(await screen.findByRole('textbox', { name: 'Çfarë hëngre?' }), 'pesë feta bukë')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'))
    expect(router.state.location.state).toEqual({ text: 'pesë feta bukë', send: true, from: '/ushqimi' })
  })

  it('"me" te "Çfarë hëngre?": emri që ke ti ose Lista shkon te kërkimi, pjesa tjetër te kutia (V206)', async () => {
    const user = userEvent.setup()
    const { createCustomFood, removeFood } = await import('@/data/foods')
    const values = { kcal: 200, proteinG: 5, carbsG: 30, fatG: 7 }
    await createCustomFood(data.store, { name: 'Byrek me kungull', ...values })
    await removeFood(data.store, await createCustomFood(data.store, { name: 'Byrek me qershi', ...values }))
    const router = await renderPage()
    const write = async (text: string) => {
      await act(() => router.navigate('/ushqimi'))
      const field = await screen.findByRole('textbox', { name: 'Çfarë hëngre?' })
      await user.clear(field)
      await user.type(field, text)
      return field
    }
    // Ushqimi yt dhe një pjatë e Listës: butoni e thotë dhe Enter e hap kërkimin.
    for (const text of ['byrek me kungull', 'lakror me hithra']) {
      const field = await write(text)
      expect(await screen.findByRole('button', { name: 'Kërko' }, { timeout: 5000 })).toBeEnabled()
      expect(field).toHaveAttribute('enterkeyhint', 'search')
      await user.keyboard('{Enter}')
      await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi/shto/lunch'))
      expect(new URLSearchParams(router.state.location.search).get('q')).toBe(text)
    }
    // Një ushqim i hequr dhe dy ushqime: kutia. Enter pret përgjigjen.
    for (const text of ['byrek me qershi', 'kos me zgjurla']) {
      await write(`${text}{Enter}`)
      await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'))
      expect(router.state.location.state).toMatchObject({ text, send: true })
    }
    language.set('en')
    await act(() => router.navigate('/ushqimi'))
    await user.type(await screen.findByRole('textbox', { name: 'What did you eat?' }), 'lakror with nettles')
    expect(await screen.findByRole('button', { name: 'Send' })).toBeEnabled()
  })

  it('te një ditë tjetër fleta e vaktit dhe fusha poshtë e çojnë ditën te lidhja (V167a)', async () => {
    const user = userEvent.setup()
    const router = await renderPage('/ushqimi?data=2026-12-07&vakti=lunch')
    const sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    expect(within(sheet).getByRole('link', { name: 'Shto ushqim' })).toHaveAttribute('href', '/ushqimi/shto/lunch?data=2026-12-07')
    expect(within(sheet).getByRole('link', { name: 'Barkodi' })).toHaveAttribute('href', '/ushqimi/shto/lunch?data=2026-12-07&barkod=1')

    const open = async () => {
      await act(() => router.navigate('/ushqimi?data=2026-12-07'))
      return screen.findByRole('textbox', { name: 'Çfarë hëngre?' })
    }
    const search = () => new URLSearchParams(router.state.location.search)
    await open()
    await user.click(screen.getByRole('button', { name: 'Skano barkodin' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
    expect([...search()]).toEqual([['data', '2026-12-07'], ['barkod', '1']])
    await user.type(await open(), 'vezë{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
    expect([...search()]).toEqual([['data', '2026-12-07'], ['q', 'vezë']])
    await user.type(await open(), 'pesë feta bukë')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'))
    expect(router.state.location.state).toEqual({ text: 'pesë feta bukë', send: true, from: '/ushqimi?data=2026-12-07', date: '2026-12-07' })
  })

  it('"A e dije?" pas regjistrimit (§0.3e): karta poshtë vaktit me ushqimin e faktit; "×" e mbyll për sot', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByRole('region', { name: 'Dreka' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'A e dije?' })).not.toBeInTheDocument()
    await user.click(within(screen.getByRole('region', { name: 'Dreka' })).getByRole('button', { name: 'Si në plan' }))
    const card = await screen.findByRole('region', { name: 'A e dije?' })
    // Dreka e Jimit: toni dhe buka integrale kanë fakte (molla dhe majoneza jo).
    expect(['Ton albacore në ujë', 'Bukë integrale']).toContain(within(card).getByText(/^(Ton albacore në ujë|Bukë integrale)$/).textContent)
    const row = within(await timeline()).getByRole('button', { name: /^Dreka, 13:00/ })
    expect(row.closest('li')?.nextElementSibling?.contains(card)).toBe(true)
    await waitFor(async () => expect((await data.store.where('learn_events', 'kind', 'fact')).map((entry) => [entry.date, entry.place])).toEqual([[TODAY, 'food']]))
    await user.click(within(card).getByRole('button', { name: 'Mbyll për sot' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'A e dije?' })).not.toBeInTheDocument())
    // Pastrimi për provat që vijnë.
    for (const entry of await dayRows()) await data.store.remove('diary_entries', entry.id)
    for (const entry of await data.store.where('learn_events', 'kind', 'fact')) await data.store.remove('learn_events', entry.id)
  })

  it('në anglisht: kreu, ora, suplementet, vaktet dhe fusha', async () => {
    const user = userEvent.setup()
    language.set('en')
    await renderPage()
    expect(await screen.findByText('Today · 9 December')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Food' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous day' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Day type: rest/ })).toHaveTextContent('Rest')
    expect(await hero(/^Today: 0 of 3,037 kcal, 3,037 left$/)).toHaveTextContent('0Protein todayof 260 gCalories0 / 3,037Carbs0 / 255 gFat0 / 108 g')
    expect(await screen.findByRole('button', { name: 'Water: 0.0 of 2.75 litres. Open glasses' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Fill my macros: 260 g protein left' })).toBeInTheDocument()
    const section = screen.getByRole('region', { name: /^Supplements/ })
    expect(section).toHaveTextContent('Supplements0 of 5')
    expect(within(section).getByRole('button', { name: '13:00: 1 supplement' })).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Took it: Multivitamin' })).toBeInTheDocument()
    const line = screen.getByRole('region', { name: 'Day' })
    expect(within(line).getByRole('button', { name: 'Breakfast 1, 07:00, not logged' })).toBeInTheDocument()
    expect(within(line).getByRole('button', { name: 'Lunch, 13:00, next' })).toHaveTextContent('LunchNext · Albacore tuna in water, wholemeal bread, light mayonnaise, apple')
    const next = screen.getByRole('region', { name: 'Lunch' })
    expect(within(next).getByText('Next · in 20 min')).toBeInTheDocument()
    expect(within(next).getByText('Albacore tuna in water, wholemeal bread, light mayonnaise, apple')).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: 'As planned' })).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(within(line).getByRole('button', { name: 'Afternoon snack, 15:30, coming up' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Food plan' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Targets', 'My plan', 'Meal times'])
    expect(screen.getByRole('textbox', { name: 'What did you eat?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[ëç]/)

    await user.click(within(next).getByRole('button', { name: 'Edit' }))
    const sheet = await screen.findByRole('dialog', { name: 'Lunch · 13:00' })
    expect(within(sheet).getByRole('button', { name: 'Swap Albacore tuna in water' })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Add food' })).toHaveAttribute('href', '/ushqimi/shto/lunch')
    expect(within(sheet).getByRole('button', { name: 'Like yesterday' })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Barcode' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /^As planned/ })).toHaveTextContent('4 items · 495 kcal')
    await user.click(within(sheet).getByRole('button', { name: /^Change the amount of Albacore tuna in water/ }))
    await user.click(within(sheet).getByRole('button', { name: 'More albacore tuna in water' }))
    expect(within(sheet).getByRole('button', { name: /^Log this list/ })).toHaveTextContent(/4 items · \d+ kcal/)
    expect(within(sheet).getByRole('button', { name: 'Save to My plan' })).toBeInTheDocument()
  })

  // V2-E2-03: pa profil, objektivat vijnë nga Jimi dhe ekrani fton te kalkulatori.
  it('objektivat e Jimit me ftesën te Objektivat', async () => {
    await renderPage()
    expect(await screen.findByText('Llogarit objektivat e tua')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Llogarit' })).toHaveAttribute('href', '/ushqimi/objektivat')
    expect(screen.getByRole('link', { name: 'Objektivat' })).toHaveAttribute('href', '/ushqimi/objektivat')
  })

  it('V149: dje nuk ka kartë në krye, as vakt të radhës', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByRole('region', { name: 'Dreka' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dita e kaluar' }))
    expect(await screen.findByRole('button', { name: 'Kthehu te sot' })).toHaveTextContent('8 dhjetor')
    await timeline()
    expect(screen.queryByRole('region', { name: 'Dreka' })).toBeNull()
    expect(screen.queryByText(/^I radhës/)).toBeNull()
  })

  it('karta e Planit tim (V94): del pas përgjigjes te "Si ha ti" sa kohë plani është i Jimit; "Jo tani" e heq; jo me "Plani i Jimit"', async () => {
    const { saveFoodLogging } = await import('@/data/schedule-settings')
    const { setTargetsChoice } = await import('@/data/targets-profile')
    window.localStorage.clear()
    await renderPage()
    // Pa përgjigje: karta e dy pyetjeve, jo ajo e planit.
    expect(await screen.findByText('Bëje Ushqimin tëndin')).toBeInTheDocument()
    expect(screen.queryByText('Plani yt është ende ai i Jimit')).not.toBeInTheDocument()
    await saveFoodLogging(data.store, 'day')
    expect(await screen.findByText('Plani yt është ende ai i Jimit')).toBeInTheDocument()
    expect(screen.queryByText('Bëje Ushqimin tëndin')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Hap Planin tim' })).toHaveAttribute('href', '/ushqimi/plani')
    await userEvent.click(screen.getByRole('button', { name: 'Jo tani' }))
    expect(screen.queryByText('Plani yt është ende ai i Jimit')).not.toBeInTheDocument()
    cleanup()

    // Me objektivat personale dhe bazën e Vrullit plani nuk është i Jimit, ndaj karta nuk del (V106).
    window.localStorage.clear()
    const { savePlanBase } = await import('@/data/plan-base')
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain' }, '2026-12-01')
    await savePlanBase(data.store, 'vrull')
    await renderPage()
    await timeline()
    expect(screen.queryByText('Plani yt është ende ai i Jimit')).not.toBeInTheDocument()
    await savePlanBase(data.store, 'jim')
    expect(await screen.findByText('Plani yt është ende ai i Jimit')).toBeInTheDocument()
    cleanup()

    // Me "Plani i Jimit" te Objektivat plani i Jimit është zgjedhja, ndaj karta nuk del.
    window.localStorage.clear()
    await setTargetsChoice(data.store, 'jim', TODAY)
    await renderPage()
    await timeline()
    expect(screen.queryByText('Plani yt është ende ai i Jimit')).not.toBeInTheDocument()
    expect(screen.queryByText('Bëje Ushqimin tëndin')).not.toBeInTheDocument()
    window.localStorage.clear()
  })

  it('V149, V160: kush shënon në mbrëmje e ka "Mbyll ditën" para kartës nga ora 19:00; më herët rresht i ngjeshur pas vakteve', async () => {
    const { saveFoodLogging } = await import('@/data/schedule-settings')
    await saveFoodLogging(data.store, 'evening')
    try {
      // 12:40: vakti i radhës në krye, "Mbyll ditën" poshtë ditës si rresht i vogël.
      await renderPage()
      const card = await screen.findByRole('region', { name: 'Dreka' })
      const supplements = screen.getByRole('region', { name: /^Suplementet/ })
      const early = screen.getByRole('link', { name: /^Mbyll ditën/ })
      expect(card.compareDocumentPosition(early) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(supplements.compareDocumentPosition(early) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(early).toHaveClass('min-h-11')
      expect(early).toHaveTextContent(/vakte pa shënuar/)
      cleanup()

      // 20:15: "Mbyll ditën" i madh, para kartës së vaktit, pastaj suplementet.
      vi.setSystemTime(new Date('2026-12-09T20:15:00'))
      await renderPage()
      const close = await screen.findByRole('link', { name: /^Mbyll ditën/ })
      const evening = screen.getByRole('region', { name: /^Suplementet/ })
      expect(close).toHaveClass('min-h-button')
      expect(close.compareDocumentPosition(evening) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const next = screen.queryByRole('region', { name: 'Darka' })
      if (next) expect(close.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(screen.getAllByRole('link', { name: /^Mbyll ditën/ })).toHaveLength(1)
    } finally {
      cleanup()
      vi.setSystemTime(new Date('2026-12-09T12:40:00'))
      await saveFoodLogging(data.store, 'day')
    }
  })
  it('pas mesnate kreu thotë "Dje" dhe deri kur shkon ushqimi te dita e djeshme (V108)', async () => {
    // 01:30 e 10 dhjetorit, zgjimi 07:00: dita e ushqimit mbetet 9 dhjetori deri në 04:00.
    vi.setSystemTime(new Date('2026-12-10T01:30:00'))
    try {
      await renderPage()
      expect(await screen.findByText('Dje · 9 dhjetor')).toBeInTheDocument()
      expect(screen.getByText('Pas mesnate, deri në 04:00, ushqimi shkon te kjo ditë')).toBeInTheDocument()
      expect(screen.queryByText(/^Sot · /)).not.toBeInTheDocument()
      cleanup()
      language.set('en')
      await renderPage()
      expect(await screen.findByText('Yesterday · 9 December')).toBeInTheDocument()
      expect(screen.getByText('After midnight, until 04:00, food goes to this day')).toBeInTheDocument()
      cleanup()
      // Pas ndërrimit të ditës kreu kthehet te "Sot".
      language.set('sq')
      vi.setSystemTime(new Date('2026-12-10T04:00:00'))
      await renderPage()
      expect(await screen.findByText('Sot · 10 dhjetor')).toBeInTheDocument()
      expect(screen.queryByText(/^Pas mesnate/)).not.toBeInTheDocument()
    } finally {
      vi.setSystemTime(new Date('2026-12-09T12:40:00'))
    }
  })
  it('një suplement me kohë që dita s\'e ka si vakt: rreshti te "Dita", rripi, fleta dhe "E mora" (V198)', async () => {
    const user = userEvent.setup()
    const { saveFoodSetup } = await import('@/data/schedule-settings')
    const { saveSupplement, removeSupplement, supplementList } = await import('@/data/supplements')
    await saveFoodSetup(data.store, { meals: 4, logging: 'day' }, '2026-12-01')
    const { setSupplementEnabled } = await import('@/data/supplements')
    const enabled = (await supplementList(data.store)).filter((item) => item.enabled)
    for (const item of enabled) await setSupplementEnabled(data.store, item.id, false)
    const id = await saveSupplement(data.store, { name: 'Whey Gold', kind: 'protein', doseAmount: 1, doseUnit: 'scoop', scoopG: 30, timing: ['bedtime'], macros: { kcal: 120, proteinG: 24, carbsG: 3, fatG: 1 }, countsAsFood: true })
    await renderPage()
    expect(within(await timeline()).getByRole('group', { name: 'Para gjumit · 22:30' })).toHaveTextContent('Whey Gold')
    const section = screen.getByRole('region', { name: /^Suplementet/ })
    expect(section).toHaveTextContent('Suplementet0 nga 1')
    await user.click(screen.getByRole('button', { name: 'Suplementet e ditës: 0 nga 1. Hap listën' }))
    const sheet = await screen.findByRole('dialog', { name: 'Suplementet e ditës' })
    expect(within(sheet).getByRole('region', { name: 'Para gjumit · 22:30' })).toHaveTextContent('Whey Gold')
    cleanup()
    // Njoftimi i asaj ore hap po atë fletë; mbyllja kthehet te dita.
    const router = await renderPage()
    await timeline()
    await act(() => router.navigate(reminderRoute(`supplements|${TODAY}|bedtime`, TODAY)!))
    const fromReminder = await screen.findByRole('dialog', { name: 'Suplementet e ditës' })
    expect(within(fromReminder).getByRole('checkbox', { name: /Whey Gold/ })).not.toBeChecked()
    // "Ndrysho listën" e fik suplementin e vetëm të asaj ore: fleta nuk mbyllet nën gisht, dhe ndryshimi kthehet.
    await user.click(within(fromReminder).getByRole('button', { name: 'Ndrysho listën' }))
    const toggle = await within(fromReminder).findByRole('switch', { name: /Whey Gold/ })
    await user.click(toggle)
    await waitFor(() => expect(within(fromReminder).getByRole('switch', { name: /Whey Gold/ })).not.toBeChecked())
    expect(screen.getByRole('dialog', { name: 'Suplementet e ditës' })).toBeInTheDocument()
    await user.click(within(fromReminder).getByRole('switch', { name: /Whey Gold/ }))
    await waitFor(() => expect(within(fromReminder).getByRole('switch', { name: /Whey Gold/ })).toBeChecked())
    // Mbyllja kthehet te dita (Chrome kthen një Promise nga `scrollIntoView`: një pastrim i gabuar e rrëzonte ekranin).
    await user.click(within(fromReminder).getByRole('button', { name: 'Mbyll' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await timeline()).toBeInTheDocument()
    cleanup()
    language.set('en')
    await renderPage()
    const english = within(await screen.findByRole('region', { name: 'Day' })).getByRole('group', { name: 'Before bed · 22:30' })
    await user.click(within(english).getByRole('button', { name: 'Took it: Whey Gold' }))
    await waitFor(() => expect(screen.getByRole('region', { name: /^Supplements/ })).toHaveTextContent('1 of 1'))
    expect((await data.store.where('supplement_logs', 'date', TODAY)).filter((log) => log.supplement_id === id)).toEqual([expect.objectContaining({ timing: 'bedtime' })])
    await removeSupplement(data.store, id)
  })


  it('"mbrapa" nga "Makrot" e vaktit kthen te fleta e vaktit, dhe "Ruaje me emër" e mbyll atë pa mbetur gjë pas', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await act(() => router.navigate('/ushqimi?vakti=lunch'))
    const sheet = await screen.findByRole('dialog', { name: 'Dreka · 13:00' })
    await user.click(within(sheet).getByRole('button', { name: 'Makrot' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dreka · 13:00' })).not.toBeInTheDocument())
    await act(() => router.navigate(-1))
    expect(await screen.findByRole('dialog', { name: 'Dreka · 13:00' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?vakti=lunch')

    // Pas "Ruaje me emër" mbyllen bashkë fleta e emrit dhe ajo e vaktit.
    pause()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Si në plan/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await act(() => router.navigate('/ushqimi?vakti=lunch'))
    pause()
    await user.click(await screen.findByRole('button', { name: 'Ruaje me emër' }))
    const naming = await waitFor(() => {
      const open = screen.getByRole('dialog')
      expect(within(open).getByRole('textbox')).toBeInTheDocument()
      return open
    })
    await user.clear(within(naming).getByRole('textbox'))
    await user.type(within(naming).getByRole('textbox'), 'Dreka ime')
    await user.click(within(naming).getByRole('button', { name: /^Ruaj/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.search).toBe('')
  })
})
