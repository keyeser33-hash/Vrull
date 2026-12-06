import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Cilësimet › Uji dhe moti (V127): kërkimi i qytetit, zgjedhja, "Hiq qytetin", rregulli, pa internet, dhe rreshti te Lidhjet.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, search: vi.fn() }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const store = createLocalStore(createDatabase(`water-settings-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-09T10:00:00') })
  await completeOnboarding(store, { weightKg: 60, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:10', sleepTime: '01:10' }, () => new Date('2026-12-09T10:00:00'))
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
vi.mock('@/weather/weather', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/weather/weather')>()), searchPlaces: data.search }))

const TIRANA = { name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri', admin1: 'Tirana' }

beforeEach(async () => {
  await import('@/data/app-data')
  const { removeWeatherPlace } = await import('@/data/weather-place')
  await removeWeatherPlace(data.store)
  data.search.mockReset()
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
})
afterEach(() => language.set('sq'))

async function renderPage() {
  const { WaterSettingsPage, WeatherRow } = await import('./settings-water')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet/uji', element: <WaterSettingsPage /> },
      { path: '/cilesimet', element: <><h1>Cilësimet</h1><WeatherRow /></> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/uji'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Uji dhe moti', () => {
  it('pa qytet thotë që objektivi nuk ndryshon, dhe shpjegon rregullin dhe privatësinë', async () => {
    await renderPage()
    expect(await screen.findByText('Pa qytet, objektivi i ujit nuk ndryshon me motin.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hiq qytetin' })).toBeNull()
    expect(screen.getByText(/rreth 100 ml për çdo gradë/)).toBeInTheDocument()
    expect(screen.getByText(/vetëm Open-Meteo-s/)).toBeInTheDocument()
  })

  it('kërkon, tregon emrin me rajonin dhe shtetin, zgjedhja ruan qytetin, "Hiq qytetin" e heq', async () => {
    const user = userEvent.setup()
    data.search.mockResolvedValue([TIRANA])
    await renderPage()
    await screen.findByText(/Pa qytet/)
    await user.type(screen.getByLabelText('Kërko qytetin'), 'Tiran')
    await user.click(screen.getByRole('button', { name: 'Kërko' }))
    expect(data.search).toHaveBeenCalledWith('Tiran', 'sq')
    const row = await screen.findByRole('button', { name: 'Zgjidh Tiranë, Tirana, Shqipëri' })
    expect(within(row).getByText('Tirana, Shqipëri')).toBeInTheDocument()
    await user.click(row)
    expect(await screen.findByText('Qyteti i zgjedhur: Tiranë, Shqipëri')).toBeInTheDocument()
    const { weatherPlace } = await import('@/data/weather-place')
    expect(await weatherPlace(data.store)).toEqual({ name: 'Tiranë', lat: 41.33, lon: 19.82, country: 'Shqipëri' })
    await user.click(screen.getByRole('button', { name: 'Hiq qytetin' }))
    expect(await screen.findByText(/Pa qytet, objektivi/)).toBeInTheDocument()
    expect(await weatherPlace(data.store)).toBeNull()
  })

  it('pa rezultate dhe me gabim rrjeti thotë çfarë ndodhi', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.type(await screen.findByLabelText('Kërko qytetin'), 'Xyz')
    data.search.mockResolvedValueOnce([])
    await user.click(screen.getByRole('button', { name: 'Kërko' }))
    expect(await screen.findByText('Asnjë qytet nuk u gjet.')).toBeInTheDocument()
    data.search.mockResolvedValueOnce(null)
    await user.click(screen.getByRole('button', { name: 'Kërko' }))
    expect(await screen.findByText('Kërkimi nuk u krye. Provo përsëri.')).toBeInTheDocument()
  })

  it('kur qyteti nuk ruhet, thuhet dhe lista mbetet; kërkimi që hedh gabim nuk mbetet në pritje', async () => {
    const user = userEvent.setup()
    data.search.mockResolvedValue([TIRANA])
    await renderPage()
    await user.type(await screen.findByLabelText('Kërko qytetin'), 'Tiran')
    await user.click(screen.getByRole('button', { name: 'Kërko' }))
    const row = await screen.findByRole('button', { name: 'Zgjidh Tiranë, Tirana, Shqipëri' })
    const all = vi.spyOn(data.store, 'all').mockResolvedValue([])
    await user.click(row)
    expect(await screen.findByRole('status')).toHaveTextContent('Qyteti nuk u ruajt. Provo përsëri.')
    expect(screen.getByRole('button', { name: 'Zgjidh Tiranë, Tirana, Shqipëri' })).toBeInTheDocument()
    all.mockRestore()
    data.search.mockRejectedValueOnce(new Error('rrjeti'))
    await user.click(screen.getByRole('button', { name: 'Kërko' }))
    expect(await screen.findByText('Kërkimi nuk u krye. Provo përsëri.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kërko' })).toBeEnabled())
  })

  it('pa internet kërkimi është i fikur dhe e thotë', async () => {
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByText('Kërkimi kërkon internet. Lidhu dhe provo përsëri.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Kërko qytetin'), 'Tirana')
    expect(screen.getByRole('button', { name: 'Kërko' })).toBeDisabled()
    expect(data.search).not.toHaveBeenCalled()
  })

  it('në anglisht, dhe rreshti tregon "No city" ose qytetin', async () => {
    language.set('en')
    const router = await renderPage()
    expect(await screen.findByText('With no city, the water target does not change with the weather.')).toBeInTheDocument()
    expect(screen.getByLabelText('Search for a city')).toBeInTheDocument()
    await router.navigate('/cilesimet')
    await waitFor(() => expect(screen.getByRole('link', { name: /Water and weather/ })).toHaveTextContent('No city'))
    const { saveWeatherPlace } = await import('@/data/weather-place')
    await saveWeatherPlace(data.store, TIRANA)
    await router.navigate('/cilesimet/uji')
    await router.navigate('/cilesimet')
    await waitFor(() => expect(screen.getByRole('link', { name: /Water and weather/ })).toHaveTextContent('Tiranë'))
  })
})
