import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'

// Shto matjen (bordi "Trupi · Shto matjen"): e diel 8 nëntor 2026, pesha e djeshme 80,0 kg dhe
// perimetrat e 1 nëntorit. Ruajtja me `saveMeasurement` ekzistuese.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`measure-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return {
    store,
    useLocalQuery<T>(query: () => Promise<T>, deps: unknown[] = []) {
      const [value, setValue] = useState<T>()
      useEffect(() => {
        void query().then((result) => setValue(() => result))
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, deps)
      return value
    },
  }
})
vi.mock('@/lib/webgl', () => ({ webglAvailable: () => false }))

const nbsp = (text: string | null) => (text ?? '').replace(/ /g, ' ')

describe('Shto matjen', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-08T08:00:00'))
    await import('@/data/app-data')
    const { saveMeasurement } = await import('@/data/progress')
    await saveMeasurement(data.store, '2026-11-01', { weight_kg: 79.6, arm_right_cm: 34.4, chest_cm: 98.6, waist_cm: 84, thigh_right_cm: 56.3 })
    await saveMeasurement(data.store, '2026-11-06', { weight_kg: 79.8 })
    await saveMeasurement(data.store, '2026-11-07', { weight_kg: 80 })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => {
    vi.restoreAllMocks()
    language.set('sq')
    weightUnit.set('kg')
  })
  /** Koha që i duhet dikujt për ta lexuar pyetjen: prekjet e para 0,5 s i përkasin asaj që e hapi. */
  const realNow = performance.now.bind(performance)
  let waited = 0
  const readQuestion = () => {
    waited += 600
    vi.spyOn(performance, 'now').mockImplementation(() => realNow() + waited)
  }

  async function renderAt(path = '/progresi/matja') {
    const { MeasurePage } = await import('./body-measure')
    const router = createMemoryRouter(
      [
        { path: '/progresi', element: <h1>Progresi</h1> },
        { path: '/progresi/matja', element: <MeasurePage /> },
      ],
      { initialEntries: ['/progresi', path], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  const row = (label: string) => screen.getByLabelText(label).closest('div.flex-col') as HTMLElement
  const save = () => screen.getByRole('button', { name: /^(Ruaj matjen|Save measurement)$/ })
  /** Fusha e paprekur: bosh, me vlerën e fundit si referencë të zbehtë. */
  const faded = (label: string, value: string) => {
    expect(screen.getByLabelText(label)).toHaveValue('')
    expect(screen.getByLabelText(label)).toHaveAttribute('placeholder', value)
  }

  it('matja e re: data e sotme, vlerat e fundit si referencë; ± nis prej tyre dhe ruhen vetëm fushat e prekura (V199)', async () => {
    const user = userEvent.setup()
    const router = await renderAt()
    expect(await screen.findByLabelText('Data')).toHaveValue('2026-11-08')
    expect(screen.getByRole('heading', { level: 1, name: 'Shto matjen' })).toBeInTheDocument()
    expect(screen.getByText('Sot, e diel 8 nëntor 2026')).toBeInTheDocument()
    faded('Pesha e trupit', '80,0')
    expect(nbsp(screen.getByText(/^Dje /).textContent)).toBe('Dje 80,0 kg')
    expect(nbsp(screen.getByText(/^mesatarja/).textContent)).toBe('mesatarja e 7 ditëve para sot 79,8 kg')
    expect(screen.getByText('Vlerat e zbehta nuk ruhen')).toBeInTheDocument()
    faded('Krahu', '34,4')
    expect(row('Krahu')).toHaveTextContent('1 nëntor 34,4')
    expect(save()).toBeDisabled()
    expect(screen.getByText('Shkruaj të paktën një matje.')).toBeInTheDocument()

    for (let press = 0; press < 3; press++) await user.click(screen.getByRole('button', { name: 'Beli: ul me 0,1 cm' }))
    expect(screen.getByLabelText('Beli')).toHaveValue('83,7')
    expect(screen.getByLabelText('Beli')).toHaveClass('text-ember-text')
    expect(nbsp(row('Beli').textContent)).toContain('1 nëntor 84,0 · −0,3 cm')
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 0,1 kg' }))
    expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('80,1')
    expect(nbsp(screen.getByText(/nga dje/).textContent)).toBe('+0,1 kg nga dje · mesatarja e 7 ditëve para sot 79,8 kg')

    // "Më shumë matje" mbyllur: fushat e tjera nuk shihen dhe nuk ruhen.
    expect(screen.getByRole('button', { name: /^Më shumë matje/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Qafa')).not.toBeInTheDocument()
    expect(screen.getByText('Ruhen: pesha, beli')).toBeInTheDocument()
    await user.click(save())
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi')
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-08')
    expect(saved).toMatchObject({ weight_kg: 80.1, waist_cm: 83.7 })
    for (const key of ['arm_right_cm', 'chest_cm', 'thigh_right_cm', 'neck_cm']) expect(saved[key] ?? null).toBeNull()
  })

  it('"Fshi matjen" (V222): një pyetje, kthehesh nga erdhe, dhe "Zhbëj" e kthen', async () => {
    const user = userEvent.setup()
    const { undoNotice } = await import('@/lib/undo-notice')
    const router = await renderAt('/progresi/matja?data=2026-11-07')
    // Një datë pa matje nuk ka çfarë të fshijë.
    const [row] = await data.store.where('body_measurements', 'date', '2026-11-07')
    expect(row).toBeDefined()
    await user.click(await screen.findByRole('button', { name: 'Fshi matjen' }))
    const sheet = screen.getByRole('dialog', { name: 'Fshi matjen' })
    expect(sheet).toHaveTextContent('7 nëntor')
    await user.click(within(sheet).getByRole('button', { name: 'Po, fshi matjen' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi')
    expect(await data.store.where('body_measurements', 'date', '2026-11-07')).toEqual([])
    await act(() => undoNotice.current()!.undo())
    expect(await data.store.where('body_measurements', 'date', '2026-11-07')).toHaveLength(1)
    undoNotice.clear()
  })

  it('"mbrapa" gjatë fshirjes nuk e kalon Progresin', async () => {
    const user = userEvent.setup()
    const { saveMeasurement } = await import('@/data/progress')
    const { undoNotice } = await import('@/lib/undo-notice')
    await saveMeasurement(data.store, '2026-11-05', { weight_kg: 80 })
    const { MeasurePage } = await import('./body-measure')
    const router = createMemoryRouter(
      [
        { path: '/', element: <h1>Sot</h1> },
        { path: '/progresi', element: <h1>Progresi</h1> },
        { path: '/progresi/matja', element: <MeasurePage /> },
      ],
      { initialEntries: ['/', '/progresi', '/progresi/matja?data=2026-11-05'], initialIndex: 2 },
    )
    render(<RouterProvider router={router} />)
    await user.click(await screen.findByRole('button', { name: 'Fshi matjen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Po, fshi matjen' }))
    await act(() => router.navigate(-1))
    await waitFor(() => expect(undoNotice.current()).toBeTruthy())
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(router.state.location.pathname).toBe('/progresi')
    undoNotice.clear()
  })

  it('faqja e mbetur hapur gjatë natës: kur app-i kthehet, matja është e ditës së re (V193)', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    const show = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state)
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
    }
    try {
      await renderAt()
      expect(await screen.findByLabelText('Data')).toHaveValue('2026-11-08')
      show('hidden')
      vi.setSystemTime(new Date('2026-11-09T07:30:00'))
      show('visible')
      await waitFor(() => expect(screen.getByLabelText('Data')).toHaveValue('2026-11-09'))
      expect(screen.getByText('Sot, e hënë 9 nëntor 2026')).toBeInTheDocument()
    } finally {
      visibility.mockRestore()
      vi.setSystemTime(new Date('2026-11-08T08:00:00'))
    }
  })

  it('faqja e mbetur hapur gjatë natës me vlera të paruajtura: kalojnë te dita e re, dhe një datë tjetër nis e pastër (V193)', async () => {
    const user = userEvent.setup()
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    const show = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state)
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
    }
    const retype = async (label: string, value: string) => {
      await user.clear(await screen.findByLabelText(label))
      await user.type(screen.getByLabelText(label), value)
    }
    try {
      vi.setSystemTime(new Date('2026-11-09T23:55:00'))
      const router = await renderAt()
      await retype('Pesha e trupit', '81,3')
      await user.click(screen.getByRole('button', { name: /^Më shumë matje/ }))
      await retype('Qafa', '38')
      show('hidden')
      vi.setSystemTime(new Date('2026-11-10T00:05:00'))
      show('visible')
      expect(await screen.findByText('Sot, e martë 10 nëntor 2026')).toBeInTheDocument()
      expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('81,3')
      expect(screen.getByLabelText('Qafa')).toHaveValue('38')
      faded('Beli', '83,7')
      expect(screen.getByText('Ruhen: pesha, qafa')).toBeInTheDocument()

      // Një ditë tjetër nga zgjedhësi nis me vlerat e saj; çfarë shkruhet atje nuk kalon te sot, edhe kur shkurtorja e hap prapë faqen.
      fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-11-07' } })
      expect(await screen.findByText('e shtunë 7 nëntor 2026')).toBeInTheDocument()
      expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('80,0')
      await retype('Pesha e trupit', '70')
      await act(() => router.navigate('/progresi/matja'))
      expect(await screen.findByText('Sot, e martë 10 nëntor 2026')).toBeInTheDocument()
      expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('')
    } finally {
      visibility.mockRestore()
      vi.setSystemTime(new Date('2026-11-08T08:00:00'))
    }
  })

  it('"Më shumë matje": gabimi te fusha, % e yndyrës ruhet; data që ka matje mban vlerat e saj', async () => {
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-08')
    expect(await screen.findByLabelText('Pesha e trupit')).toHaveValue('80,1')
    // Data që ka matje: vlerat e saj; perimetrat që i mungojnë mbeten të zbehtë, dhe pa ndryshim nuk ka çfarë të ruhet.
    faded('Krahu', '34,4')
    expect(screen.getByText('Vlerat e zbehta nuk ruhen')).toBeInTheDocument()
    expect(screen.getByLabelText('Beli')).toHaveValue('83,7')
    expect(screen.queryByRole('button', { name: 'Njësoj: Beli' })).not.toBeInTheDocument()
    expect(save()).toBeDisabled()
    expect(screen.getByText('Ndrysho një matje për ta ruajtur.')).toBeInTheDocument()
    expect(screen.getByText('e diel 8 nëntor 2026', { exact: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Më shumë matje/ }))
    expect(screen.getByLabelText('Qafa')).toHaveValue('')
    expect(row('Qafa')).toHaveTextContent('Pa matje të mëparshme')
    await user.type(screen.getByLabelText('Qafa'), '5')
    await user.type(screen.getByLabelText('% e yndyrës'), '15,5')
    await user.click(screen.getByRole('button', { name: 'Ruaj matjen' }))
    expect(screen.getByLabelText('Qafa')).toHaveAttribute('aria-invalid', 'true')
    expect(within(row('Qafa')).getByRole('alert')).toHaveTextContent('Qafa duhet të jetë nga 10 deri në 250 cm.')
    await user.clear(screen.getByLabelText('Qafa'))
    // Një fushë e zbrazur te data që ka matje e fshin vlerën.
    await user.clear(screen.getByLabelText('Beli'))
    expect(screen.getByText('Ruhen: % e yndyrës · Fshihen: beli')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj matjen' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-08')
    expect(saved).toMatchObject({ body_fat_pct: 15.5, waist_cm: null, weight_kg: 80.1 })
    expect(saved.neck_cm ?? null).toBeNull()
  })

  it('data tjetër nga zgjedhësi: forma rinis me vlerat para asaj date', async () => {
    const router = await renderAt()
    fireEvent.change(await screen.findByLabelText('Data'), { target: { value: '2026-11-02' } })
    expect(await screen.findByText('e hënë 2 nëntor 2026')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?data=2026-11-02')
    // 1 nëntor është dita para: "Dje".
    await waitFor(() => faded('Pesha e trupit', '79,6'))
    expect(nbsp(screen.getByText(/^Dje /).textContent)).toBe('Dje 79,6 kg')
  })

  it('anglisht', async () => {
    language.set('en')
    await renderAt('/progresi/matja?data=2026-11-07')
    expect(await screen.findByText('Saturday 7 November 2026')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Add measure\u00ADment' })).toBeInTheDocument()
    expect(screen.getByLabelText('Body weight')).toHaveValue('80.0')
    expect(nbsp(screen.getByText(/^Yesterday /).textContent)).toBe('Yesterday 79.8 kg')
    expect(nbsp(screen.getByText(/since yesterday/).textContent)).toBe('+0.2 kg since yesterday')
    expect(screen.getByRole('button', { name: 'Waist: down 0.1 cm' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How to measure' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save measurement' })).toBeInTheDocument()
  })

  it('lb: pesha shfaqet dhe shkruhet në lb, perimetrat mbeten cm, ruhet si kg', async () => {
    weightUnit.set('lb')
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-05')
    // 1 nëntor 79,6 kg = 175,5 lb; te matja e re vlera e fundit është referencë.
    await screen.findByLabelText('Pesha e trupit')
    faded('Pesha e trupit', '175,5')
    expect(screen.getByRole('button', { name: 'Rrit peshën me 0,1 lb' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Beli: ul me 0,1 cm' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Pesha e trupit'), '176,4')
    await user.click(screen.getByRole('button', { name: 'Rrit peshën me 0,1 lb' }))
    expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('176,5')
    expect(nbsp(screen.getByText(/^\+1,0 lb nga 1 nëntor/).textContent)).toBe('+1,0 lb nga 1 nëntor')
    await user.click(screen.getByRole('button', { name: 'Ruaj matjen' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-05')
    // 176,5 lb × 0,45359237 = 80,06 kg (2 shifra); perimetrat e paprekur nuk ruhen.
    expect(saved).toMatchObject({ weight_kg: 80.06 })
    expect(saved.waist_cm ?? null).toBeNull()
  })

  it('lb: një peshë e pandryshuar nuk zhvendoset nga rrumbullakimi dhe gabimi del në lb; anglisht', async () => {
    weightUnit.set('lb')
    language.set('en')
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-07')
    // 80,0 kg = 176,4 lb; e shkruar përsëri si ishte mbetet 80,0 kg, jo 80,01.
    expect(await screen.findByLabelText('Body weight')).toHaveValue('176.4')
    expect(screen.getByRole('button', { name: 'Decrease weight by 0.1 lb' })).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Body weight'))
    await user.type(screen.getByLabelText('Body weight'), '176.4')
    await user.click(screen.getByRole('button', { name: 'Save measurement' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-07')
    expect(saved.weight_kg).toBe(80)
  })

  it('lb: një peshë jashtë kufijve del si gabim me lb', async () => {
    weightUnit.set('lb')
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-04')
    await user.clear(await screen.findByLabelText('Pesha e trupit'))
    await user.type(screen.getByLabelText('Pesha e trupit'), '20')
    await user.click(screen.getByRole('button', { name: 'Ruaj matjen' }))
    expect(within(screen.getByLabelText('Pesha e trupit').closest('section') as HTMLElement).getByRole('alert')).toHaveTextContent('duhet të jetë nga 44,1 deri në 881,8 lb')
  })

  it('"Njësoj" e konfirmon vlerën e fundit me një prekje, dhe prekja e dytë e heq', async () => {
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-03')
    await screen.findByLabelText('Pesha e trupit')
    const weight = screen.getByRole('button', { name: 'Njësoj: Pesha e trupit' })
    expect(weight).toHaveClass('h-touch', 'min-w-touch')
    // Pa vlerë të mëparshme nuk ka çfarë të konfirmohet.
    await user.click(screen.getByRole('button', { name: /^Më shumë matje/ }))
    expect(screen.queryByRole('button', { name: 'Njësoj: Shpatullat' })).not.toBeInTheDocument()

    await user.click(weight)
    expect(weight).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Pesha e trupit')).toHaveValue('79,6')
    expect(screen.getByText('Ruhen: pesha')).toBeInTheDocument()
    await user.click(weight)
    expect(weight).toHaveAttribute('aria-pressed', 'false')
    faded('Pesha e trupit', '79,6')
    expect(save()).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Njësoj: Beli' }))
    await user.click(save())
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-03')
    expect(saved).toMatchObject({ waist_cm: 84 })
    expect(saved.weight_kg ?? null).toBeNull()
  })

  it('një vlerë shumë larg matjes së fundit pyet para ruajtjes: "Ndryshoje" kthen te fusha, "Po, ruaje" e ruan', async () => {
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-11-02')
    await user.type(await screen.findByLabelText('Pesha e trupit'), '39,6')
    await user.click(save())
    expect(nbsp(screen.getByRole('alert').textContent)).toBe('39,6 kg, 40,0 kg më pak se dje. E saktë?')
    expect(screen.queryByRole('button', { name: 'Ruaj matjen' })).not.toBeInTheDocument()
    // Prekja e dytë e një dyfisheje bie mbi pyetjen: ajo mbetet, dhe vlera nuk ruhet.
    await user.click(screen.getByRole('button', { name: 'Ndryshoje' }))
    await user.click(screen.getByRole('button', { name: 'Po, ruaje' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(await data.store.where('body_measurements', 'date', '2026-11-02')).toEqual([])
    readQuestion()
    await user.click(screen.getByRole('button', { name: 'Ndryshoje' }))
    expect(screen.getByLabelText('Pesha e trupit')).toHaveFocus()
    expect(await data.store.where('body_measurements', 'date', '2026-11-02')).toEqual([])

    await user.clear(screen.getByLabelText('Pesha e trupit'))
    await user.type(screen.getByLabelText('Pesha e trupit'), '79,5')
    await user.type(screen.getByLabelText('Beli'), '48')
    await user.click(save())
    expect(nbsp(screen.getByRole('alert').textContent)).toBe('Beli 48,0 cm, 36,0 cm më pak se dje. E saktë?')
    readQuestion()
    await user.click(screen.getByRole('button', { name: 'Po, ruaje' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    const [saved] = await data.store.where('body_measurements', 'date', '2026-11-02')
    expect(saved).toMatchObject({ weight_kg: 79.5, waist_cm: 48 })
  })

  it('një ditë me vetëm peshën: perimetrat e zbehtë thonë që nuk ruhen', async () => {
    await renderAt('/progresi/matja?data=2026-11-06')
    expect(await screen.findByLabelText('Pesha e trupit')).toHaveValue('79,8')
    faded('Beli', '84,0')
    expect(screen.getByText('Vlerat e zbehta nuk ruhen')).toBeInTheDocument()
  })

  it('pyetja bëhet një herë për ato vlera; anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-10-31')
    // Para kësaj date nuk ka matje: nuk pyet, sado e madhe të jetë vlera.
    await screen.findByLabelText('Body weight')
    expect(screen.queryByRole('button', { name: /^Same: / })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-04' } })
    await user.type(await screen.findByLabelText('Body weight'), '120')
    expect(screen.getByText('Saving: weight')).toBeInTheDocument()
    expect(screen.getByText('Faded values are not saved')).toBeInTheDocument()
    await user.click(save())
    expect(nbsp(screen.getByRole('alert').textContent)).toBe('120.0 kg, 40.5 kg more than on 2 November. Is that right?')
    expect(screen.getByRole('button', { name: 'Yes, save it' })).toBeInTheDocument()
    readQuestion()
    await user.click(screen.getByRole('button', { name: 'Change it' }))
    await user.click(save())
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
  })

  it('shkronja të mëdha (V225b): fusha merr gjerësinë e numrit, dhe pesha kalon mbi butonat kur nuk nxë', async () => {
    // Fusha e peshës ka 290 px bashkë me butonat (64 + 64 + 16): numri 150 px s'nxë pranë tyre.
    const space = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(290)
    const needed = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(150)
    const tall = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(94)
    await renderAt()
    const weight = await screen.findByRole('textbox', { name: 'Pesha e trupit' })
    expect(weight.closest('[data-stacked]')).not.toBeNull()
    expect(weight.style.height).toBe('94px')
    const chest = screen.getByRole('textbox', { name: 'Gjoksi' })
    expect(chest.className).toContain('[field-sizing:content]')
    expect(chest).toHaveClass('w-[76px]')
    space.mockRestore()
    needed.mockRestore()
    tall.mockRestore()
  })

  it('numri që nxë mbetet mes dy butonave', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(330)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(150)
    await renderAt()
    const weight = await screen.findByRole('textbox', { name: 'Pesha e trupit' })
    expect(weight.closest('[data-stacked]')).toBeNull()
  })

  it('një fjalë e gjatë e titullit thyhet në vend që ta nxjerrë faqen anash (V225b)', async () => {
    language.set('en')
    await renderAt()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Add measure\u00ADment' })).toHaveClass('wrap-break-word'))
  })

  it('yndyra me shirit (V239): propozohet, ruhet vetëm pas pranimit, dhe numri me dorë fiton', async () => {
    const user = userEvent.setup()
    // Gjinia dhe gjatësia e profilit, si pas hapave të parë.
    await data.store.put('user_settings', { sex: 'male', height_cm: 185 })
    await renderAt('/progresi/matja?data=2026-10-20')
    await user.click(await screen.findByRole('button', { name: /^Më shumë matje/ }))
    expect(screen.getByText('Me belin dhe qafën, app-i e vlerëson vetë.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Qafa'), '40')
    await user.type(screen.getByLabelText('Beli'), '85')
    expect(screen.getByText('Me shirit: 13,7% · vlerësim, ±3–4%')).toBeInTheDocument()
    expect(screen.getByLabelText('% e yndyrës')).toHaveValue('')

    act(() => language.set('en'))
    expect(screen.getByText('By tape: 13.7% · estimate, ±3–4%')).toBeInTheDocument()
    act(() => language.set('sq'))

    // Një numër me dorë e heq propozimin.
    await user.type(screen.getByLabelText('% e yndyrës'), '18')
    expect(screen.queryByText(/^Me shirit:/)).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('% e yndyrës'))

    await user.click(screen.getByRole('button', { name: 'Prano 13,7%' }))
    expect(screen.getByLabelText('% e yndyrës')).toHaveValue('13,7')
    expect(screen.getByText('Nga shiriti: vlerësim, ±3–4%.')).toBeInTheDocument()
    await user.click(save())
    await waitFor(async () => expect((await data.store.all('body_measurements')).find((entry) => String(entry.date) === '2026-10-20')?.body_fat_pct).toBe(13.7))
  })

  it('yndyra me shirit: pa u pranuar nuk ruhet (V239)', async () => {
    const user = userEvent.setup()
    await renderAt('/progresi/matja?data=2026-10-19')
    await user.click(await screen.findByRole('button', { name: /^Më shumë matje/ }))
    await user.type(screen.getByLabelText('Qafa'), '40')
    await user.type(screen.getByLabelText('Beli'), '85')
    await user.click(save())
    await waitFor(async () => expect((await data.store.all('body_measurements')).find((entry) => String(entry.date) === '2026-10-19')?.waist_cm).toBe(85))
    expect((await data.store.all('body_measurements')).find((entry) => String(entry.date) === '2026-10-19')?.body_fat_pct ?? null).toBeNull()
  })

  it('yndyra me shirit: ndreqja e një matjeje të ruajtur e propozon sërish vlerësimin (V239)', async () => {
    const user = userEvent.setup()
    const { saveMeasurement } = await import('@/data/progress')
    // Beli i shkruar gabim (95) dhe yndyra e pranuar prej tij: 21,2%.
    await saveMeasurement(data.store, '2026-10-18', { neck_cm: 40, waist_cm: 95, body_fat_pct: 21.2 })
    await renderAt('/progresi/matja?data=2026-10-18')
    const waist = await screen.findByLabelText('Beli')
    expect(screen.queryByText(/^Me shirit:/)).not.toBeInTheDocument()
    await user.clear(waist)
    await user.type(waist, '85')
    await user.click(screen.getByRole('button', { name: 'Prano 13,7%' }))
    expect(screen.getByLabelText('% e yndyrës')).toHaveValue('13,7')
  })

  it('yndyra me shirit: një numër i ruajtur që s\'vjen nga shiriti nuk preket (V239)', async () => {
    const user = userEvent.setup()
    const { saveMeasurement } = await import('@/data/progress')
    await saveMeasurement(data.store, '2026-10-17', { neck_cm: 40, waist_cm: 95, body_fat_pct: 18 })
    await renderAt('/progresi/matja?data=2026-10-17')
    const waist = await screen.findByLabelText('Beli')
    await user.clear(waist)
    await user.type(waist, '85')
    expect(screen.queryByText(/^Me shirit:/)).not.toBeInTheDocument()
  })

  it('yndyra me shirit: e pranuara mbetet e tillë kur forma rinis pas mesnatës (V239)', async () => {
    const user = userEvent.setup()
    // Një ditë pa matje të ruajtura.
    vi.setSystemTime(new Date('2026-11-20T23:50:00'))
    await renderAt()
    await user.click(await screen.findByRole('button', { name: /^Më shumë matje/ }))
    await user.type(screen.getByLabelText('Qafa'), '40')
    await user.type(screen.getByLabelText('Beli'), '85')
    await user.click(screen.getByRole('button', { name: 'Prano 13,7%' }))
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    const show = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state)
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
    }
    try {
      show('hidden')
      vi.setSystemTime(new Date('2026-11-21T00:10:00'))
      show('visible')
      await waitFor(() => expect(screen.getByLabelText('Data')).toHaveValue('2026-11-21'))
      const waist = screen.getByLabelText('Beli')
      await user.clear(waist)
      await user.type(waist, '90')
      expect(screen.getByRole('button', { name: /^Prano / })).toBeInTheDocument()
    } finally {
      visibility.mockRestore()
      vi.setSystemTime(new Date('2026-11-08T08:00:00'))
    }
  })
})
