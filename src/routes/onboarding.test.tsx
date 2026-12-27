import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'
import { weightUnit } from '@/lib/weight-unit'
import { OnboardingPage } from './onboarding'
import { BuildStartPage, ProgramEditorPage } from './program-editor'
import { installDoubleTapGuard } from '@/lib/double-tap'
import { tap } from '@/test/tap'
import { onTestFinished } from 'vitest'

// Një store i vërtetë (IndexedDB në memorie) me një përdorues të hyrë.
const data = vi.hoisted(() => ({ store: null as unknown }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`onboarding-${crypto.randomUUID()}`), {
    userId: () => '11111111-1111-4111-8111-111111111111',
  })
  return { store: data.store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(data.store as never) }
})

function renderOnboarding(entry = '/fillimi') {
  const router = createMemoryRouter(
    [
      {
        path: '/fillimi',
        element: <OnboardingPage />,
        // "Ndërto timin" (V2-E1-10): ndërtuesi brenda hapave, si te router.tsx.
        children: [
          { path: 'programi', element: <BuildStartPage /> },
          { path: 'programi/:programId', element: <ProgramEditorPage /> },
        ],
      },
      { path: '/', element: <h1>Sot</h1> },
    ],
    { initialEntries: [entry] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const progress = () => screen.getByRole('progressbar', { name: 'Hapat e parë' })

type User = ReturnType<typeof userEvent.setup>

async function toDays(user: User, weight = '80', sex = 'Burrë') {
  await user.type(screen.getByLabelText('Pesha sot'), weight)
  await user.click(screen.getByRole('button', { name: sex }))
  await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Ditët dhe oraret' })).toBeInTheDocument()
}

/** Nga ditët te objektivat: hapi 4 me nivelin e dhënë (qëllimi 'mass' dhe palestra janë parazgjedhja). */
async function toTargets(user: User, level = 'Mesatar') {
  await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Stërvitja jote' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: level }))
  await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()
}

/** Nga objektivat te programi, me "Plani i Jimit" dhe parazgjedhjet e "Si ha ti". */
async function jimToProgramme(user: User) {
  await user.click(screen.getByRole('radio', { name: 'Plani i Jimit' }))
  await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
  await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Programi për ty' })).toBeInTheDocument()
}

// Hapat e parë sipas bordeve "Gjuha dhe pesha", "Ditët dhe oraret" dhe "Programi" (V2-E1-17).
describe('hapat e parë', () => {
  afterEach(() => {
    language.set('sq')
    weightUnit.set('kg')
  })

  it('kalon shtatë hapat në gjashtë ekrane, ruan profilin dhe nis te Java 0 · Stërvitja 1', async () => {
    const router = renderOnboarding()
    const user = userEvent.setup()

    expect(screen.getByText('Hapi 1 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByRole('heading', { level: 1, name: 'Ti' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Burrë' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Për objektivat e ushqimit dhe programin që të sugjerojmë. Miqtë nuk e shohin.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shqip' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Mbrapa' })).not.toBeInTheDocument()
    await toDays(user, '80,5')

    expect(screen.getByText('Hapat 2 dhe 3 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '3')
    const days = screen.getByRole('group', { name: 'Ditët e stërvitjes' })
    expect(within(days).getAllByRole('button').map((day) => day.textContent)).toEqual(['H', 'M', 'M', 'E', 'P', 'Sh', 'D'])
    expect(screen.getByRole('button', { name: 'E hënë' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'E mërkurë' })).toHaveAttribute('aria-pressed', 'false')
    expect(days).toHaveAccessibleDescription('4 stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.')
    expect(screen.getByRole('button', { name: 'Fillimi, 18:00' })).toHaveAccessibleDescription(
      'E njëjta për të 4 ditët. E ndryshon kur të duash te Cilësimet.',
    )
    expect(screen.getByRole('button', { name: 'Zgjimi, 07:00' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gjumi, 23:00' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))

    // Hapi 4 (V102): niveli kërkohet; qëllimi 'mass' dhe palestra janë parazgjedhja.
    expect(screen.getByRole('heading', { level: 1, name: 'Stërvitja jote' })).toBeInTheDocument()
    expect(screen.getByText('Hapi 4 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '4')
    expect(screen.getByRole('button', { name: 'Masë muskulore' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Palestër' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Mesatar' })).toHaveAccessibleDescription('6 muaj deri 2 vjet')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Zgjidh sa kohë stërvitesh me pesha.')
    expect(screen.getByRole('heading', { level: 1, name: 'Stërvitja jote' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mesatar' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))

    // Hapi 5 (V32): objektivat dalin sapo plotësohen gjatësia dhe aktiviteti (gjinia vjen nga hapi 1).
    expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()
    expect(screen.getByText('Hapi 5 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '5')
    expect(screen.queryByRole('radio', { name: 'Burrë' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Objektivat e tua' })).not.toBeInTheDocument()
    // V95: pa "Më vonë"; "Të miat" është parazgjedhja dhe pa të dhënat hapi nuk kalon.
    expect(screen.queryByRole('button', { name: 'Më vonë' })).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Të miat' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Zgjidh gjatësinë dhe aktivitetin, ose merr Planin e Jimit.')
    expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Gjatësia, cm'), '185')
    await user.click(screen.getByRole('radio', { name: /^Ulur/ }))
    expect(screen.getByRole('region', { name: 'Objektivat e tua' })).toHaveTextContent('Stërvitje2 800kcalPushim2 520kcalProteina161 gçdo ditë')
    expect(screen.getByText('Me peshën 80,5 kg nga hapi 1. Vlerësim, korrigjohet çdo javë.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))

    // Hapi 6 (V94): dy pyetjet e "Si ha ti", të parazgjedhura (4 vakte, në mbrëmje).
    expect(screen.getByRole('heading', { level: 1, name: 'Si ha ti' })).toBeInTheDocument()
    expect(screen.getByText('Hapi 6 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '6')
    expect(screen.getByRole('button', { name: '4 vakte' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Në mbrëmje, të gjitha njëherësh' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/vlen nga nesër/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '5 vakte' }))
    await user.click(screen.getByRole('button', { name: 'Gjatë ditës, vakt pas vakti' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))

    // Hapi 7 (V102): burri mesatar me 4 ditë dhe masë merr Shortcut to Size; dy alternativat poshtë.
    expect(screen.getByRole('heading', { level: 1, name: 'Programi për ty' })).toBeInTheDocument()
    expect(screen.getByText('Hapi 7 nga 7')).toBeInTheDocument()
    expect(progress()).toHaveAttribute('aria-valuenow', '7')
    const programmes = screen.getByRole('radiogroup', { name: 'Programi' })
    expect(within(programmes).getAllByRole('radio')).toHaveLength(3)
    const recommended = within(programmes).getAllByRole('radio')[0]
    expect(recommended).toHaveTextContent(/^I rekomanduar për tyShortcut to Size/)
    expect(recommended).toHaveAttribute('aria-checked', 'true')
    expect(recommended).toHaveTextContent('13 javë · 4 ditë në javë · palestër')
    expect(screen.getByRole('heading', { level: 2, name: 'Ose një nga këto' })).toBeInTheDocument()
    expect(screen.getByText(/^Programet ndjekin udhëzimet e ACSM/)).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    // "Ndërto timin" (E1-10) dhe "Importo nga PDF" (E1-11) poshtë "Ose nis vetë"; programet e miqve
    // (Etapa 4) nuk shfaqen ende.
    expect(screen.getByRole('heading', { level: 2, name: 'Ose nis vetë' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ndërto timin/ })).toHaveTextContent('Nga e para ose nga një shabllon')
    expect(screen.getByRole('button', { name: /^Importo nga PDF/ })).toHaveTextContent('AI e lexon dhe mbush ndërtuesin')
    expect(screen.queryByText(/Ndarë nga/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fillo programin' }))
    // Ekrani pret derisa porta ta çojë te Sot (shih gate.test.tsx).
    expect(await screen.findByRole('button', { name: 'Po ruhet' })).toBeDisabled()
    expect(router.state.location.pathname).toBe('/fillimi')

    const { readProfile } = await import('@/data/profile')
    const { trainingSnapshot } = await import('@/data/training')
    const store = data.store as Parameters<typeof readProfile>[0]
    await vi.waitFor(async () => expect((await store.all('user_settings'))[0]?.onboarded_at).toBeTruthy())
    expect(await readProfile(store)).toEqual({
      weightKg: 80.5,
      weightDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      timesVary: false,
      trainingDays: [1, 2, 4, 5],
      trainingTime: '18:00',
      wakeTime: '07:00',
      sleepTime: '23:00',
    })
    expect(await trainingSnapshot(store)).toMatchObject({ label: 'Java 0', plan: { dayNumber: 1 } })
    const { readTrainingProfile } = await import('@/data/training-profile')
    expect(await readTrainingProfile(store)).toEqual({ level: 'intermediate', goal: 'mass', place: 'gym' })
    expect((await store.all('user_settings'))[0]?.sex).toBe('male')
    const { readTargetsProfile } = await import('@/data/targets-profile')
    await vi.waitFor(async () => expect(await readTargetsProfile(store)).toMatchObject({ sex: 'male', heightCm: 185, activity: 'sedentary', goal: 'gain', from: expect.any(String), choice: null }))
    // Vaktet e hapit 5 vlejnë që nga dita e parë, jo nga nesër.
    const { MEAL_SETS, mealPlanOn, readSchedule } = await import('@/data/schedule-settings')
    const { currentFoodDate } = await import('@/data/nutrition')
    // Objektivat vlejnë nga dita e ushqimit (pas mesnate dita e djeshme, V108), jo nga data e kalendarit.
    expect((await readTargetsProfile(store)).from).toBe(await currentFoodDate(store, store.now()))
    await vi.waitFor(async () => expect((await readSchedule(store)).plan.logging).toBe('day'))
    const today = await currentFoodDate(store, store.now())
    const removed = mealPlanOn((await readSchedule(store)).plan, today).removed
    expect(removed).toEqual(expect.arrayContaining(['breakfast_2', 'bedtime']))
    expect(removed.filter((meal) => MEAL_SETS[5].includes(meal))).toEqual([])
    // "Të miat" (V106, V109): Plani im nis nga Plani i Vrullit dhe suplementet janë lista e re, pa të Jimit.
    const { readPlanBase } = await import('@/data/plan-base')
    await vi.waitFor(async () => expect(await readPlanBase(store)).toBe('vrull'))
    const { supplementList } = await import('@/data/supplements')
    await vi.waitFor(async () => expect((await supplementList(store)).map((item) => [item.name, item.enabled])).toEqual([['Pluhur proteine', false], ['Kreatinë', true], ['Vitaminë D', false]]))
  })

  it('"Ndërto timin": ndërtuesi brenda hapave; "Ruaj programin" i mbyll me programin e ndërtuar', async () => {
    const router = renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '82')
    await toTargets(user, 'I avancuar')
    // "Plani i Jimit" (V95): totalet e planit, pa të dhëna të tjera; hapi 6 kalohet me parazgjedhjet.
    await user.click(screen.getByRole('radio', { name: 'Plani i Jimit' }))
    expect(screen.getByText('Totalet e planit të Jimit, për 72,6–90,7 kg, pa shkallëzim sipas peshës. I ndryshon kur të duash te Ushqimi.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Gjatësia, cm')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    // Hapi 6 me "Plani i Jimit": vetëm pyetja e regjistrimit; vaktet mbeten ato të planit.
    expect(screen.getByText('Një pyetje. Vaktet mbeten ato të planit të Jimit; i ndryshon kur të duash te Ushqimi.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '4 vakte' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Programi për ty' })).toBeInTheDocument()
    const scrolled = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await user.click(screen.getByRole('button', { name: /^Ndërto timin/ }))
    // Një faqe e re nis nga kreu (V225d).
    await waitFor(() => expect(scrolled).toHaveBeenCalledWith(0, 0))
    scrolled.mockRestore()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ndërto programin tënd' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/fillimi/programi')
    await user.click(screen.getByRole('button', { name: /^Upper\/Lower 4 ditë/ }))
    const sheet = screen.getByRole('dialog', { name: 'Upper/Lower 4 ditë' })
    expect(sheet).toHaveAccessibleDescription('8 javë · 4 ditë · sipër dhe poshtë')
    await user.click(within(sheet).getByRole('button', { name: 'Ndërto nga shablloni' }))

    expect(await screen.findByLabelText('Emri i programit')).toHaveValue('Upper/Lower 4 ditë')
    expect(router.state.location.pathname).toMatch(/^\/fillimi\/programi\/[\w-]+$/)
    expect(screen.getByText('Nisur nga shablloni Upper/Lower 4 ditë')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Dita 1, Sipër A/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj programin' }))

    const store = data.store as import('@/data/store').LocalStore
    const active = async () => store.get('programs', String((await store.all('user_settings'))[0]?.active_program_id))
    await vi.waitFor(async () => expect(await active()).toMatchObject({ name: 'Upper/Lower 4 ditë', template: 'upper_lower_4', draft: false }))
    expect((await store.all('user_settings'))[0]?.onboarded_at).toBeTruthy()
    const { trainingSnapshot } = await import('@/data/training')
    expect(await trainingSnapshot(store)).toMatchObject({ programName: 'Upper/Lower 4 ditë', plan: { blockName: 'Bazat', week: 1, dayName: 'Sipër A' } })
    const { readTargetsProfile } = await import('@/data/targets-profile')
    const { readSchedule } = await import('@/data/schedule-settings')
    await vi.waitFor(async () => expect((await readTargetsProfile(store)).choice).toBe('jim'))
    await vi.waitFor(async () => expect((await readSchedule(store)).plan.logging).toBe('evening'))
    // "Ndërto timin" ruan edhe profilin e stërvitjes dhe gjininë.
    const { readTrainingProfile } = await import('@/data/training-profile')
    await vi.waitFor(async () => expect(await readTrainingProfile(store)).toEqual({ level: 'advanced', goal: 'mass', place: 'gym' }))
    expect((await store.all('user_settings'))[0]?.sex).toBe('male')
  })

  it('dy prekje të shpejta te "Vazhdo" nuk kapërcejnë një hap', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    // Roja pas `userEvent`, që i ka të gjitha klikimet te e njëjta pikë.
    onTestFinished(installDoubleTapGuard())
    const forward = () => screen.getByRole('button', { name: 'Vazhdo' })
    await tap(forward(), 1000)
    await tap(forward(), 1120)
    expect(screen.getByRole('heading', { level: 1, name: 'Stërvitja jote' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('gjinia kërkohet para "Vazhdo", me gabim të qartë poshtë', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Pesha sot'), '80')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('group', { name: 'Gjinia' })).toHaveAccessibleDescription(/^Zgjidh gjininë\./)
    expect(screen.getByRole('heading', { level: 1, name: 'Ti' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Grua' }))
    expect(screen.getByRole('button', { name: 'Grua' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('group', { name: 'Gjinia' })).not.toHaveAccessibleDescription(/Zgjidh gjininë/)
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Ditët dhe oraret' })).toBeInTheDocument()
  })

  it('gruaja fillestare në palestër me 3 ditë: Full body me theks te këmbët dhe vithet; alternativa me 4 ditë ndryshon ditët', async () => {
    const router = renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '64', 'Grua')
    await user.click(screen.getByRole('button', { name: 'E premte' }))
    expect(screen.getByRole('group', { name: 'Ditët e stërvitjes' })).toHaveAccessibleDescription('3 stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.')
    // Niveli në formën e gjinisë (programs.levelFemale.*).
    await toTargets(user, 'Fillestare')
    const { readPlanBase } = await import('@/data/plan-base')
    const baseBefore = await readPlanBase(data.store as import('@/data/store').LocalStore)
    await jimToProgramme(user)

    const programmes = screen.getByRole('radiogroup', { name: 'Programi' })
    const [main, first, second] = within(programmes).getAllByRole('radio')
    expect(main).toHaveTextContent('Full body me theks te këmbët dhe vithet')
    expect(main).toHaveTextContent('8 javë · 3 ditë në javë · palestër')
    expect(main).toHaveTextContent('Për kë nis me pesha dhe do forcë e formë')
    expect(first).toHaveTextContent('Full body 3 ditë')
    expect(first).toHaveTextContent('8 javë · 3 ditë · palestër')
    expect(second).toHaveTextContent('Upper/Lower me theks poshtë')
    expect(main).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    // Upper/Lower me theks poshtë ka 4 ditë: ditët bëhen 4 (të zgjedhurat plus e premtja).
    await user.click(second)
    expect(second).toHaveAttribute('aria-checked', 'true')
    expect(main).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('status')).toHaveTextContent('Ditët e stërvitjes bëhen 4: e hënë, e martë, e enjte, e premte')
    await user.click(first)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await user.click(second)
    await user.click(screen.getByRole('button', { name: 'Fillo programin' }))

    // Baza e prove ndahet mes provave: pritet programi i këtij vendimi, jo rreshti i një prove të mëparshme.
    const store = data.store as import('@/data/store').LocalStore
    const active = async () => store.get('programs', String((await store.all('user_settings'))[0]?.active_program_id))
    await vi.waitFor(async () => expect(await active()).toMatchObject({ template: 'upper_lower_glutes_4', draft: false }))
    const { readProfile } = await import('@/data/profile')
    expect((await readProfile(store)).trainingDays).toEqual([1, 2, 4, 5])
    const { readTrainingProfile } = await import('@/data/training-profile')
    await vi.waitFor(async () => expect(await readTrainingProfile(store)).toEqual({ level: 'beginner', goal: 'mass', place: 'gym' }))
    await vi.waitFor(async () => expect((await store.all('user_settings'))[0]?.sex).toBe('female'))
    // Me "Plani i Jimit" hapat nuk ruajnë asnjë bazë (V106).
    expect(await readPlanBase(store)).toBe(baseBefore)
    expect(router.state.location.pathname).toBe('/fillimi')
  })

  it('full body me ditët e parazgjedhura: e hënë, e mërkurë, e premte, pse, dhe "Ndrysho ditët" (V224a); edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '64', 'Grua')
    await toTargets(user, 'Fillestare')
    await jimToProgramme(user)

    expect(screen.getByRole('status')).toHaveTextContent('Ditët e stërvitjes bëhen 3: e hënë, e mërkurë, e premte. Ky program ka 3 ditë në javë. Mes tyre lihet pushim.')
    act(() => language.set('en'))
    expect(screen.getByRole('status')).toHaveTextContent('Your training days become 3: Monday, Wednesday, Friday. This programme has 3 days a week. There is rest between them.')
    act(() => language.set('sq'))

    const [main] = within(screen.getByRole('radiogroup', { name: 'Programi' })).getAllByRole('radio')
    const picked = main.textContent
    await user.click(screen.getByRole('button', { name: 'Ndrysho ditët' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ditët e stërvitjes' })
    expect(within(sheet).getByRole('button', { name: 'E mërkurë' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: 'E premte' }))
    await user.click(within(sheet).getByRole('button', { name: 'E shtunë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Gati' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // Tri ditë të zgjedhura vetë: mbeten siç janë, të dukshme dhe të ndryshueshme, dhe programi mbetet ai që ishte.
    expect(screen.getByRole('status')).toHaveTextContent('Ditët e stërvitjes bëhen 3: e hënë, e mërkurë, e shtunë')
    expect(screen.getByRole('status')).not.toHaveTextContent('Ky program ka')
    expect(screen.getByRole('button', { name: 'Ndrysho ditët' })).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup', { name: 'Programi' })).getAllByRole('radio')[0].textContent).toBe(picked)

    // Etiketa sipër thotë po ato ditë si rreshti poshtë: ato të zgjedhura te fleta, jo ato të hapit 2.
    await user.click(screen.getByRole('button', { name: 'Ndrysho ditët' }))
    const again = await screen.findByRole('dialog', { name: 'Ditët e stërvitjes' })
    await user.click(within(again).getByRole('button', { name: 'E diel' }))
    await user.click(within(again).getByRole('button', { name: 'E enjte' }))
    await user.click(within(again).getByRole('button', { name: 'Gati' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Ditët e stërvitjes bëhen 5')
    expect(screen.getByText('5 ditë', { exact: true })).toBeInTheDocument()
  })

  it('"Ndërto timin" me 3 ditë kur kishe zgjedhur 4: ditët bëhen ato të programit, të thëna para ruajtjes (V253f)', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await toTargets(user)
    await jimToProgramme(user)
    await user.click(screen.getByRole('button', { name: /^Ndërto timin/ }))
    await user.click(await screen.findByRole('button', { name: /^Full body 3 ditë/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Full body 3 ditë' })).getByRole('button', { name: 'Ndërto nga shablloni' }))
    expect(await screen.findByText(/^Ditët e stërvitjes bëhen 3: e hënë, e mërkurë, e premte/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ndrysho ditët' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ditët e stërvitjes' })
    await user.click(within(sheet).getByRole('button', { name: 'E premte' }))
    await user.click(within(sheet).getByRole('button', { name: 'E shtunë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Gati' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/^Ditët e stërvitjes bëhen 3: e hënë, e mërkurë, e shtunë/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj programin' }))
    const store = data.store as import('@/data/store').LocalStore
    await vi.waitFor(async () => expect((await store.all('user_settings'))[0]?.training_days).toEqual([1, 3, 6]))
  })

  it('"Të gjitha programet" rri te adresa: mbrapa e mbyll (V253i)', async () => {
    const router = renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await toTargets(user)
    await jimToProgramme(user)
    await user.click(screen.getByRole('button', { name: 'Të gjitha' }))
    expect(screen.getByRole('dialog', { name: 'Të gjitha programet' })).toBeInTheDocument()
    expect(router.state.location.search).toContain('lista')
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Programi për ty' })).toBeInTheDocument()
  })

  it('programi nën nivelin thotë pse, dhe çipi i qëllimit del vetëm kur qëllimi ndikoi (V253h); edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await user.click(screen.getByRole('button', { name: 'E premte' }))
    await toTargets(user)
    await jimToProgramme(user)
    expect(screen.getByText('Me 3 ditë në javë ky program të shkon më mirë. Programet e nivelit tënd nisin nga 4 ditë.')).toBeInTheDocument()
    expect(screen.queryByText('Masë muskulore')).not.toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('With 3 days a week this programme suits you best. Programmes at your level start at 4 days.')).toBeInTheDocument()
  })

  it('niveli te çdo kartë; në shtëpi mbi fillestar: fjalia e ndershme dhe "ndërto vetë", pa programe palestre (V224c); edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '64', 'Grua')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Mesatare' }))
    await user.click(screen.getByRole('button', { name: 'Shtëpi, me dumbbell' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await jimToProgramme(user)

    const programmes = screen.getByRole('radiogroup', { name: 'Programi' })
    const cards = within(programmes).getAllByRole('radio')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Fillestare · 8 javë · 3 ditë në javë · shtëpi')
    expect(programmes).toHaveTextContent('I vetmi program për në shtëpi, për fillestarë. Shto përsëritje dhe ngadalëso uljen.')
    expect(screen.queryByText('Ose një nga këto')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Ose ndërto vetë' })).toHaveTextContent('Ndërto timin')
    act(() => language.set('en'))
    expect(screen.getByRole('radiogroup', { name: 'Programme' })).toHaveTextContent('The only home programme is for beginners. Add reps and lower the weight more slowly.')
    expect(screen.getByRole('region', { name: 'Or build your own' })).toBeInTheDocument()
  })

  it('niveli del edhe te alternativat e palestrës', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await toTargets(user, 'Fillestar')
    await jimToProgramme(user)
    const [main, first, second] = within(screen.getByRole('radiogroup', { name: 'Programi' })).getAllByRole('radio')
    expect(main).toHaveTextContent('Fillestar · 8 javë')
    for (const card of [first, second]) expect(card).toHaveTextContent(/(Fillestar|Mesatar|I avancuar) · \d+ javë/)
  })

  it('viti i lindjes: bosh thotë 30 vjeç; i paplotë ose jashtë kufijve tregon gabimin dhe nuk kalon (V224b); edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await toTargets(user)
    const field = screen.getByLabelText('Viti i lindjes')
    // Shembulli është "p.sh. {viti i sotëm − 30}": viti i sotëm lexohet prej tij, pa orën e provës.
    const year = Number(field.getAttribute('placeholder')!.replace(/\D/g, '')) + 30
    expect(field).toHaveAttribute('placeholder', `p.sh. ${year - 30}`)
    expect(field).toHaveClass('text-foreground', 'placeholder:text-muted-foreground')
    expect(screen.getByText('Pa vitin, llogaritja merr 30 vjeç.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Gjatësia, cm'), '180')
    await user.click(screen.getByRole('radio', { name: /Ulur/ }))

    await user.type(field, '70')
    // Gjatë shkrimit pa gabim; del kur lihet fusha.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.tab()
    const error = `Shkruaj vitin me katër shifra, nga ${year - 100} deri në ${year - 14}.`
    expect(screen.getByRole('alert')).toHaveTextContent(error)
    expect(field).toHaveAccessibleDescription(error)
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()

    await user.clear(field)
    await user.type(field, String(year - 10))
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByRole('alert')).toHaveTextContent(`Enter the year with four digits, from ${year - 100} to ${year - 14}.`)
    act(() => language.set('sq'))
    // "Mbrapa" dhe kthimi e mbajnë shkrimin e gabuar.
    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByLabelText('Viti i lindjes')).toHaveValue(String(year - 10))

    await user.clear(screen.getByLabelText('Viti i lindjes'))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.queryByRole('heading', { level: 1, name: 'Objektivat e tua' })).not.toBeInTheDocument()
  })

  it('fjalia e objektivave ndjek qëllimin, jo "për të shtuar muskul" (V224d); edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await toTargets(user)
    expect(screen.getByText('Sa të hash për qëllimin tënd. I ndryshon kur të duash te Ushqimi.')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('How much to eat for your goal. Change them any time in Food.')).toBeInTheDocument()
  })

  it('qëllimi i stërvitjes parazgjedh qëllimin e ushqimit, deri sa e ndryshon vetë', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Humbje yndyre' }))
    await user.click(screen.getByRole('button', { name: 'Mesatar' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('radio', { name: 'Humbje yndyre' })).toHaveAttribute('aria-checked', 'true')
    // Ndryshimi i dorës te hapi 5 nuk mbishkruhet më nga hapi 4.
    await user.click(screen.getByRole('radio', { name: 'Mirëmbajtje' }))
    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    await user.click(screen.getByRole('button', { name: 'Forcë' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('radio', { name: 'Mirëmbajtje' })).toHaveAttribute('aria-checked', 'true')
  })

  it('gjuha ndryshon menjëherë tekstet e hapave dhe ruhet në telefon', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'English' }))
    // chooseLanguage shkruan rreshtin e cilësimeve para ndërrimit: tekstet vijnë pas leximit të bazës.
    expect(await screen.findByRole('heading', { level: 1, name: 'You' })).toBeInTheDocument()
    expect(language.get()).toBe('en')
    expect(window.localStorage.getItem('th-language')).toBe('en')
    expect(screen.getByText('Step 1 of 7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('For your food targets and the programme we suggest. Friends don’t see it.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Weight today'), '80.5')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('group', { name: 'Sex' })).toHaveAccessibleDescription(/^Choose your sex\./)
    await user.click(screen.getByRole('button', { name: 'Man' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Days and times' })).toBeInTheDocument()
    expect(screen.getByText('Steps 2 and 3 of 7')).toBeInTheDocument()
    const days = screen.getByRole('group', { name: 'Training days' })
    expect(within(days).getAllByRole('button').map((day) => day.textContent)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
    expect(screen.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Start, 18:00' })).toHaveAccessibleDescription('The same for all 4 days. Change it any time in Settings.')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Your training' })).toBeInTheDocument()
    expect(screen.getByText('Step 4 of 7')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose how long you have trained with weights.')
    await user.click(screen.getByRole('button', { name: 'Intermediate' }))
    expect(screen.getByRole('button', { name: 'Muscle' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Gym' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Your targets' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Sitting/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose your height and activity, or take Jim’s plan.')
    await user.click(screen.getByRole('radio', { name: 'Jim’s plan' }))
    expect(screen.getByText('The totals of Jim’s plan, for 72.6–90.7 kg, not scaled to your weight. Change them any time in Food.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { level: 1, name: 'How you eat' })).toBeInTheDocument()
    expect(screen.getByText('Step 6 of 7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'In the evening, all at once' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Your programme' })).toBeInTheDocument()
    expect(screen.getByText('Recommended for you')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Shortcut to Size/ })).toHaveTextContent('13 weeks · 4 days a week · gym')
    expect(screen.getByRole('heading', { level: 2, name: 'Or one of these' })).toBeInTheDocument()
    expect(screen.getByText(/^The programmes follow ACSM guidance/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start the programme' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Vazhdo|Hapi|Zgjidh programin|stërvitje/)

    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Shqip' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ti' })).toBeInTheDocument()
    expect(screen.getByLabelText('Pesha sot')).toHaveValue('80,5')
    expect(screen.getByRole('button', { name: 'Burrë' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('pesha e pavlefshme ndal hapin dhe e thotë nën numër', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Pesha sot'), '8')
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByLabelText('Pesha sot')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Pesha sot')).toHaveAccessibleDescription(/mes 30 dhe 300 kg/)
    expect(screen.getByText('Hapi 1 nga 7')).toBeInTheDocument()
  })

  it('pesha nuk vjen e mbushur: nis nga 80 kg me prekjen e parë dhe ndryshon me 0,5 kg', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    const weight = screen.getByLabelText('Pesha sot')
    expect(weight).toHaveValue('')
    // F4: pa peshë numri duket bosh ("–"), jo "80,0" në gri që duket si vlerë.
    expect(weight).toHaveAttribute('placeholder', '–')
    expect(screen.getByText('kg · prek për ta shkruar')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(weight).toHaveAttribute('aria-invalid', 'true')
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 0,5 kg' }))
    expect(weight).toHaveValue('80,0')
    expect(weight).not.toHaveAttribute('aria-invalid')
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 0,5 kg' }))
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 0,5 kg' }))
    await user.click(screen.getByRole('button', { name: 'Ul peshën me 0,5 kg' }))
    expect(weight).toHaveValue('80,5')
  })

  it('dy çipa kg/lb pranë peshës: lb shkruhet, hapi është 1 lb, kthehet në kg dhe shfaqet te objektivat', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    const chips = screen.getByRole('group', { name: 'Njësia e peshës: kg ose lb' })
    expect(within(chips).getByRole('button', { name: 'kg', pressed: true })).toBeInTheDocument()
    await user.click(within(chips).getByRole('button', { name: 'lb' }))
    // Njësia ruhet para se çipi të ndizet: `findBy`, jo `getBy` (ra në CI nën ngarkesë, MESIMET).
    expect(await within(chips).findByRole('button', { name: 'lb', pressed: true })).toBeInTheDocument()
    expect(screen.getByText('lb · prek për ta shkruar')).toBeInTheDocument()
    const weight = screen.getByLabelText('Pesha sot')
    await user.type(weight, '176,4')
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 1 lb' }))
    expect(weight).toHaveValue('177,4')
    await user.click(screen.getByRole('button', { name: 'Ul peshën me 1 lb' }))
    expect(weight).toHaveValue('176,4')
    // Baza mban kg (176,4 lb = 80,01 kg): kthimi te kg e tregon 80,0.
    // Edhe kthimi te kg pret ruajtjen e njësisë (ra në CI: '176,4' në vend të '80,0').
    await user.click(within(chips).getByRole('button', { name: 'kg' }))
    expect(await within(chips).findByRole('button', { name: 'kg', pressed: true })).toBeInTheDocument()
    await waitFor(() => expect(weight).toHaveValue('80,0'))
    await user.click(within(chips).getByRole('button', { name: 'lb' }))
    expect(await within(chips).findByRole('button', { name: 'lb', pressed: true })).toBeInTheDocument()
    await user.clear(weight)
    await toDays(user, '176,4')
    await toTargets(user)
    expect(screen.getByText('Me peshën 176,4 lb nga hapi 1. Vlerësim, korrigjohet çdo javë.')).toBeInTheDocument()
  })

  it('lb: pesha e pavlefshme del në lb; anglisht', async () => {
    language.set('en')
    renderOnboarding()
    const user = userEvent.setup()
    await user.click(within(screen.getByRole('group', { name: 'Weight unit: kg or lb' })).getByRole('button', { name: 'lb' }))
    await user.type(screen.getByLabelText('Weight today'), '8')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByLabelText('Weight today')).toHaveAccessibleDescription(/between 66\.1 and 661\.4 lb/)
    expect(screen.getByRole('button', { name: 'Increase weight by 1 lb' })).toBeInTheDocument()
    expect(screen.getByText('lb · tap the number to type it')).toBeInTheDocument()
  })

  it('pa asnjë ditë stërvitjeje nuk vazhdon; "Mbrapa" kthen te hapi 1 me peshën', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    for (const day of ['E hënë', 'E martë', 'E enjte', 'E premte']) {
      await user.click(screen.getByRole('button', { name: day }))
    }
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Zgjidh të paktën një ditë stërvitjeje.')
    expect(screen.getByRole('heading', { level: 1, name: 'Ditët dhe oraret' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Ti' })).toBeInTheDocument()
    expect(screen.getByLabelText('Pesha sot')).toHaveValue('80,0')
  })

  it('ditët ndryshojnë fjalinë neutrale me numrin e stërvitjeve', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    const days = screen.getByRole('group', { name: 'Ditët e stërvitjes' })
    await user.click(screen.getByRole('button', { name: 'E premte' }))
    expect(days).toHaveAccessibleDescription('3 stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.')
    expect(screen.getByRole('button', { name: 'Fillimi, 18:00' })).toHaveAccessibleDescription(/^E njëjta për të 3 ditët\./)
    await user.click(screen.getByRole('button', { name: 'E premte' }))
    await user.click(screen.getByRole('button', { name: 'E shtunë' }))
    expect(days).toHaveAccessibleDescription('5 stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.')
  })

  it('ora ndryshohet te fleta: 24 orë, me 15 minuta ose e shkruar, dhe ruhet me "Ruaj"', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await user.click(screen.getByRole('button', { name: 'Fillimi, 18:00' }))
    const sheet = screen.getByRole('dialog', { name: 'Ora e stërvitjes' })
    const time = within(sheet).getByLabelText('Ora e stërvitjes')
    expect(time).toHaveValue('18:00')
    await user.click(within(sheet).getByRole('button', { name: 'Ora e stërvitjes 15 minuta më vonë' }))
    expect(time).toHaveValue('18:15')
    await user.clear(time)
    await user.type(time, '1930{enter}')
    expect(time).toHaveValue('19:30')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fillimi, 19:30' })).toBeInTheDocument()

    // "Mbyll" nuk e ndryshon orën.
    await user.click(screen.getByRole('button', { name: 'Zgjimi, 07:00' }))
    const wake = screen.getByRole('dialog', { name: 'Zgjimi' })
    await user.click(within(wake).getByRole('button', { name: 'Zgjimi 15 minuta më herët' }))
    await user.click(within(wake).getByRole('button', { name: 'Mbyll' }))
    expect(screen.getByRole('button', { name: 'Zgjimi, 07:00' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ditët dhe oraret' })).toBeInTheDocument()
  })
  // V146 (20): hapi 5 vjen me qëllimin e ushqimit nga qëllimi i stërvitjes dhe zgjedhja e vetë përdoruesit mbetet.
  it('qëllimi i ushqimit ndjek qëllimin e stërvitjes; ndryshimi i vetë përdoruesit mbetet pas kthimit te hapi 4', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user)
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Mesatar' }))
    const nutritionGoal = () => screen.getByRole('radiogroup', { name: 'Qëllimi' })
    const checked = () => within(nutritionGoal()).getAllByRole('radio').find((radio) => radio.getAttribute('aria-checked') === 'true')?.textContent
    const forward = async () => {
      await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
      expect(screen.getByRole('heading', { level: 1, name: 'Objektivat e tua' })).toBeInTheDocument()
    }
    const back = async () => {
      await user.click(screen.getByRole('button', { name: 'Mbrapa' }))
      expect(screen.getByRole('heading', { level: 1, name: 'Stërvitja jote' })).toBeInTheDocument()
    }
    await forward()
    expect(checked()).toBe('Masë muskulore')
    await back()
    await user.click(screen.getByRole('button', { name: 'Forcë' }))
    await forward()
    expect(checked()).toBe('Mirëmbajtje')
    await back()
    await user.click(screen.getByRole('button', { name: 'Formë e përgjithshme' }))
    await forward()
    expect(checked()).toBe('Mirëmbajtje')
    await back()
    await user.click(screen.getByRole('button', { name: 'Humbje yndyre' }))
    await forward()
    expect(checked()).toBe('Humbje yndyre')

    // Ndryshimi i vetë përdoruesit te hapi 5 mbetet kur kthehet te hapi 4 dhe ndryshon qëllimin e stërvitjes.
    await user.click(within(nutritionGoal()).getByRole('radio', { name: 'Masë muskulore' }))
    await back()
    await user.click(screen.getByRole('button', { name: 'Forcë' }))
    await forward()
    expect(checked()).toBe('Masë muskulore')
  })

  it('dy ditë te fleta mbeten dy, edhe kur programi ka tri, dhe ruhen ashtu', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '64', 'Grua')
    await toTargets(user, 'Fillestare')
    await jimToProgramme(user)
    await user.click(screen.getByRole('button', { name: 'Ndrysho ditët' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ditët e stërvitjes' })
    await user.click(within(sheet).getByRole('button', { name: 'E premte' }))
    await user.click(within(sheet).getByRole('button', { name: 'Gati' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Ditët e stërvitjes bëhen 2: e hënë, e mërkurë')
    expect(screen.getByRole('status')).not.toHaveTextContent('Ky program ka')
    await user.click(screen.getByRole('button', { name: 'Fillo programin' }))
    const store = data.store as import('@/data/store').LocalStore
    const { readProfile } = await import('@/data/profile')
    await vi.waitFor(async () => expect((await readProfile(store)).trainingDays).toEqual([1, 3]))
  })

  it('pas rifreskimit në mes hapat nisin nga e para dhe në radhë, pa kapërcyer hapa', async () => {
    const router = renderOnboarding('/fillimi?hapi=programi')
    const user = userEvent.setup()
    await waitFor(() => expect(router.state.location.search).not.toContain('programi'))
    await user.type(screen.getByLabelText('Pesha sot'), '80')
    await user.click(screen.getByRole('button', { name: 'Grua' }))
    expect(screen.queryByRole('heading', { level: 1, name: 'Programi për ty' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Ditët dhe oraret' })).toBeInTheDocument()
  })

  it('"Nga e para": pa asnjë ushtrim "Ruaj programin" është i çaktivizuar dhe e thotë pse; edhe në anglisht', async () => {
    renderOnboarding()
    const user = userEvent.setup()
    await toDays(user, '82')
    await toTargets(user, 'I avancuar')
    await jimToProgramme(user)
    await user.click(screen.getByRole('button', { name: /^Ndërto timin/ }))
    await user.click(await screen.findByRole('button', { name: /^Nga e para/ }))
    const save = await screen.findByRole('button', { name: 'Ruaj programin' })
    expect(save).toBeDisabled()
    expect(save).toHaveAccessibleDescription('Shto të paktën një ushtrim që ta ruash programin.')
    act(() => language.set('en'))
    expect(screen.getByRole('button', { name: 'Save programme' })).toHaveAccessibleDescription('Add at least one exercise to save the programme.')
  })
})
