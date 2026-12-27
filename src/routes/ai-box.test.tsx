import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { type Draft, NO_FOOD_IN_PHOTO, type ParseRequest } from '../../supabase/functions/log-parse/shared'
import type { CatalogFood } from '@/catalog/types'
import type { BoxResult } from '@/data/ai-box'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { shiftDate } from '@/lib/calendar'
import { boxText } from '@/lib/box-text'
import { installDoubleTapGuard } from '@/lib/double-tap'
import { tap } from '@/test/tap'
import { onTestFinished } from 'vitest'

// Kutia e AI-së (V40, V2-E2-13; bordet V22-Kutia-*): dërgimi, pyetja, përmbledhja, regjistrimi dhe pa internet.
const data = vi.hoisted(() => ({
  store: null as unknown as LocalStore,
  requests: [] as ParseRequest[],
  reply: null as null | ((request: ParseRequest) => BoxResult),
  catalog: [] as CatalogFood[],
  /** Pjesa e Listës që nuk është te të zakonshmet. */
  rest: [] as CatalogFood[],
}))
// Leximi në telefon (V177) sheh vetëm ushqimet që i jep prova; bosh, mesazhi shkon te AI-ja.
vi.mock('@/catalog/use-catalog', () => ({ commonFoods: async () => data.catalog, fullIndex: async () => (await import('@/catalog/search')).buildIndex([...data.catalog, ...data.rest]) }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`ai-box-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    store,
    boxRemote: {
      parse: async (request: ParseRequest) => {
        data.requests.push(request)
        return data.reply!(request)
      },
    },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const MONTH = { month: '2026-11-01', spentEur: 0.2, limitEur: 10 }
const empty: Draft = {
  foods: [],
  water: [],
  supplements: [],
  sets: [],
  answer: null,
  notUnderstood: [],
}
const ref = (request: ParseRequest, name: string) => request.context.foods.find((food) => food.name === name)!.ref
const supplementRef = (request: ParseRequest, name: string) => request.context.supplements.find((supplement) => supplement.name === name)!.ref
const PANETONE = { kcal: 362, proteinG: 6.5, carbsG: 55, fatG: 13 }
const panetone = (grams: number | null): Draft['foods'][number] => ({
  said: 'panetone',
  ref: null,
  name: 'Panetone',
  grams,
  portion: grams ? '' : '',
  estimated: false,
  per100: PANETONE,
  options: grams
    ? []
    : [
        { label: '1 fetë', grams: 80 },
        { label: '2 feta', grams: 160 },
        { label: '3 feta', grams: 240 },
      ],
  meal: 'dinner',
  time: null,
  day: 0,
})

/** Mesazhi shembull i pronarit (08.11.2026), siç e ktheu AI-ja e vërtetë (MESIMET, "AI-ja"). */
const example = (request: ParseRequest): BoxResult => ({
  ok: true,
  costEur: 0.00103,
  month: MONTH,
  draft: {
    ...empty,
    foods: [
      {
        said: 'dy tost',
        ref: ref(request, 'Bukë integrale'),
        name: 'Bukë integrale',
        grams: 64,
        portion: '2 feta',
        estimated: false,
        per100: null,
        options: [],
        meal: null,
        time: '12:00',
        day: 0,
      },
      {
        said: 'gjysmë pule',
        ref: null,
        name: 'Pulë e pjekur me lëkurë',
        grams: 300,
        portion: 'gjysmë pule',
        estimated: true,
        per100: { kcal: 239, proteinG: 27.3, carbsG: 0, fatG: 13.6 },
        options: [],
        meal: 'dinner',
        time: null,
        day: 0,
      },
      panetone(null),
    ],
    supplements: [
      {
        ref: supplementRef(request, 'Kreatinë'),
        amount: 1,
        meal: null,
        time: null,
        day: 0,
      },
    ],
    water: [{ ml: 500, time: null, day: 0 }],
  },
})

describe('Kutia e AI-së', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { ensureSupplements } = await import('@/data/supplements')
    // Hapat e parë me datë të fiksuar, para orës së fiksuar të provës "dje dhe sot" (10 nëntor, mesditë):
    // me datën e vërtetë, nga 11 nëntori profili binte pas "sot"-it të provës dhe përmbledhja nuk dilte.
    await completeOnboarding(
      data.store,
      {
        weightKg: 88,
        trainingDays: [1, 2, 4, 5],
        trainingTime: '21:00',
        wakeTime: '08:20',
        sleepTime: '01:00',
      },
      () => new Date('2026-11-08T08:00:00'),
    )
    // Lista e §10 vlen me "Plani i Jimit" te objektivat (V109).
    const { setTargetsChoice } = await import('@/data/targets-profile')
    await setTargetsChoice(data.store, 'jim', '2026-12-01')
    await ensureSupplements(data.store)
    await setTargetsChoice(data.store, 'personal', '2026-12-01')
  })
  beforeEach(async () => {
    data.requests = []
    data.catalog = []
    boxText.set('')
    // Çdo provë nis pa regjistrimet e tjetrës (MESIMET, "Provat"): edhe setet, seancat dhe ushqimet (kutia i njeh të gjitha, V206).
    for (const table of ['diary_entries', 'foods', 'supplement_logs', 'water_logs', 'set_logs', 'workout_sessions'] as const) for (const row of await data.store.all(table)) await data.store.remove(table, row.id)
  })
  afterEach(() => {
    language.set('sq')
    vi.restoreAllMocks()
  })

  async function renderPage(state?: { photo?: NonNullable<ParseRequest['image']>; text: string; send?: boolean; from?: string; date?: string; target?: { date: string; meal: string } }) {
    const { AiBoxPage } = await import('./ai-box')
    const router = createMemoryRouter(
      [
        { path: '/', element: <p>Sot</p> },
        { path: '/kutia', element: <AiBoxPage /> },
        { path: '/ushqimi/shto/:meal', element: <p>Kërkimi</p> },
      ],
      { initialEntries: ['/', state ? { pathname: '/kutia', state } : '/kutia'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    await screen.findByRole('heading', { level: 1 })
    return router
  }

  it('dy prekje te masa e pyetjes nuk i përgjigjen edhe pyetjes tjetër me të njëjtat masa', async () => {
    const user = userEvent.setup()
    data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [panetone(null), { ...panetone(null), said: 'kulaç', name: 'Kulaç' }] } })
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'panetone dhe kulaç')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(await screen.findByRole('heading', { name: 'Sa panetone hëngre?' })).toBeInTheDocument()
    onTestFinished(installDoubleTapGuard())
    const option = () => screen.getByRole('button', { name: /^1 fetë · 80\sg$/ })
    await tap(option(), 1000)
    await tap(option(), 1120)
    expect(screen.getByRole('heading', { name: 'Sa kulaç hëngre?' })).toBeInTheDocument()
  })

  it('mesazhi shembull: pyetja për panetonen, përmbledhja dhe regjistrimi me një prekje', async () => {
    const user = userEvent.setup()
    data.reply = example
    await renderPage()
    const message = 'Në 12:00 hëngra dy tost. Në darkë gjysmë pule dhe panetone. Mora edhe kreatinën dhe dy gota ujë.'
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), message)
    // Teksti ruhet në telefon që në shkrim (pa internet mbetet).
    expect(boxText.get()).toBe(message)
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))

    expect(await screen.findByRole('heading', { name: 'Sa panetone hëngre?' })).toBeInTheDocument()
    expect(data.requests[0]).toMatchObject({ text: message, history: [] })
    const understood = screen.getByRole('region', { name: 'Çfarë kuptova' })
    expect(within(understood).getByText('sa?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^1 fetë · 80\sg$/ }))

    expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
    // Orët e vakteve vijnë me ditën nga baza: pritet grupi me orën.
    const dinner = await screen.findByRole('region', {
      name: /^Darka · \d\d:\d\d$/,
    })
    expect(within(dinner).getByText('Pulë e pjekur me lëkurë')).toBeInTheDocument()
    expect(within(dinner).getByText(/gjysmë pule · 300 g · vlerësim/)).toBeInTheDocument()
    expect(within(dinner).getByText('Panetone')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Suplementet' })).toHaveTextContent('Kreatinë')
    expect(screen.getByRole('region', { name: 'Uji' })).toHaveTextContent('500 ml')
    expect(screen.getByText('AI · rreth 0,001 €')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
    expect(await screen.findByText('Sot')).toBeInTheDocument()
    const entries = await data.store.all('diary_entries')
    expect(entries.map((row) => Number(row.grams)).sort((a, b) => a - b)).toEqual([64, 80, 300])
    expect(await data.store.all('supplement_logs')).toHaveLength(1)
    expect((await data.store.all('water_logs')).map((row) => Number(row.ml))).toEqual([500])
    expect(boxText.get()).toBe('')
  })

  it('teksti nga fusha "Çfarë hëngre?" te Ushqimi mbush fushën pa e dërguar (V59)', async () => {
    data.reply = example
    await renderPage({ text: 'dy vezë dhe një mollë' })
    await waitFor(() => expect(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre')).toHaveValue('dy vezë dhe një mollë'))
    expect(boxText.get()).toBe('dy vezë dhe një mollë')
    expect(data.requests).toHaveLength(0)
  })

  it('teksti me `send` lexohet menjëherë dhe një herë (V206)', async () => {
    data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [panetone(80)] } })
    const router = await renderPage({ text: 'panetone 80 g', send: true })
    expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
    expect(data.requests).toHaveLength(1)
    // `state` u fshi: kthimi te kutia nuk e dërgon përsëri.
    expect(router.state.location.state).toBeNull()
  })

  it('pa serverin shembujt lexohen në telefon dhe gabimi i ushqimit jep kërkimin (V206)', async () => {
    const user = userEvent.setup()
    const { serverDown } = await import('@/data/server-state')
    serverDown.set(true)
    try {
      data.reply = () => ({ ok: false, error: 'offline' })
      const router = await renderPage()
      const examples = screen.getByRole('list', { name: 'Shembuj, prekja i mbush fushën' })
      expect(examples).not.toHaveTextContent('Bench')
      expect(examples).not.toHaveTextContent('më mbetet')
      expect(within(examples).getAllByRole('button')).toHaveLength(4)
      await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), '2 zgjurla')
      await user.click(screen.getByRole('button', { name: 'Dërgo' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Shkruaj ushqimin me sasinë')
      await user.click(screen.getByRole('button', { name: 'Kërko te ushqimet' }))
      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
      expect(new URLSearchParams(router.state.location.search).get('q')).toBe('zgjurla')
    } finally {
      serverDown.set(false)
    }
  })

  it('"Kërko te ushqimet" merr të parin emër që gjen diçka: i ploti, ana e parë, fjala e parë (V206)', async () => {
    const user = userEvent.setup()
    const { serverDown } = await import('@/data/server-state')
    const { createCustomFood } = await import('@/data/foods')
    await createCustomFood(data.store, { name: 'Peshk i freskët', kcal: 120, proteinG: 20, carbsG: 0, fatG: 4 })
    serverDown.set(true)
    try {
      data.reply = () => ({ ok: false, error: 'offline' })
      for (const [said, query] of [['2 peshk zgjurla', 'peshk'], ['2 zgjurla me mish', 'zgjurla me mish']]) {
        boxText.set('')
        const router = await renderPage()
        await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), said)
        await user.click(screen.getByRole('button', { name: 'Dërgo' }))
        await user.click(await screen.findByRole('button', { name: 'Kërko te ushqimet' }))
        await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
        expect(new URLSearchParams(router.state.location.search).get('q')).toBe(query)
        cleanup()
      }
    } finally {
      serverDown.set(false)
    }
  })

  it('"Search foods" e kërkon emrin te e gjithë Lista, jo vetëm te të zakonshmet (V206)', async () => {
    const user = userEvent.setup()
    const { serverDown } = await import('@/data/server-state')
    language.set('en')
    serverDown.set(true)
    data.rest = [{ id: 'duck', nameEn: 'Duck breast raw', nameSq: null, group: 'Poultry', source: 'usda', kcal: 123, proteinG: 20, carbsG: 0, fatG: 4, portions: [], commonRank: null } as unknown as CatalogFood]
    try {
      data.reply = () => ({ ok: false, error: 'offline' })
      const router = await renderPage()
      await user.type(await screen.findByLabelText('Type or say what you did'), '150 g duck breast')
      await user.click(screen.getByRole('button', { name: 'Send' }))
      await user.click(await screen.findByRole('button', { name: 'Search foods' }))
      await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
      expect(new URLSearchParams(router.state.location.search).get('q')).toBe('duck breast')
    } finally {
      data.rest = []
      serverDown.set(false)
    }
  })

  it('serveri poshtë, një set: gabimi thotë se pret serverin, edhe anglisht', async () => {
    const user = userEvent.setup()
    language.set('en')
    data.reply = () => ({ ok: false, error: 'offline' })
    await renderPage()
    await user.type(await screen.findByLabelText('Type or say what you did'), 'Bench 60 kg x 10')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sets and questions wait for the server')
    expect(screen.queryByRole('button', { name: 'Search foods' })).toBeNull()
  })

  it('pas regjistrimit faqja merr njoftimin me "Zhbëj" (V201)', async () => {
    const user = userEvent.setup()
    data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, water: [{ ml: 500, time: null, day: 0 }] } })
    const router = await renderPage({ text: 'ujë 500 ml', send: true, from: '/' })
    await user.click(await screen.findByRole('button', { name: 'Regjistro të gjitha' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await waitFor(() => expect(router.state.location.state).toMatchObject({ boxed: { rows: 1, written: { water_logs: [expect.any(String)] } } }))
  })

  it('te Sot kutia tregon njoftimin me "Zhbëj", edhe anglisht (V201)', async () => {
    const user = userEvent.setup()
    language.set('en')
    const water = await data.store.put('water_logs', { date: '2026-11-10', ml: 500, logged_at: '2026-11-10T10:00:00.000Z' })
    const written = { diary_entries: [], water_logs: [water.id], supplement_logs: [], set_logs: [], workout_sessions: [], program_state: [], setsKept: false }
    const { AiBoxDock } = await import('./ai-box-dock')
    const router = createMemoryRouter([{ path: '/', element: <AiBoxDock /> }], { initialEntries: [{ pathname: '/', state: { boxed: { written, rows: 1, kcal: 0 } } }] })
    render(<RouterProvider router={router} />)
    const toast = await screen.findByText('1 row logged')
    await user.click(within(toast.closest('[role="status"]') as HTMLElement).getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await data.store.all('water_logs')).toEqual([]))
    expect(router.state.location.state).toBeNull()
  })

  it('përgjigja e lirë dërgohet me bisedën dhe plotëson rreshtin', async () => {
    const user = userEvent.setup()
    data.reply = (request) =>
      request.history?.length
        ? {
            ok: true,
            costEur: 0.0002,
            month: MONTH,
            draft: { ...empty, foods: [panetone(120)] },
          }
        : {
            ok: true,
            costEur: 0.001,
            month: MONTH,
            draft: { ...empty, foods: [panetone(null)] },
          }
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'panetone në darkë')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await user.type(await screen.findByLabelText('Përgjigju ose shto diçka'), 'si zakonisht')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
    expect(data.requests[1]).toMatchObject({
      text: 'si zakonisht',
      history: [
        { role: 'user', text: 'panetone në darkë' },
        { role: 'assistant', text: 'Sa panetone hëngre?' },
      ],
    })
    expect(screen.getByText(/120 g/)).toBeInTheDocument()
  })

  it('një rresht ndryshohet (gramët, vakti) ose hiqet para regjistrimit', async () => {
    const user = userEvent.setup()
    data.reply = (request) => ({
      ok: true,
      costEur: 0.0002,
      month: MONTH,
      draft: { ...empty, foods: [panetone(80)], supplements: [{ ref: supplementRef(request, 'Kreatinë'), amount: 2, meal: 'breakfast_1', time: null, day: 0 }] },
    })
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'një fetë panetone, 10 g kreatinë')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await user.click(await screen.findByRole('button', { name: 'Ndrysho Panetone' }))
    const sheet = screen.getByRole('dialog', { name: 'Panetone' })
    await user.click(within(sheet).getByRole('button', { name: 'Më shumë' }))
    // Çipat e vakteve dalin pasi lexohet dita e ushqimit; nën ngarkesë kjo vjen pas hapjes së fletës.
    await user.click(await within(sheet).findByRole('button', { name: 'Para gjumit' }))
    await user.click(within(sheet).getByRole('button', { name: 'Gati' }))
    expect(screen.getByRole('region', { name: /^Para gjumit/ })).toHaveTextContent('90 g')
    await user.click(screen.getByRole('button', { name: 'Ndrysho Panetone' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Panetone' })).getByRole('button', { name: 'Hiqe nga lista' }))
    // Suplementi: vakti ndryshohet me një prekje (ai vendos ku numërohet proteina), pastaj hiqet.
    await user.click(screen.getByRole('button', { name: 'Ndrysho Kreatinë' }))
    const supplement = screen.getByRole('dialog', { name: 'Kreatinë' })
    expect(supplement).toHaveTextContent('2 doza')
    await user.click(within(supplement).getByRole('button', { name: 'Darka' }))
    await user.click(within(supplement).getByRole('button', { name: 'Gati' }))
    expect(screen.getByRole('region', { name: 'Suplementet' })).toHaveTextContent(/Darka.*2 doza/)
    await user.click(screen.getByRole('button', { name: 'Ndrysho Kreatinë' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Kreatinë' })).getByRole('button', { name: 'Hiqe nga lista' }))
    expect(screen.getByText(/Nuk gjeta asgjë për të regjistruar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Regjistro të gjitha' })).toBeDisabled()
  })

  it('"mbrapa" mbyll vetëm fletën e rreshtit: përmbledhja nuk humbet', async () => {
    const user = userEvent.setup()
    data.reply = () => ({ ok: true, costEur: 0.0002, month: MONTH, draft: { ...empty, foods: [panetone(80)] } })
    const router = await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'një fetë panetone')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await user.click(await screen.findByRole('button', { name: 'Ndrysho Panetone' }))
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ndrysho Panetone' })).toBeInTheDocument()
  })

  it('setet te stërvitja e radhës: tabela, pyetja për ushtrimin shtesë dhe regjistrimi', async () => {
    const user = userEvent.setup()
    data.reply = (request) => {
      const next = request.context.workouts.find((workout) => workout.status === 'next')!
      return {
        ok: true,
        costEur: 0.0004,
        month: MONTH,
        draft: {
          ...empty,
          sets: [
            { said: 'bench', workoutRef: next.ref, exerciseRef: next.exercises[0].ref, exerciseName: next.exercises[0].name, sets: [1, 2, 3].map(() => ({ reps: 10, weightKg: 60, rir: null })), day: 0 },
            { said: 'dips', workoutRef: next.ref, exerciseRef: null, exerciseName: 'Dips', sets: [1, 2].map(() => ({ reps: 12, weightKg: null, rir: 2 })), day: 0 },
          ],
        },
      }
    }
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'sot bëra bench 3×10 me 60 kg dhe dips 2×12')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    const [table] = await screen.findAllByRole('table', { name: /^Setet e / })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    expect(screen.getByText(/e1RM 80,0\skg/)).toBeInTheDocument()
    expect(screen.getByText('Dips - Chest Version nuk është te ' + data.requests[0].context.workouts[0].label + '. Ta shtoj si ushtrim shtesë?')).toBeInTheDocument()
    expect(screen.getByText(/Dips - Chest Version pret përgjigjen tënde/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Po, si shtesë' }))
    await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
    expect(await screen.findByText('Sot')).toBeInTheDocument()
    const sets = await data.store.all('set_logs')
    expect(sets).toHaveLength(5)
    expect(sets.filter((row) => row.slot_id == null).map((row) => Number(row.rir))).toEqual([2, 2])
    expect((await data.store.all('workout_sessions')).filter((row) => row.status === 'in_progress')).toHaveLength(1)
    for (const row of sets) await data.store.remove('set_logs', row.id)
    for (const row of await data.store.all('workout_sessions')) await data.store.remove('workout_sessions', row.id)
  })

  it('trajneri: pyetja merr përgjigjen nga faktet, pa "Regjistro"', async () => {
    const user = userEvent.setup()
    data.reply = () => ({ ok: true, costEur: 0.0003, month: MONTH, draft: { ...empty, answer: { headline: '44 g proteinë', text: 'Ke 132 nga 176 g.' } } })
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'Sa proteinë më mbetet sot?')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(await screen.findByRole('heading', { name: '44 g proteinë' })).toBeInTheDocument()
    expect(screen.getByText('Ke 132 nga 176 g.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Regjistro të gjitha' })).toBeNull()
    expect(data.requests[0].facts).toMatch(/^Food day /)
    await user.type(screen.getByLabelText('Pyet ose shkruaj çfarë bëre'), 'Po nesër?')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    await vi.waitFor(() => expect(data.requests).toHaveLength(2))
    expect(data.requests[1].history).toEqual([
      { role: 'user', text: 'Sa proteinë më mbetet sot?' },
      { role: 'assistant', text: '44 g proteinë. Ke 132 nga 176 g.' },
    ])
  })

  it('foto e pjatës: dërgohet një herë me vaktin; pa ushqim në foto, ekrani e thotë me fjalë', async () => {
    const photo = { mediaType: 'image/jpeg' as const, data: 'A'.repeat(400) }
    // Si e ktheu AI-ja e vërtetë një foto me sallatë makaronash (09.11.2026).
    data.reply = () => ({
      ok: true,
      costEur: 0.00036,
      month: MONTH,
      draft: {
        ...empty,
        foods: [{ said: 'foto', ref: null, name: 'Makarona me karkaleca', grams: 350, portion: '', estimated: true, per100: { kcal: 165, proteinG: 7.5, carbsG: 20, fatG: 6 }, options: [], meal: 'lunch', time: null, day: 0 }],
      },
    })
    // Fleta e Mëngjesit 2 të 1 dhjetorit: AI-ja tha "lunch", por vakti dhe dita janë ato të fletës.
    const user = userEvent.setup()
    await renderPage({ photo, text: 'Foto e pjatës për mëngjesin 2.', target: { date: '2026-12-01', meal: 'breakfast_2' } })
    const group = await screen.findByRole('region', { name: /^1 dhjetor · Mëngjesi 2$/ })
    expect(within(group).getByRole('button', { name: /Makarona me karkaleca/ })).toHaveTextContent(/350\sg · vlerësim/)
    expect(data.requests).toHaveLength(1)
    expect(data.requests[0]).toMatchObject({ text: 'Foto e pjatës për mëngjesin 2.', image: photo })
    await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
    await vi.waitFor(async () => expect((await data.store.where('diary_entries', 'date', '2026-12-01')).map((row) => [row.meal, Number(row.grams)])).toEqual([['breakfast_2', 350]]))
    cleanup()

    // Si e ktheu AI-ja e vërtetë një foto pa ushqim: shenja nuk del si tekst.
    data.reply = () => ({ ok: true, costEur: 0.00034, month: MONTH, draft: { ...empty, notUnderstood: [NO_FOOD_IN_PHOTO] } })
    await renderPage({ photo, text: 'Foto e pjatës për Dreka.' })
    expect(await screen.findByText('Në foto nuk dallova ushqim. Provo një foto tjetër ose shkruaje me fjalë.')).toBeInTheDocument()
    expect(screen.queryByText(/Nuk e regjistrova/)).toBeNull()
  })

  it('dje dhe sot në një mesazh: secili rresht me ditën e vet, totali i sotëm pa të djeshmin', async () => {
    // Ora e fiksuar në mesditë: mes mesnatës dhe zgjimit dita e ushqimit është ende e djeshmja (V46) dhe "dje" lëviz
    // (MESIMET › Provat). Vetëm Date: kohëmatësit mbeten të vërtetë për IndexedDB-në.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    const user = userEvent.setup()
    const row = (name: string, meal: 'bedtime' | 'lunch', day: 0 | -1, grams: number): Draft['foods'][number] => ({ said: name, ref: null, name, grams, portion: '', estimated: false, per100: { kcal: 100, proteinG: 10, carbsG: 5, fatG: 2 }, options: [], meal, time: null, day })
    data.reply = () => ({ ok: true, costEur: 0.0005, month: MONTH, draft: { ...empty, foods: [row('Gjizë', 'bedtime', -1, 250), row('Pulë', 'lunch', 0, 200)] } })
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'dje para gjumit 250 g gjizë, sot në drekë 200 g pulë')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(within(await screen.findByRole('region', { name: '9 nëntor · Para gjumit' })).getByText('Gjizë')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /^Dreka( · \d\d:\d\d)?$/ })).getByText('Pulë')).toBeInTheDocument()
    // "Sot pas regjistrimit" shton vetëm 200 kcal e drekës së sotme.
    const { nutritionDay, currentFoodDate } = await import('@/data/nutrition')
    const today = await nutritionDay(data.store, await currentFoodDate(data.store, new Date()), new Date())
    expect((await screen.findByText('Sot pas regjistrimit')).parentElement).toHaveTextContent(new RegExp(`${Math.round(today.totals.kcal + 200)}\\s/`))
  })

  it('vaktet kanë emrat e planit dhe "dje" del me datë, edhe anglisht (V248)', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    const { saveFoodSetup } = await import('@/data/schedule-settings')
    await saveFoodSetup(data.store, { meals: 3, logging: 'day' }, '2026-11-01')
    onTestFinished(() => saveFoodSetup(data.store, { meals: 5, logging: 'day' }, '2026-11-01'))
    language.set('en')
    onTestFinished(() => language.set('sq'))
    const user = userEvent.setup()
    data.reply = () => ({ ok: true, costEur: 0.0005, month: MONTH, draft: { ...empty, foods: [{ ...panetone(80), meal: 'breakfast_1', day: -1 }] } })
    await renderPage()
    await user.type(screen.getByLabelText('Type or say what you did'), 'yesterday for breakfast panettone')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('region', { name: '9 November · Breakfast' })).toBeInTheDocument()
  })

  it('nga një ditë tjetër e Ushqimit: ushqimet dhe uji pa ditë të thënë shkojnë atje, "dje" mbetet dje (V167a)', async () => {
    // Mesditë: pas mesnate "dje" është dita e ushqimit që është ende e hapur (V248).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    const user = userEvent.setup()
    const PAST = '2026-12-01'
    data.reply = (request) => {
      const toast = { ref: ref(request, 'Bukë integrale'), name: 'Bukë integrale', said: 'dy tost', grams: 64, portion: '2 feta', estimated: false, per100: null, options: [], time: null }
      return { ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [{ ...toast, meal: 'dinner' as const, day: 0 as const }, { ...toast, grams: 32, meal: 'lunch' as const, day: -1 as const }], water: [{ ml: 300, time: null, day: 0 as const }] } }
    }
    await renderPage({ text: 'dy tost, dhe dje një', date: PAST })
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(await screen.findByRole('region', { name: /^1 dhjetor · Darka$/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Uji' })).getByText('300 ml · 1 dhjetor')).toBeInTheDocument()
    // Totali poshtë është i asaj dite, jo i sotëm.
    expect(await screen.findByText('Ajo ditë pas regjistrimit')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
    expect(await screen.findByText('Sot')).toBeInTheDocument()
    const today = data.requests[0].date
    const rows = (await data.store.all('diary_entries')).map((row) => [Number(row.grams), row.date, row.meal])
    expect(rows.sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([
      [32, shiftDate(today, -1), 'lunch'],
      [64, PAST, 'dinner'],
    ])
    expect((await data.store.all('water_logs')).map((row) => [Number(row.ml), row.date])).toEqual([[300, PAST]])
  })

  it('kutia bosh (V2-E3-30): titulli, çfarë kupton, katër shembuj që e mbushin fushën dhe kostoja me shumën e muajit', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Shkruaj si i thua një shoku' })).toBeInTheDocument()
    expect(screen.getByText('Ushqimi, uji, suplementet, setet ose një pyetje për ditën tënde. Asgjë nuk ruhet pa e parë ti.')).toBeInTheDocument()
    const examples = screen.getByRole('list', { name: 'Shembuj, prekja i mbush fushën' })
    expect(within(examples).getAllByRole('button').map((button) => button.textContent)).toEqual([
      '2 vezë dhe një fetë bukë në mëngjes',
      'Piva 500 ml ujë',
      'Bench 60 kg × 10, tri sete',
      'Sa proteinë më mbetet sot?',
    ])
    expect(await screen.findByText(/^Ushqimi lexohet në telefon, pa kosto\. Me AI, rreth 0,001 € për mesazh · 0,00 € nga \d+ € këtë muaj$/)).toBeInTheDocument()
    await user.click(within(examples).getByRole('button', { name: 'Piva 500 ml ujë' }))
    expect(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre')).toHaveValue('Piva 500 ml ujë')
    expect(data.requests).toHaveLength(0)
    // Me tekst në fushë, shembujt zhduken; teksti i shpjegimit mbetet.
    expect(screen.queryByRole('list', { name: 'Shembuj, prekja i mbush fushën' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Shkruaj si i thua një shoku' })).toBeInTheDocument()
  })

  it('kutia bosh në anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Write it like you would tell a friend' })).toBeInTheDocument()
    const examples = screen.getByRole('list', { name: 'Examples, tap to fill the field' })
    expect(within(examples).getAllByRole('button').map((button) => button.textContent)).toEqual([
      '2 eggs and a slice of bread for breakfast',
      'I drank 500 ml of water',
      'Bench 60 kg × 10, three sets',
      'How much protein do I have left today?',
    ])
    expect(await screen.findByText(/^Food is read on your phone at no cost\. With AI, about €0\.001 a message · €0\.00 of €\d+ this month$/)).toBeInTheDocument()
  })

  describe('leximi në telefon (V177)', () => {
    const food = (id: string, nameSq: string, nameEn: string, commonRank: number, per100: Partial<CatalogFood> = {}): CatalogFood => ({
      id, source: 'vrull', license: 'cc0', nameEn, nameSq, nameSqChecked: true, kcal: 155, proteinG: 13, carbsG: 1, fatG: 11, fiberG: null, portions: [{ label: '1 large', grams: 50 }], ingredients: null, alsoIn: [], commonRank, photo: null, icon: null, ...per100,
    }) as unknown as CatalogFood
    const EGG = food('usda-fdc-1', 'Vezë e zier', 'Egg, cooked', 3)
    const CHICKEN = food('usda-fdc-171477', 'Gjoks pule i pjekur', 'Chicken breast, roasted', 1, { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, portions: [] })
    const CAKE = food('usda-fdc-9', 'Panetone', 'Panettone', 900, { kcal: 362, proteinG: 6.5, carbsG: 55, fatG: 13, portions: [] })
    const write = async (text: string) => {
      const user = userEvent.setup()
      await user.clear(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'))
      await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), text)
      await user.click(screen.getByRole('button', { name: 'Dërgo' }))
      return user
    }
    beforeEach(() => {
      data.catalog = [EGG, CHICKEN, CAKE]
      data.reply = null
    })

    it('ushqimi dhe uji lexohen pa AI, regjistrohen dhe nuk kushtojnë asgjë', async () => {
      await renderPage()
      const user = await write('në drekë 200 g gjoks pule dhe 2 gota ujë')
      expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
      expect(await screen.findByRole('region', { name: /^Dreka/ })).toHaveTextContent('Gjoks pule i pjekur')
      expect(screen.getByRole('region', { name: 'Uji' })).toHaveTextContent('500 ml')
      expect(screen.getByText('Lexuar në telefon, pa AI')).toBeInTheDocument()
      expect(screen.queryByText(/^AI · rreth/)).toBeNull()
      expect(data.requests).toHaveLength(0)
      await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
      expect(await screen.findByText('Sot')).toBeInTheDocument()
      expect((await data.store.all('diary_entries')).map((row) => [row.meal, Number(row.grams)])).toEqual([['lunch', 200]])
      expect((await data.store.all('foods')).filter((row) => row.source === 'catalog').map((row) => row.source_id)).toContain('usda-fdc-171477')
    })

    it('"Lexoje me AI" i jep AI-së të njëjtin mesazh', async () => {
      data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [panetone(80)] } })
      await renderPage()
      const user = await write('200 g gjoks pule')
      await user.click(await screen.findByRole('button', { name: 'Lexoje me AI' }))
      expect(await screen.findByText('Panetone')).toBeInTheDocument()
      expect(data.requests).toMatchObject([{ text: '200 g gjoks pule', history: [] }])
      expect(screen.getByText('AI · rreth 0,001 €')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lexoje me AI' })).toBeNull()
    })

    it('AI-ja nuk përgjigjet: mbetet leximi i telefonit, dhe pjesa e palexuar te kutia', async () => {
      data.reply = () => ({ ok: false, error: 'ai_failed' })
      await renderPage()
      const user = await write('200 g gjoks pule, bench 60 kg x 10')
      expect(await screen.findByRole('alert')).toHaveTextContent('AI-ja nuk u përgjigj, ndaj ky është leximi i telefonit.')
      expect(screen.getByText('Nuk e lexova: bench 60 kg x 10. Mbetet te kutia.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lexoje me AI' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
      expect(await screen.findByText('Sot')).toBeInTheDocument()
      expect(boxText.get()).toBe('bench 60 kg x 10')
    })

    describe('vakti i ruajtur dhe AI-ja (V178e)', () => {
      const row = (name: string, grams: number): Draft['foods'][number] => ({ said: name, ref: null, name, grams, portion: '', estimated: true, per100: { kcal: 100, proteinG: 5, carbsG: 10, fatG: 4 }, options: [], meal: null, time: null, day: 0 })
      beforeEach(async () => {
        const { createCustomFood } = await import('@/data/foods')
        const { saveOwnMeal } = await import('@/data/own-meals')
        const { logQuickMacros } = await import('@/data/quick-food')
        const bread = await createCustomFood(data.store, { name: 'Bukë shtëpie', kcal: 250, proteinG: 9, carbsG: 50, fatG: 1 })
        const cream = await logQuickMacros(data.store, { date: '2026-12-01', meal: 'lunch', name: 'Krem kaçkavalli', kcal: 120, proteinG: 6, carbsG: 2, fatG: 10, favorite: false })
        for (const entry of await data.store.all('diary_entries')) await data.store.remove('diary_entries', entry.id)
        const portion = { sourceId: null, kcal: 0, proteinG: 0 }
        await saveOwnMeal(data.store, 'Sanduiçi im', [
          { ...portion, foodId: bread, name: 'Bukë shtëpie', grams: 60, servings: null },
          { ...portion, foodId: cream, name: 'Krem kaçkavalli', grams: null, servings: 1 },
        ])
      })
      afterEach(async () => {
        for (const table of ['recipes', 'recipe_items', 'foods'] as const) for (const item of await data.store.all(table)) await data.store.remove(table, item.id)
      })
      const logged = async () => {
        const foods = new Map((await data.store.all('foods')).map((food) => [food.id, String(food.name)]))
        return (await data.store.all('diary_entries')).map((entry) => `${foods.get(String(entry.food_id))} ${entry.grams ?? `x${entry.servings}`}`).sort()
      }

      it('vakti dhe një ushqim i panjohur: te AI-ja shkon vetëm ushqimi, dhe rreshtat e vaktit mbeten siç janë', async () => {
        data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [row('Zgjurla', 80)] } })
        await renderPage()
        const user = await write('në darkë sanduiçi im dhe zgjurla')
        expect(await screen.findByRole('button', { name: 'Ndrysho Zgjurla' })).toBeInTheDocument()
        expect(data.requests.map((request) => request.text)).toEqual(['në darkë dhe zgjurla'])
        expect(screen.getByText('në darkë sanduiçi im dhe zgjurla')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Ndrysho Bukë shtëpie' })).toHaveTextContent(/60\sg150\skcal/)
        expect(screen.getByRole('button', { name: 'Ndrysho Krem kaçkavalli' })).toHaveTextContent(/1 porcion120\skcal/)
        await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
        expect(await screen.findByText('Sot')).toBeInTheDocument()
        expect(await logged()).toEqual(['Bukë shtëpie 60', 'Krem kaçkavalli x1', 'Zgjurla 80'])
      })

      it('vakti, një ushqim i njohur dhe një i panjohur: asnjë rresht dy herë', async () => {
        data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [row('Pulë', 200), row('Zgjurla', 80)] } })
        await renderPage()
        const user = await write('sanduiçi im, 200 g gjoks pule dhe zgjurla')
        expect(await screen.findByRole('button', { name: 'Ndrysho Zgjurla' })).toBeInTheDocument()
        expect(data.requests.map((request) => request.text)).toEqual(['200 g gjoks pule dhe zgjurla'])
        await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
        expect(await screen.findByText('Sot')).toBeInTheDocument()
        expect(await logged()).toEqual(['Bukë shtëpie 60', 'Krem kaçkavalli x1', 'Pulë 200', 'Zgjurla 80'])
      })

      it('pas "Lexoje me AI" rreshtat nuk dyfishohen te regjistrimi, dhe vakti mban ndryshimet e tua', async () => {
        data.reply = () => ({ ok: true, costEur: 0.001, month: MONTH, draft: { ...empty, foods: [row('Pulë', 200)] } })
        await renderPage()
        const user = await write('sanduiçi im dhe 200 g gjoks pule')
        await user.click(await screen.findByRole('button', { name: 'Ndrysho Bukë shtëpie' }))
        await user.click(within(screen.getByRole('dialog', { name: 'Bukë shtëpie' })).getByRole('button', { name: 'Më shumë' }))
        await user.click(within(screen.getByRole('dialog', { name: 'Bukë shtëpie' })).getByRole('button', { name: 'Gati' }))
        await user.click(screen.getByRole('button', { name: 'Lexoje me AI' }))
        expect(await screen.findByRole('button', { name: 'Ndrysho Pulë' })).toBeInTheDocument()
        expect(data.requests.map((request) => request.text)).toEqual(['200 g gjoks pule'])
        await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
        expect(await screen.findByText('Sot')).toBeInTheDocument()
        expect(await logged()).toEqual(['Bukë shtëpie 70', 'Krem kaçkavalli x1', 'Pulë 200'])
      })

      it('makrot e shpejta ndryshohen me porcione, jo me gramë', async () => {
        await renderPage()
        const user = await write('sanduiçi im')
        await user.click(await screen.findByRole('button', { name: 'Ndrysho Krem kaçkavalli' }))
        const sheet = screen.getByRole('dialog', { name: 'Krem kaçkavalli' })
        expect(within(sheet).getByLabelText('Porcionet')).toHaveValue('1')
        await user.click(within(sheet).getByRole('button', { name: 'Më shumë' }))
        expect(within(sheet).getByLabelText('Porcionet')).toHaveValue('1,5')
        await user.click(within(sheet).getByRole('button', { name: 'Gati' }))
        expect(screen.getByRole('button', { name: 'Ndrysho Krem kaçkavalli' })).toHaveTextContent(/1,5 porcione180\skcal/)
        await user.click(screen.getByRole('button', { name: 'Regjistro të gjitha' }))
        expect(await screen.findByText('Sot')).toBeInTheDocument()
        expect(await logged()).toEqual(['Bukë shtëpie 60', 'Krem kaçkavalli x1.5'])
      })
    })

    it('"Lexoje me AI" dërgon të gjitha mesazhet me radhë; kur AI-ja nuk përgjigjet, përgjigjet e dhëna mbeten', async () => {
      data.reply = () => ({ ok: false, error: 'ai_failed' })
      await renderPage()
      const user = await write('2 panetone')
      await user.type(await screen.findByLabelText('Përgjigju ose shto diçka'), '120 g')
      await user.click(screen.getByRole('button', { name: 'Dërgo' }))
      await user.click(await screen.findByRole('button', { name: 'Lexoje me AI' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('AI-ja nuk u përgjigj, ndaj ky është leximi i telefonit.')
      expect(data.requests.map((request) => [request.text, request.history])).toEqual([['2 panetone\n120 g', []]])
      expect(screen.getByRole('button', { name: 'Ndrysho Panetone' })).toHaveTextContent(/120\sg/)
    })

    it('sasia që mungon: përgjigjja me gramë lexohet në telefon', async () => {
      await renderPage()
      const user = await write('2 panetone')
      expect(await screen.findByRole('heading', { name: 'Sa panetone hëngre?' })).toBeInTheDocument()
      await user.type(screen.getByLabelText('Përgjigju ose shto diçka'), '120 g')
      await user.click(screen.getByRole('button', { name: 'Dërgo' }))
      expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ndrysho Panetone' })).toHaveTextContent(/120\sg/)
      expect(data.requests).toHaveLength(0)
    })

    it('pa internet: karta e thotë, ushqimi lexohet dhe regjistrohet', async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      await renderPage()
      expect(screen.getByRole('status')).toHaveTextContent('Ushqimin, ujin dhe suplementet i lexoj në telefon')
      await write('3 vezë të ziera')
      expect(await screen.findByRole('heading', { name: 'Kontrollo dhe regjistro' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lexoje me AI' })).toBeNull()
      expect(data.requests).toHaveLength(0)
    })

    it('pa internet, një pyetje ose set: teksti mbetet me shpjegimin', async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      await renderPage()
      await write('Sa proteinë më mbetet sot?')
      expect(await screen.findByRole('alert')).toHaveTextContent('Setet dhe pyetjet presin rrjetin. Teksti mbetet këtu.')
      expect(screen.queryByRole('button', { name: 'Kërko te ushqimet' })).toBeNull()
      expect(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre')).toHaveValue('Sa proteinë më mbetet sot?')
      expect(boxText.get()).toBe('Sa proteinë më mbetet sot?')
      expect(data.requests).toHaveLength(0)
    })
  })

  it('kufiri i muajit dhe gabimi: teksti mbetet me shpjegimin', async () => {
    const user = userEvent.setup()
    data.reply = () => ({
      ok: false,
      error: 'limit',
      month: { ...MONTH, spentEur: 10 },
    })
    await renderPage()
    await user.type(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre'), 'bench 60 kg x 10')
    await user.click(screen.getByRole('button', { name: 'Dërgo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Kufiri i AI-së për këtë muaj u arrit (10,00 € nga 10,00 €)')
    expect(screen.getByLabelText('Shkruaj ose thuaj çfarë bëre')).toHaveValue('bench 60 kg x 10')
  })

  it('anglisht', async () => {
    const user = userEvent.setup()
    language.set('en')
    data.reply = () => ({
      ok: true,
      costEur: 0.0002,
      month: MONTH,
      draft: { ...empty, foods: [panetone(null)] },
    })
    await renderPage()
    await user.type(await screen.findByLabelText('Type or say what you did'), 'panettone')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(
      await screen.findByRole('heading', {
        name: 'How much panetone did you have?',
      }),
    ).toBeInTheDocument()
    expect(data.requests[0].context.language).toBe('en')
  })
})
