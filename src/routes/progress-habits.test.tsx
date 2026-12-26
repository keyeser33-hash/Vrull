import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Progresi › Zakonet (V122): rreshti, faqja me vargun dhe javën, shtimi me shembuj, ndryshimi, heqja dhe kufiri 6.
// Sot është e mërkura 9 dhjetor 2026, 10:00 (wake 07:00: dita e ushqimit 2026-12-09).
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: new Date(2026, 11, 9, 10, 0) }))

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
const PROFILE = { weightKg: 80, trainingDays: [1, 3, 5], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }

async function setup() {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.clock = new Date(2026, 10, 25, 9, 0)
  data.store = createLocalStore(createDatabase(`habits-page-${crypto.randomUUID()}`), { userId: () => USER, now: () => data.clock })
  const { completeOnboarding } = await import('@/data/profile')
  await completeOnboarding(data.store, PROFILE, () => data.clock)
  data.clock = new Date(2026, 11, 9, 10, 0)
}

async function renderAt(path: string) {
  const { HabitsPage, HabitsRow } = await import('./progress-habits')
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <HabitsRow /> },
      { path: '/progresi/zakonet', element: <HabitsPage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

async function seed() {
  const { addHabit, setHabitDone } = await import('@/data/habits')
  const id = (await addHabit(data.store, { name: 'Pa sheqer', days: [1, 2, 3, 4, 5, 6, 7] }))!
  for (const date of ['2026-12-06', '2026-12-07', '2026-12-08']) await setHabitDone(data.store, id, date, true)
  return id
}

describe('zakonet te Progresi', () => {
  afterEach(async () => {
    cleanup()
    await act(() => language.set('sq'))
  })

  it('pa asnjë zakon nuk del udhëzimi për rrathët (V222e)', async () => {
    await setup()
    await renderAt('/progresi/zakonet')
    expect(await screen.findByRole('button', { name: 'Shto zakon' })).toBeInTheDocument()
    expect(screen.queryByText(/^Rrethin e sotëm/)).toBeNull()
  })

  it('rreshti pa zakone thotë "Shto zakonin e parë", me zakone numrin dhe vargun', async () => {
    await setup()
    const first = await renderAt('/progresi')
    expect(await screen.findByRole('link', { name: /Shto zakonin e parë/ })).toHaveAttribute('href', '/progresi/zakonet')
    first.dispose()
    cleanup()
    await seed()
    await renderAt('/progresi')
    expect(await screen.findByText('1 zakon · 3 ditë rresht')).toBeInTheDocument()
  })

  it('faqja bosh: shembull me një prekje shton zakonin çdo ditë', async () => {
    const user = userEvent.setup()
    await setup()
    await renderAt('/progresi/zakonet')
    await user.click(await screen.findByRole('button', { name: 'Shtrirje 10 min' }))
    // Shembulli zhduket kur zakoni ruhet; pa këtë pritje `findByText` mund të gjejë butonin që po hiqet.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Shtrirje 10 min' })).toBeNull())
    expect(await screen.findByText('Shtrirje 10 min')).toBeInTheDocument()
    const { activeHabits } = await import('@/data/habits')
    expect((await activeHabits(data.store))[0]).toMatchObject({ name: 'Shtrirje 10 min', days: [1, 2, 3, 4, 5, 6, 7] })
  })

  it('faqja: varg, javë me 7 pika; ndryshon emrin dhe heq zakonin', async () => {
    const user = userEvent.setup()
    await setup()
    await seed()
    await renderAt('/progresi/zakonet')
    const card = await screen.findByRole('listitem', { name: 'Pa sheqer' })
    expect(card).toHaveTextContent('3 ditë rresht')
    // Pesë rrathë figura (njëri i kryer: e hëna), dje dhe sot butona.
    expect(within(card).getAllByRole('img', { name: /e kryer|në vijim|e humbur/ })).toHaveLength(5)
    expect(within(card).getByRole('button', { name: 'E martë, 8 dhjetor: e bërë' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(card).getByRole('button', { name: 'E mërkurë, 9 dhjetor: e pabërë' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(within(card).getByRole('button', { name: /^Pa sheqer/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho zakonin' })
    const name = within(sheet).getByRole('textbox', { name: 'Emri' })
    await user.clear(name)
    await user.type(name, 'Pa sheqer shtesë')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(await screen.findByRole('button', { name: /Pa sheqer shtesë/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Pa sheqer shtesë/ }))
    const edit = await screen.findByRole('dialog', { name: 'Ndrysho zakonin' })
    await user.click(within(edit).getByRole('button', { name: 'Hiq zakonin' }))
    await user.click(within(edit).getByRole('button', { name: 'Po, hiq zakonin' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Pa sheqer shtesë/ })).toBeNull())
    expect(await data.store.all('habit_logs')).toHaveLength(3)
  })

  it('rrathët e sotëm dhe të djeshëm shënojnë ditën; vargu ndryshon menjëherë (V222)', async () => {
    const user = userEvent.setup()
    await setup()
    await seed()
    await renderAt('/progresi/zakonet')
    const card = await screen.findByRole('listitem', { name: 'Pa sheqer' })
    await user.click(within(card).getByRole('button', { name: 'E mërkurë, 9 dhjetor: e pabërë' }))
    expect(await within(card).findByText('4 ditë rresht')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'E martë, 8 dhjetor: e bërë' }))
    expect(await within(card).findByText('1 ditë rresht')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    // Me një ditë të shënuar rreshti shpjegues nuk del.
    expect(screen.queryByText(/Rrethin e sotëm/)).toBeNull()
  })

  it('të hënën e diela e djeshme preket; dita jashtë planit jo; gjendja e parë shpjegon', async () => {
    const user = userEvent.setup()
    await setup()
    data.clock = new Date(2026, 11, 14, 10, 0)
    const { addHabit, habitLogsBetween } = await import('@/data/habits')
    await addHabit(data.store, { name: 'Ecje', days: [7] })
    await renderAt('/progresi/zakonet')
    expect(await screen.findByText('Rrethin e sotëm ose të djeshëm e prek për ta shënuar.')).toBeInTheDocument()
    const card = screen.getByRole('listitem', { name: 'Ecje' })
    // E hëna (sot) është jashtë planit: vetëm e diela është buton, bashkë me emrin.
    expect(within(card).getAllByRole('button')).toHaveLength(2)
    await user.click(within(card).getByRole('button', { name: 'E diel, 13 dhjetor: e pabërë' }))
    expect(await within(card).findByRole('button', { name: 'E diel, 13 dhjetor: e bërë' })).toBeInTheDocument()
    expect(await habitLogsBetween(data.store, '2026-12-13', '2026-12-13')).toMatchObject([{ done: true }])
  })

  it('emri bosh dhe pa ditë nuk ruhet; me 6 zakone "Shto zakon" është i çaktivizuar', async () => {
    const user = userEvent.setup()
    await setup()
    const { addHabit } = await import('@/data/habits')
    for (let index = 0; index < 6; index++) await addHabit(data.store, { name: `Zakoni ${index}`, days: [1] })
    await renderAt('/progresi/zakonet')
    expect(await screen.findByRole('button', { name: 'Shto zakon' })).toBeDisabled()
    expect(screen.getByText('Mund të kesh deri në 6 zakone.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Zakoni 0/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndrysho zakonin' })
    await user.clear(within(sheet).getByRole('textbox', { name: 'Emri' }))
    expect(within(sheet).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
  })

  it('fleta e re pa emër nuk e tregon gabimin në të kuqe; del pasi shkruhet dhe fshihet emri', async () => {
    const user = userEvent.setup()
    await setup()
    await seed()
    await renderAt('/progresi/zakonet')
    await user.click(await screen.findByRole('button', { name: 'Shto zakon' }))
    const sheet = await screen.findByRole('dialog', { name: 'Shto zakon' })
    expect(within(sheet).queryByText(/Emri nga 1 në 40 shenja/)).toBeNull()
    const name = within(sheet).getByRole('textbox', { name: 'Emri' })
    expect(name).toHaveAttribute('maxLength', '40')
    await user.type(name, 'A')
    await user.clear(name)
    expect(within(sheet).getByText('Emri nga 1 në 40 shenja dhe të paktën një ditë.')).toBeInTheDocument()
  })

  it('fleta mbetet e hapur kur zakoni nuk shtohet (kufiri 6)', async () => {
    const user = userEvent.setup()
    await setup()
    const { addHabit } = await import('@/data/habits')
    for (let index = 0; index < 6; index++) await addHabit(data.store, { name: `Zakoni ${index}`, days: [1] })
    const { HabitSheet } = await import('./habit-sheets')
    const onClose = vi.fn()
    // `count` i vjetruar: fleta mendon se ka vend, por baza ka 6 aktivë.
    render(
      <RouterProvider router={createMemoryRouter([{ path: '/', element: <HabitSheet habit={null} count={0} onClose={onClose} /> }])} />,
    )
    const sheet = await screen.findByRole('dialog', { name: 'Shto zakon' })
    await user.type(within(sheet).getByRole('textbox', { name: 'Emri' }), 'I shtati')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(await within(sheet).findByText('Mund të kesh deri në 6 zakone.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Shto zakon' })).toBeInTheDocument()
  })

  it('dy prekje të shpejta te një shembull shtojnë vetëm një zakon', async () => {
    const user = userEvent.setup()
    await setup()
    await renderAt('/progresi/zakonet')
    await user.dblClick(await screen.findByRole('button', { name: 'Shtrirje 10 min' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Shtrirje 10 min' })).toBeNull())
    const { activeHabits } = await import('@/data/habits')
    expect((await activeHabits(data.store)).map((habit) => habit.name)).toEqual(['Shtrirje 10 min'])
  })

  it('anglisht: titulli, rreshti dhe shembujt', async () => {
    await setup()
    await act(() => language.set('en'))
    await renderAt('/progresi/zakonet')
    expect(await screen.findByRole('button', { name: '10,000 steps' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add habit' })).toBeInTheDocument()
  })
})
