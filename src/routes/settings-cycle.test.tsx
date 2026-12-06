import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { cycles, cycleTracking, saveCycle, setCycleTracking, startCycle } from '@/data/cycle'
import { language } from '@/i18n/language'
import type { LocalStore } from '@/data/store'

// Cilësimet › Cikli (V124): çelësi, "Filloi sot", "Shto datat", lista, fshirja e historisë, privatësia; dhe rreshti te Cilësimet.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { completeOnboarding } = await import('@/data/profile')
  const store = createLocalStore(createDatabase(`cycle-page-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-09T10:00:00') })
  await completeOnboarding(store, { weightKg: 60, trainingDays: [1, 2, 4], trainingTime: '17:15', wakeTime: '07:10', sleepTime: '01:10' }, () => new Date('2026-12-09T10:00:00'))
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

beforeEach(async () => {
  await import('@/data/app-data')
  const { settingsRow } = await import('@/data/settings-row')
  for (const row of await data.store.all('cycle_logs')) await data.store.remove('cycle_logs', row.id)
  const settings = await settingsRow(data.store)
  if (settings) await data.store.put('user_settings', { id: settings.id, cycle_tracking: false, sex: null })
})
afterEach(() => language.set('sq'))

async function renderPage() {
  const { CyclePage } = await import('./settings-cycle')
  const router = createMemoryRouter([{ path: '/cilesimet/cikli', element: <CyclePage /> }, { path: '/cilesimet', element: <h1>Cilësimet</h1> }], { initialEntries: ['/cilesimet', '/cilesimet/cikli'], initialIndex: 1 })
  render(<RouterProvider router={router} />)
  await screen.findByRole('switch', { name: /Ndiq ciklin|Track your cycle/ })
  return router
}

describe('faqja e ciklit', () => {
  it('i fikur: çelësi dhe privatësia; asnjë buton ciklesh', async () => {
    await renderPage()
    expect(screen.getByText(/kurrë te miqtë, te raporti PDF, te AI-ja ose te mentori/i)).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /Ndiq ciklin/ })).not.toBeChecked()
    expect(screen.queryByRole('button', { name: 'Filloi sot' })).toBeNull()
  })

  it('ndezja, "Filloi sot" shton ciklin me ditën e ushqimit, fikja nuk fshin historinë', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('switch', { name: /Ndiq ciklin/ }))
    expect(await screen.findByText(/McNulty et al\. 2020/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Filloi sot' }))
    await waitFor(async () => expect((await cycles(data.store)).map((cycle) => cycle.start)).toEqual(['2026-12-09']))
    expect(await screen.findByRole('button', { name: /^Nga/ })).toBeInTheDocument()
    // Cikli sapo nisi: "Filloi sot" nuk ofrohet më (një shtypje e dytë do ta prishte fazën).
    expect(screen.queryByRole('button', { name: 'Filloi sot' })).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Mbaroi sot' }))
    await waitFor(async () => expect((await cycles(data.store))[0].end).toBe('2026-12-09'))
    // Ekrani rilexon pas shkrimit: prit zhdukjen, jo vetëm bazën.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mbaroi sot' })).toBeNull())
    await user.click(screen.getByRole('switch', { name: /Ndiq ciklin/ }))
    await waitFor(async () => expect(await cycleTracking(data.store)).toBe(false))
    expect(await cycles(data.store)).toHaveLength(1)
    expect(await screen.findByText(/nuk fshin historinë/)).toBeInTheDocument()
  })

  it('"Shto datat" ruan fillimin dhe mbarimin; mbarimi i gabuar tregon gabim', async () => {
    const user = userEvent.setup()
    await setCycleTracking(data.store, true)
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Shto datat' }))
    const dialog = await screen.findByRole('dialog', { name: 'Shto ciklin' })
    const start = dialog.querySelector('input[type=date]') as HTMLInputElement
    fireEvent.change(start, { target: { value: '2026-12-01' } })
    await user.click(screen.getByRole('button', { name: 'Shto mbarimin' }))
    const end = dialog.querySelectorAll('input[type=date]')[1] as HTMLInputElement
    fireEvent.change(end, { target: { value: '2026-12-30' } })
    await user.click(screen.getByRole('button', { name: 'Ruaj' }))
    expect(await screen.findByText('Mbarimi mund të jetë deri 14 ditë pas fillimit.')).toBeInTheDocument()
    fireEvent.change(end, { target: { value: '2026-12-05' } })
    await user.click(screen.getByRole('button', { name: 'Ruaj' }))
    await waitFor(async () => expect(await cycles(data.store)).toEqual([expect.objectContaining({ start: '2026-12-01', end: '2026-12-05' })]))
    expect(await screen.findByText('5 ditë')).toBeInTheDocument()
  })

  it('"Filloi sot" nuk del kur cikli i fundit nisi më pak se 15 ditë më parë; del "Mbaroi sot"', async () => {
    await setCycleTracking(data.store, true)
    await startCycle(data.store, '2026-11-25')
    await renderPage()
    expect(await screen.findByRole('button', { name: 'Mbaroi sot' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Filloi sot' })).toBeNull()
  })

  it('"Filloi sot" del kur cikli i fundit nisi 15 ditë më parë', async () => {
    await setCycleTracking(data.store, true)
    await saveCycle(data.store, { start: '2026-11-24', end: '2026-11-28' })
    await renderPage()
    expect(await screen.findByRole('button', { name: 'Filloi sot' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mbaroi sot' })).toBeNull()
  })

  it.each([
    { lang: 'sq' as const, row: /^.*24 nëntor/, title: 'Ndrysho ciklin', save: 'Ruaj', message: 'Një cikël tjetër fillon në këtë datë.' },
    { lang: 'en' as const, row: /^.*24 November/, title: 'Edit the cycle', save: 'Save', message: 'Another cycle starts on this date.' },
  ])('ndryshimi i fillimit ($lang): te data e një cikli tjetër tregon mesazhin dhe s\'shkruan; përndryshe ndryshon rreshtin në vend', async ({ lang, row, title, save, message }) => {
    const user = userEvent.setup()
    language.set(lang)
    await setCycleTracking(data.store, true)
    await saveCycle(data.store, { start: '2026-10-27', end: '2026-10-31' })
    await saveCycle(data.store, { start: '2026-11-24', end: null })
    const before = await cycles(data.store)
    await renderPage()
    await user.click(await screen.findByRole('button', { name: row }))
    const dialog = await screen.findByRole('dialog', { name: title })
    const start = dialog.querySelector('input[type=date]') as HTMLInputElement
    fireEvent.change(start, { target: { value: '2026-10-27' } })
    await user.click(screen.getByRole('button', { name: save }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(await cycles(data.store)).toEqual(before)
    fireEvent.change(start, { target: { value: '2026-11-23' } })
    await user.click(screen.getByRole('button', { name: save }))
    await waitFor(async () => expect((await cycles(data.store)).map((cycle) => cycle.start)).toEqual(['2026-10-27', '2026-11-23']))
    expect((await cycles(data.store)).map((cycle) => cycle.id)).toEqual(before.map((cycle) => cycle.id))
  })

  it('ndez → "Filloi sot" → fshi gjithë historinë: çelësi ndjek bazën dhe del i fikur', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('switch', { name: /Ndiq ciklin/ }))
    await user.click(await screen.findByRole('button', { name: 'Filloi sot' }))
    await user.click(await screen.findByRole('button', { name: 'Fshi gjithë historinë' }))
    await user.click(await screen.findByRole('button', { name: 'Fshi gjithçka' }))
    await waitFor(async () => expect(await cycleTracking(data.store)).toBe(false))
    await waitFor(() => expect(screen.getByRole('switch', { name: /Ndiq ciklin/ })).not.toBeChecked())
    expect(screen.queryByRole('button', { name: 'Shto datat' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fshi gjithë historinë' })).toBeNull()
  })

  it('"Fshi gjithë historinë" kërkon konfirmim, fshin ciklet dhe e fik çelësin', async () => {
    const user = userEvent.setup()
    await setCycleTracking(data.store, true)
    await startCycle(data.store, '2026-11-01')
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Fshi gjithë historinë' }))
    expect(await screen.findByRole('dialog', { name: 'Të fshihet gjithë historia?' })).toBeInTheDocument()
    expect(await cycles(data.store)).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Fshi gjithçka' }))
    await waitFor(async () => expect(await cycles(data.store)).toEqual([]))
    expect(await cycleTracking(data.store)).toBe(false)
  })

  it('anglisht', async () => {
    language.set('en')
    await setCycleTracking(data.store, true)
    await renderPage()
    expect(await screen.findByRole('button', { name: 'Started today' })).toBeInTheDocument()
    expect(screen.getByText(/never reaches friends/)).toBeInTheDocument()
  })
})

describe('rreshti te Cilësimet', () => {
  it('del për gjininë Grua ose kur cikli është i ndezur, përndryshe jo', async () => {
    const { CycleRow } = await import('./settings-cycle')
    const router = createMemoryRouter([{ path: '/', element: <CycleRow /> }])
    render(<RouterProvider router={router} />)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('link', { name: /^Cikli/ })).toBeNull()
    const { settingsRow } = await import('@/data/settings-row')
    await data.store.put('user_settings', { id: (await settingsRow(data.store))!.id, sex: 'female' })
    expect(await screen.findByRole('link', { name: 'Cikli, I fikur' })).toBeInTheDocument()
    await setCycleTracking(data.store, true)
    expect(await screen.findByRole('link', { name: 'Cikli, I ndezur' })).toBeInTheDocument()
  })
})
