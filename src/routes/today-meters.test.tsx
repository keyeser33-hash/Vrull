import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Matësit e drejtpërdrejtë te Sot (V57, SPEC §0.3f; bordi "Sot", "Sot · Uji"): kalori, proteina me segment për vakt dhe uji
// me prekje (250 ml, "Zhbëj") dhe shtypje të gjatë (250, 330, 500 ml, "Sasi tjetër"). Sot është e diela 8 nëntor 2026, 10:00.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 10, 8, 10, 0) }))

vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

const USER = '11111111-1111-4111-8111-111111111111'
const at = (day: number, month: number, hours = 10, minutes = 0) => new Date(2026, month - 1, day, hours, minutes)
const PROFILE = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }

async function setup() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = at(25, 10, 9)
  data.store = createLocalStore(createDatabase(`today-meters-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, PROFILE, () => data.clock)
  data.clock = at(8, 11)
  return data.store
}

async function renderMeters() {
  const { useLocalQuery, store } = await import('@/data/app-data')
  const { todayView } = await import('@/data/today')
  const { TodayMeters } = await import('./today-meters')
  function Host() {
    const view = useLocalQuery(() => todayView(store), [])
    return view ? <TodayMeters view={view} /> : null
  }
  const router = createMemoryRouter(
    [
      { path: '/', element: <Host /> },
      { path: '/ushqimi', element: <h1>Ushqimi</h1> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const waterButton = () => screen.findByRole('button', { name: /litra\. Shto 250 ml ujë/ })
async function waterMl() {
  const { waterDay } = await import('@/data/water')
  return (await waterDay(data.store, '2026-11-08')).totalMl
}

describe('matësit e drejtpërdrejtë te Sot', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  it('kaloritë dhe proteina: çfarë mbetet dhe ngrënë nga objektivi, me unazat; të dyja hapin Ushqimin', async () => {
    const store = await setup()
    await store.put('diary_entries', { date: '2026-11-08', meal: 'breakfast_1', food_id: null, grams: 100, kcal: 400, protein_g: 38, carbs_g: 30, fat_g: 10, logged_at: at(8, 11, 8).toISOString() })
    const router = await renderMeters()
    const calories = await screen.findByRole('link', { name: /^Kalori: 400 nga [\d\s]+\. Hap ushqimin$/ })
    expect(calories).toHaveAttribute('href', '/ushqimi')
    expect(calories).toHaveTextContent(/^[\d\s]+Kalorikcal mbeten$/)
    const protein = screen.getByRole('link', { name: /^Proteina: 38 nga \d+ g\. Hap ushqimin$/ })
    expect(protein).toHaveTextContent(/^38gProteinanga \d+\sg$/)
    // Unaza e proteinës është pjesërisht e mbushur (38 g nga objektivi).
    expect(protein.querySelectorAll('circle')).toHaveLength(2)
    await userEvent.click(protein)
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi'))
  })

  it('uji: një prekje shton 250 ml, njoftimi me totalin" dhe "Zhbëj" e heq', async () => {
    const user = userEvent.setup()
    await setup()
    await renderMeters()
    const button = await waterButton()
    expect(button).toHaveAccessibleName(/^0,0 nga \d,\d+ litra\. Shto 250 ml ujë\. Mbaje shtypur për sasi të tjera$/)
    expect(button).toHaveTextContent(/^0,0\+250\smlUjinga \d,\d+\sL$/)
    await user.click(button)
    expect(await screen.findByRole('status')).toHaveTextContent('U shtua një gotë · 0,25 L')
    await waitFor(() => expect(button).toHaveTextContent(/^0,25\+/))
    expect(await waterMl()).toBe(250)
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(await waterMl()).toBe(0)
    await waitFor(() => expect(button).toHaveTextContent(/^0,0\+/))
  })

  it('uji mbush gotën me valë (V141): niveli ndjek ujin, vala lëviz një herë kur shton; jo kur zhbën as me lëvizje të reduktuar', async () => {
    const waves: KeyframeAnimationOptions[] = []
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value(this: HTMLElement, _keyframes: Keyframe[], options: KeyframeAnimationOptions) {
        if (this.hasAttribute('data-water-wave')) waves.push(options)
        return {}
      },
    })
    try {
      const user = userEvent.setup()
      await setup()
      await renderMeters()
      const button = await waterButton()
      const level = button.querySelector<HTMLElement>('[data-water-level]')!
      expect(level.style.height).toBe('0%')
      expect(waves).toHaveLength(0)
      await user.click(button)
      await waitFor(() => expect(button).toHaveTextContent(/^0,25\+/))
      const { waterDay } = await import('@/data/water')
      const { targetMl } = await waterDay(data.store, '2026-11-08')
      expect(parseFloat(level.style.height)).toBeCloseTo((250 / targetMl!) * 100, 5)
      expect(waves).toEqual([expect.objectContaining({ duration: 600, easing: 'ease-out' })])
      await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
      await waitFor(() => expect(level.style.height).toBe('0%'))
      expect(waves).toHaveLength(1)

      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener: vi.fn(), removeEventListener: vi.fn() }))
      await user.click(button)
      await waitFor(() => expect(button).toHaveTextContent(/^0,25\+/))
      expect(waves).toHaveLength(1)
    } finally {
      vi.unstubAllGlobals()
      delete (HTMLElement.prototype as { animate?: unknown }).animate
    }
  })

  it('uji: prekja shfaqet menjëherë, edhe kur shkrimi në bazë vonon; një prekje e dytë mbledh mbi të', async () => {
    const user = userEvent.setup()
    const store = await setup()
    await renderMeters()
    const button = await waterButton()
    // Shkrimi i ujit nuk mbaron (si kur të gjitha leximet e Sot rinisen pas një shkrimi).
    const put = store.put.bind(store)
    store.put = ((table, values) => (table === 'water_logs' ? new Promise(() => {}) : put(table, values))) as LocalStore['put']
    await user.click(button)
    expect(button).toHaveTextContent(/^0,25\+/)
    expect(button).toHaveAccessibleName(/^0,25 nga /)
    await user.click(button)
    expect(button).toHaveTextContent(/^0,5\+/)
    expect(await waterMl()).toBe(0)
  })

  it('uji: shtypja e gjatë hap 250, 330, 500 ml dhe "Sasi tjetër"; 330 ml shtohet dhe fleta mbyllet', async () => {
    const user = userEvent.setup()
    await setup()
    const router = await renderMeters()
    const button = await waterButton()
    fireEvent.pointerDown(button, { pointerId: 1, clientX: 20, clientY: 20, button: 0 })
    const menu = await screen.findByRole('dialog', { name: 'Uji', hidden: false }, { timeout: 1500 })
    expect(within(menu).getAllByRole('button').map((item) => item.textContent?.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['250 ml', '330 ml', '500 ml', 'Sasi tjetër']))
    expect(router.state.location.search).toBe('?fleta=uji')
    fireEvent.pointerUp(button, { pointerId: 1 })
    fireEvent.click(button)
    expect(await waterMl()).toBe(0)
    await user.click(within(menu).getByRole('button', { name: /^330\sml$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await waterMl()).toBe(330)
    expect(await screen.findByRole('status')).toHaveTextContent('U shtua një gotë · 0,33 L')
  })

  it('uji: prekjet e njëpasnjëshme janë një njoftim me totalin, dhe "Zhbëj" i heq të gjitha (V203)', async () => {
    const user = userEvent.setup()
    const store = await setup()
    await store.put('water_logs', { date: '2026-11-08', ml: 500, logged_at: at(8, 11, 8).toISOString() })
    await renderMeters()
    const button = await waterButton()
    await user.click(button)
    await user.click(button)
    await user.click(button)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('U shtuan 3 gota · 1,25 L'))
    // Njëra hiqet ndërkohë te fleta: "Zhbëj" heq vetëm dy që mbetën dhe numri nuk zbret poshtë bazës.
    const { undoWater, waterLogs } = await import('@/data/water')
    await act(async () => undoWater(data.store, (await waterLogs(data.store, '2026-11-08'))[0].id))
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await waterMl()).toBe(500))
    await waitFor(() => expect(button).toHaveTextContent(/^0,5\+/))
  })

  it('uji: fleta ka totalin, objektivin dhe gotat e ditës; secila hiqet dhe kthehet me "Zhbëj" (V203)', async () => {
    const user = userEvent.setup()
    const store = await setup()
    await store.put('water_logs', { date: '2026-11-08', ml: 250, logged_at: at(8, 11, 8, 5).toISOString() })
    await store.put('water_logs', { date: '2026-11-08', ml: 500, logged_at: at(8, 11, 9, 30).toISOString() })
    await renderMeters()
    fireEvent.contextMenu(await waterButton())
    const sheet = await screen.findByRole('dialog', { name: 'Uji' })
    const glasses = await within(sheet).findByRole('region', { name: 'Sot' })
    expect(within(glasses).getAllByRole('listitem').map((item) => item.textContent?.replace(/\s/g, ' '))).toEqual(['09:30500 ml', '08:05250 ml'])
    expect(sheet).toHaveTextContent(/0,75\s*nga \d,\d+ L/)
    await user.click(within(glasses).getByRole('button', { name: 'Hiqe gotën 500 ml të orës 09:30' }))
    await waitFor(() => expect(within(glasses).getAllByRole('listitem')).toHaveLength(1))
    expect(await waterMl()).toBe(250)
    await user.click(within(within(sheet).getByRole('status')).getByRole('button', { name: 'Zhbëj' }))
    await waitFor(async () => expect(await waterMl()).toBe(750))
    await act(() => language.set('en'))
    expect(await screen.findByRole('dialog', { name: 'Water' })).toHaveTextContent('Today')
    expect(screen.getByRole('button', { name: 'Remove the 250 ml glass from 08:05' })).toBeInTheDocument()
  })

  it('uji: "Sasi tjetër" pranon vetëm 50–2000 ml', async () => {
    const user = userEvent.setup()
    await setup()
    await renderMeters()
    fireEvent.contextMenu(await waterButton())
    await user.click(await screen.findByRole('button', { name: 'Sasi tjetër' }))
    const sheet = await screen.findByRole('dialog', { name: 'Sasi tjetër' })
    const add = within(sheet).getByRole('button', { name: 'Shto' })
    expect(add).toBeDisabled()
    expect(within(sheet).getByText('Shkruaj një sasi nga 50 deri në 2 000 ml.')).toBeInTheDocument()
    await user.type(within(sheet).getByRole('textbox', { name: 'Sasia në ml' }), '20')
    expect(add).toBeDisabled()
    await user.clear(within(sheet).getByRole('textbox', { name: 'Sasia në ml' }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Sasia në ml' }), '400')
    expect(add).toBeEnabled()
    await user.click(add)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await waterMl()).toBe(400)
  })

  it('anglisht: tekstet, litrat me pikë dhe njoftimi', async () => {
    const user = userEvent.setup()
    await setup()
    await act(() => language.set('en'))
    await renderMeters()
    const button = await screen.findByRole('button', { name: /litres\. Add 250 ml of water/ })
    expect(button).toHaveTextContent(/^0\.0\+250\smlWaterof \d\.\d+\sL$/)
    await user.click(button)
    expect(await screen.findByRole('status')).toHaveTextContent('Glass added · 0.25 L')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Calories: 0 of [\d,]+\. Open food$/ })).toHaveTextContent('kcal left')
    expect(screen.getByRole('link', { name: /^Protein: 0 of \d+ g\. Open food$/ })).toHaveTextContent(/of \d+\sg$/)
  })
  describe('uji sipas motit (V127)', () => {
    const forecast = (max: number) => vi.fn(async (_url: unknown) => ({ ok: true, json: async () => ({ daily: { time: ['2026-11-08'], temperature_2m_max: [max] } }) }) as Response)
    const baseTarget = async () => (await (await import('@/data/water')).waterDay(data.store, '2026-11-08')).targetMl as number
    afterEach(() => {
      vi.unstubAllGlobals()
      window.localStorage.clear()
    })

    it('pa qytet nuk ka shtesë dhe nuk thirret rrjeti', async () => {
      const fetcher = forecast(33)
      vi.stubGlobal('fetch', fetcher)
      await setup()
      await renderMeters()
      await waterButton()
      expect(screen.queryByText(/nga vapa/)).not.toBeInTheDocument()
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('me qytet dhe 31°C: objektivi rritet me 0,5 L dhe thuhet "+0,5 L nga vapa (31°C)"', async () => {
      window.localStorage.clear()
      const store = await setup()
      const base = await baseTarget()
      const { saveWeatherPlace } = await import('@/data/weather-place')
      await saveWeatherPlace(store, { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
      vi.stubGlobal('fetch', forecast(31))
      await renderMeters()
      expect(await screen.findByText('+0,5 L nga vapa (31°C)')).toBeInTheDocument()
      expect(screen.getByLabelText('Objektivi përfshin +0,5 L nga vapa, 31 gradë')).toBeInTheDocument()
      const button = await screen.findByRole('button', { name: /litra\. Shto 250 ml ujë/ })
      const expected = (base + 500) / 1000
      expect(button).toHaveTextContent(new RegExp(`nga ${expected.toFixed(expected * 100 % 10 === 0 ? 1 : 2).replace('.', ',')}\\sL`))
    })

    it('pa internet (fetch dështon): pa shtesë dhe pa gabim', async () => {
      const store = await setup()
      const { saveWeatherPlace } = await import('@/data/weather-place')
      await saveWeatherPlace(store, { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
      const fetcher = vi.fn(async () => {
        throw new Error('offline')
      })
      vi.stubGlobal('fetch', fetcher)
      await renderMeters()
      await waterButton()
      await waitFor(() => expect(fetcher).toHaveBeenCalled())
      expect(screen.queryByText(/nga vapa/)).not.toBeInTheDocument()
    })

    it('anglisht', async () => {
      const store = await setup()
      await act(() => language.set('en'))
      const { saveWeatherPlace } = await import('@/data/weather-place')
      await saveWeatherPlace(store, { name: 'Tirana', lat: 41.33, lon: 19.82, country: 'Albania' })
      vi.stubGlobal('fetch', forecast(36))
      await renderMeters()
      expect(await screen.findByText('+1.0 L from the heat (36°C)')).toBeInTheDocument()
    })
  })
})
