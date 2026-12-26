import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { background } from '@/lib/background'
import { weightUnit } from '@/lib/weight-unit'

// Pamja (bordi "Pamja", V2-E1-05): tema me id-të e v1, sfondi i ri i sinkronizuar dhe gjuha.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`appearance-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  return { store: data.store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(data.store) }
})

async function renderAppearance() {
  const { AppearancePage } = await import('./settings-appearance')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <h1>Cilësimet</h1> },
      { path: '/cilesimet/pamja', element: <AppearancePage /> },
    ],
    { initialEntries: ['/cilesimet/pamja'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Pamja', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = 'dark oled'
  })
  afterEach(() => {
    act(() => language.set('sq'))
    act(() => background.set('solid'))
    act(() => weightUnit.set('kg'))
  })

  it('njësia e peshës: kg ose lb, ruhet te rreshti i cilësimeve dhe te telefoni; anglisht', async () => {
    const user = userEvent.setup()
    await renderAppearance()
    const units = screen.getByRole('radiogroup', { name: 'Njësia e peshës' })
    expect(within(units).getByRole('radio', { name: 'Kilogramë (kg)' })).toBeChecked()
    await user.click(within(units).getByRole('radio', { name: 'Paund (lb)' }))
    await waitFor(() => expect(within(units).getByRole('radio', { name: 'Paund (lb)' })).toBeChecked())
    expect(weightUnit.get()).toBe('lb')
    expect(window.localStorage.getItem('th-weight-unit')).toBe('lb')
    await waitFor(async () => expect((await data.store.all('user_settings'))[0].weight_unit).toBe('lb'))
    expect(screen.getByText(/Baza ruan gjithmonë kilogramë/)).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByRole('radiogroup', { name: 'Weight unit' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Pounds (lb)' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Kilograms (kg)' }))
    await waitFor(() => expect(weightUnit.get()).toBe('kg'))
    await waitFor(async () => expect((await data.store.all('user_settings'))[0].weight_unit).toBe('kg'))
  })

  it('tema: tri zgjedhje me id-të e v1 dhe parapamje në vetë temën; ndërrohet menjëherë dhe ruhet', async () => {
    const user = userEvent.setup()
    await renderAppearance()
    const themes = screen.getByRole('radiogroup', { name: 'Tema' })
    const radios = within(themes).getAllByRole('radio')
    expect(radios.map((radio) => [radio.getAttribute('aria-label'), radio.getAttribute('value')])).toEqual([
      ['OLED', 'oled'],
      ['Natë', 'dark'],
      ['Ditë', 'light'],
    ])
    expect(within(themes).getByRole('radio', { name: 'OLED' })).toBeChecked()
    expect([...themes.querySelectorAll('[data-theme]')].map((preview) => preview.getAttribute('data-theme'))).toEqual(['oled', 'dark', 'light'])
    await user.click(within(themes).getByRole('radio', { name: 'Ditë' }))
    expect(document.documentElement.className).toBe('')
    expect(window.localStorage.getItem('th-theme')).toBe('light')
    expect(within(themes).getByRole('radio', { name: 'Ditë' })).toBeChecked()
    await user.click(within(themes).getByRole('radio', { name: 'Natë' }))
    expect(document.documentElement.className).toBe('dark')
    expect(window.localStorage.getItem('th-theme')).toBe('dark')
  })

  it('sfondi: "I plotë" ose "Vija shpejtësie", ruhet në telefon dhe te cilësimet e sinkronizuara', async () => {
    const user = userEvent.setup()
    await renderAppearance()
    const backgrounds = screen.getByRole('radiogroup', { name: 'Sfondi' })
    expect(within(backgrounds).getByRole('radio', { name: 'I plotë' })).toBeChecked()
    await user.click(within(backgrounds).getByRole('radio', { name: 'Vija shpejtësie' }))
    // Rreshti shkruhet para ndërrimit në telefon (data/background.ts).
    await waitFor(() => expect(background.get()).toBe('speed_lines'))
    expect(within(backgrounds).getByRole('radio', { name: 'Vija shpejtësie' })).toBeChecked()
    expect(window.localStorage.getItem('th-background')).toBe('speed_lines')
    expect((await data.store.all('user_settings'))[0].background).toBe('speed_lines')
  })

  it('gjuha: ndërrohet menjëherë, pa rinisje, dhe ruhet te cilësimet e sinkronizuara', async () => {
    const user = userEvent.setup()
    await renderAppearance()
    expect(screen.getByRole('button', { name: 'Shqip', pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en-GB')
    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Appearance and language' })).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Speed lines' })).toBeInTheDocument()
    expect(screen.getByText('Exercise names stay in English.')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en-GB')
    expect((await data.store.all('user_settings'))[0].language).toBe('en')
    await user.click(screen.getByRole('button', { name: 'Shqip' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Pamja dhe gjuha' })).toBeInTheDocument()
  })

  it('"Pamja ndjek gjendjen": çelës i ndezur si parazgjedhje, shpjegimi dhe mostra me dy butona që s\'preken; fikja ruhet vetëm në telefon', async () => {
    const { followDayState } = await import('@/data/daily-state')
    const user = userEvent.setup()
    await renderAppearance()
    const follow = screen.getByRole('switch', { name: /Pamja ndjek gjendjen/ })
    await waitFor(() => expect(follow).toBeChecked())
    expect(screen.getByText(/rërë në vend të prushit, lëvizje e qetë, pa festime\. Historia nuk ndryshon\./)).toBeInTheDocument()
    const sample = screen.getByRole('img', { name: /Mostër, jo veprim: dy butona/ })
    expect(within(sample).queryByRole('button')).toBeNull()
    expect(screen.getByText('Ditë e zakonshme')).toBeInTheDocument()
    expect(screen.getByText('Ditë e lodhur')).toBeInTheDocument()
    expect(screen.getByText('Mostër: ky është ilustrim, nuk prek.')).toBeInTheDocument()
    await user.click(follow)
    await waitFor(() => expect(follow).not.toBeChecked())
    expect(await followDayState(data.store)).toBe(false)
    await user.click(follow)
    await waitFor(() => expect(follow).toBeChecked())
    expect(await followDayState(data.store)).toBe(true)
  })

  it('"Pamja ndjek gjendjen" në anglisht', async () => {
    await renderAppearance()
    act(() => language.set('en'))
    expect(await screen.findByRole('switch', { name: /Look follows how you feel/ })).toBeInTheDocument()
    expect(screen.getByText('Tired day')).toBeInTheDocument()
    expect(screen.getByText('Sample: an illustration, not tappable.')).toBeInTheDocument()
  })

  it('mbrapa te Cilësimet', async () => {
    const user = userEvent.setup()
    const router = await renderAppearance()
    await user.click(screen.getByRole('button', { name: 'Mbrapa te Cilësimet' }))
    expect(router.state.location.pathname).toBe('/cilesimet')
  })
})
