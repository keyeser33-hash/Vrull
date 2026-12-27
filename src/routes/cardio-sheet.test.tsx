import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Kardio (V112): rreshti te Sot (bosh dhe me shënime), fleta (shto, ndrysho, fshi, distanca vetëm për llojet me distancë)
// dhe anglishtja. Sot është e diela 8 nëntor 2026, 10:00; dita e ushqimit 2026-11-08.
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
const DAY = '2026-11-08'

async function setup() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = at(25, 10, 9)
  data.store = createLocalStore(createDatabase(`cardio-ui-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, PROFILE, () => data.clock)
  data.clock = at(8, 11)
  return data.store
}

async function renderRow() {
  const { useLocalQuery, store } = await import('@/data/app-data')
  const { todayView } = await import('@/data/today')
  const { TodayCardio } = await import('./today-cardio')
  function Host() {
    const view = useLocalQuery(() => todayView(store), [])
    return view ? <TodayCardio view={view} /> : null
  }
  const router = createMemoryRouter([{ path: '/', element: <Host /> }, { path: '/kardio/intervale', element: null }], { initialEntries: ['/'] })
  render(<RouterProvider router={router} />)
  return router
}

async function day() {
  const { cardioDay } = await import('@/data/cardio')
  return cardioDay(data.store, DAY)
}

describe('kardio te Sot', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  it('bosh: "Shto kardio" me nëntekstin; fleta shton me parazgjedhjet e ecjes', async () => {
    const user = userEvent.setup()
    await setup()
    await renderRow()
    const add = await screen.findByRole('button', { name: /Shto kardio/ })
    expect(add).toHaveTextContent('Ecje, vrapim, biçikletë')
    await user.click(add)
    const sheet = await screen.findByRole('dialog', { name: 'Shto kardio' })
    expect(within(sheet).getByRole('button', { name: 'Ecje' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(sheet).getByRole('button', { name: 'Mesatare' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(sheet).getByLabelText('Minutat')).toHaveValue('30')
    await user.type(within(sheet).getByLabelText('Distanca në km (opsionale)'), '2,4')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect(await day()).toMatchObject([{ kind: 'walk', minutes: 30, distanceKm: 2.4, intensity: 'moderate' }]))
    expect(await screen.findByRole('button', { name: /Kardio sot: 30 min · Ecje/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('fleta çon te intervalet (V235), në vend të hyrjes së saj; te ndryshimi i një shënimi jo', async () => {
    const user = userEvent.setup()
    await setup()
    const router = await renderRow()
    await user.click(await screen.findByRole('button', { name: /Shto kardio/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Intervale me orë/ }))
    expect(router.state.location.pathname).toBe('/kardio/intervale')
    expect(router.state.historyAction).toBe('REPLACE')
  })

  it('numërimi i mbaruar ose i ndalur nuk quhet "Vazhdo": ofrohet shënimi me datën e tij', async () => {
    const user = userEvent.setup()
    const store = await setup()
    const { writeRun } = await import('@/data/intervals')
    const { PRESETS, startRun, stopRun } = await import('@/program/intervals')
    const open = async () => {
      await renderRow()
      await user.click(await screen.findByRole('button', { name: /Shto kardio/ }))
      return screen.findByRole('dialog')
    }
    // Nisja larg në të ardhmen: numërimi s'ka mbaruar, cilado qoftë ora e makinës.
    await writeRun(store, startRun('fourByFour', PRESETS.fourByFour, at(1, 1).setFullYear(2099)))
    expect(await within(await open()).findByRole('button', { name: /Vazhdo intervalet/ })).toBeInTheDocument()
    cleanup()
    const start = at(6, 11, 18).getTime()
    await writeRun(store, stopRun(startRun('fourByFour', PRESETS.fourByFour, start), start + 600_000))
    const link = await within(await open()).findByRole('button', { name: /Shëno intervalet e mbaruara/ })
    expect(link).toHaveTextContent('e premte, 6 nëntor')
    cleanup()
    await act(() => language.set('en'))
    await renderRow()
    await user.click(await screen.findByRole('button', { name: /Add cardio/ }))
    expect(await within(await screen.findByRole('dialog')).findByRole('button', { name: /Log your finished intervals/ })).toBeInTheDocument()
    cleanup()
    await act(() => language.set('sq'))
    // Pa minuta nuk ka çfarë të shënohet: hyrja e zakonshme.
    await writeRun(store, stopRun(startRun('tabata', PRESETS.tabata, start), start))
    expect(await within(await open()).findByRole('button', { name: /Intervale me orë/ })).toBeInTheDocument()
  })

  it('fleta e një dite të kaluar nuk ofron intervalet: ato shënohen sot', async () => {
    const store = await setup()
    const { CardioSheet } = await import('./cardio-sheet')
    const { addCardio } = await import('@/data/cardio')
    const sheet = (date: string) => createMemoryRouter([{ path: '/', element: <CardioSheet date={date} entry={null} onClose={() => {}} /> }])
    await addCardio(store, DAY, { kind: 'walk', minutes: 30, distanceKm: null, intensity: 'moderate' })
    render(<RouterProvider router={sheet(DAY)} />)
    expect(await screen.findByRole('button', { name: /Intervale me orë/ })).toBeInTheDocument()
    cleanup()
    render(<RouterProvider router={sheet('2026-11-01')} />)
    await screen.findByRole('dialog')
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(screen.queryByRole('button', { name: /Intervale me orë/ })).not.toBeInTheDocument()
  })

  it('distanca del vetëm për llojet me distancë; vrapimi bën intensitetin e fortë; minutat me hap 5 dhe me tastierë', async () => {
    const user = userEvent.setup()
    await setup()
    await renderRow()
    await user.click(await screen.findByRole('button', { name: /Shto kardio/ }))
    const sheet = await screen.findByRole('dialog')
    const distance = 'Distanca në km (opsionale)'
    expect(within(sheet).getByLabelText(distance)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Eliptik' }))
    expect(within(sheet).queryByLabelText(distance)).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Vrapim' }))
    expect(within(sheet).getByLabelText(distance)).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'E fortë' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: '5 minuta më shumë' }))
    expect(within(sheet).getByLabelText('Minutat')).toHaveValue('35')
    const minutes = within(sheet).getByLabelText('Minutat')
    await user.clear(minutes)
    await user.type(minutes, '45{Enter}')
    expect(within(sheet).getByLabelText('Minutat')).toHaveValue('45')
    // Distancë jashtë kufijve: "Ruaj" mbyllet.
    await user.type(within(sheet).getByLabelText(distance), '301')
    expect(within(sheet).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    await user.clear(within(sheet).getByLabelText(distance))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect(await day()).toMatchObject([{ kind: 'run', minutes: 45, distanceKm: null, intensity: 'vigorous' }]))
  })

  it('me shënime: "{minutat} min · {llojet}", lista, ndryshimi dhe fshirja', async () => {
    const user = userEvent.setup()
    const store = await setup()
    const { addCardio } = await import('@/data/cardio')
    await addCardio(store, DAY, { kind: 'walk', minutes: 30, distanceKm: 2.4, intensity: 'moderate' }, at(8, 11, 8))
    await addCardio(store, DAY, { kind: 'cycle', minutes: 20, distanceKm: null, intensity: 'moderate' }, at(8, 11, 9))
    await renderRow()
    const row = await screen.findByRole('button', { name: /Kardio sot: 50 min · Ecje, Biçikletë/ })
    expect(screen.getByRole('button', { name: 'Shto' })).toBeInTheDocument()
    await user.click(row)
    const list = await screen.findByRole('dialog', { name: 'Kardio' })
    expect(within(list).getByRole('button', { name: 'Ecje · 30 min · 2,4\u00a0km' })).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: 'Biçikletë · 20 min' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho kardion' })
    expect(within(sheet).getByRole('button', { name: 'Biçikletë' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: '5 minuta më shumë' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect((await day()).map((entry) => entry.minutes)).toEqual([30, 25]))
    // Fshirja nga fleta e ndryshimit.
    await user.click(await screen.findByRole('button', { name: /Kardio sot: 55 min/ }))
    await user.click(await screen.findByRole('button', { name: 'Ecje · 30 min · 2,4\u00a0km' }))
    const editDialog = await screen.findByRole('dialog', { name: 'Ndrysho kardion' })
    await user.click(within(editDialog).getByRole('button', { name: 'Fshije' }))
    // Prekja e parë kërkon konfirmimin; shënimi mbetet.
    expect(await day()).toHaveLength(2)
    await user.click(within(editDialog).getByRole('button', { name: 'Po, fshije' }))
    await waitFor(async () => expect(await day()).toHaveLength(1))
    expect(await screen.findByRole('button', { name: /Kardio sot: 25 min · Biçikletë/ })).toBeInTheDocument()
  })

  it('anglisht: rreshti, fleta dhe lloji', async () => {
    const user = userEvent.setup()
    await setup()
    await act(() => language.set('en'))
    await renderRow()
    const add = await screen.findByRole('button', { name: /Add cardio/ })
    expect(add).toHaveTextContent('Walk, run, cycling')
    await user.click(add)
    const sheet = await screen.findByRole('dialog', { name: 'Add cardio' })
    expect(within(sheet).getByRole('button', { name: 'Cycling' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Vigorous' })).toBeInTheDocument()
    await user.type(within(sheet).getByLabelText('Distance in km (optional)'), '2.4')
    await user.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await day()).toMatchObject([{ distanceKm: 2.4 }]))
    expect(await screen.findByRole('button', { name: /Cardio today: 30 min · Walk/ })).toBeInTheDocument()
  })
})
