import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ushqimi › Oraret e vakteve (V2-E2-06): zgjimi 08:20, gjumi 01:00, stërvitja 21:00, e hënë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`times-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111' })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

describe('Oraret e vakteve', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T10:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 88, trainingDays: [1, 2, 4, 5], trainingTime: '21:00', wakeTime: '08:20', sleepTime: '01:00' })
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => language.set('sq'))

  async function renderPage() {
    const { MealTimesPage } = await import('./meal-times')
    const router = createMemoryRouter(
      [
        { path: '/ushqimi', element: <p>Ushqimi</p> },
        { path: '/ushqimi/oraret', element: <MealTimesPage /> },
      ],
      { initialEntries: ['/ushqimi', '/ushqimi/oraret'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return router
  }
  const times = () => within(screen.getByRole('list', { name: 'Vaktet' })).getAllByRole('listitem').map((item) => item.textContent)

  it('nëntë vakte me stërvitjen; një më pak heq snack-un e paraditës; ora e drekës lëviz', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByText('9 vakte')).toBeInTheDocument()
    expect(screen.getByText('Pas mesnate: vakti i fundit i përket ditës që mbaron')).toBeInTheDocument()
    expect(screen.getByLabelText('Ora e vaktit Para gjumit')).toHaveValue('00:30')
    await user.click(screen.getByRole('button', { name: 'Një vakt më pak' }))
    expect(screen.getByText('8 vakte')).toBeInTheDocument()
    expect(screen.queryByLabelText('Ora e vaktit Snack paradite')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rikthe Snack paradite' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Ora e vaktit Dreka'), { target: { value: '14:00' } })
    expect(screen.getByText(/E lëvizur nga ti, ishte 14:20/)).toBeInTheDocument()
    expect(times().slice(-3)).toEqual(['20:45Para stërvitjes15 min para stërvitjes, lëviz me të', '22:00Pas stërvitjes15 min pas mbarimit, lëviz me të', '00:30Para gjumit'])

    await user.click(screen.getByRole('button', { name: 'Ruaj oraret' }))
    expect(await screen.findByText('Ushqimi')).toBeInTheDocument()
    const { readSchedule } = await import('@/data/schedule-settings')
    // V208: ora vlen vetëm për ditët e stërvitjes, ku u ndryshua; heqja e vaktit vlen për të dyja.
    expect((await readSchedule(data.store)).plan).toMatchObject({ removed: ['snack_am'], times: {}, byDay: { training: { lunch: '14:00' } }, from: '2026-12-08' })
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderPage()
    // Kreu del edhe gjatë leximit: prit fillimisht pjesën që vjen nga baza.
    expect(await screen.findByRole('radio', { name: 'Training at 21:00' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Meal times' })).toBeInTheDocument()
    expect(screen.getByLabelText('Time of Lunch')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save times' })).toBeEnabled()
  })

  it('ora shfaqet e plotë me 24 orë, jo e prerë dhe jo "AM/PM", në të dyja gjuhët (F1)', async () => {
    await renderPage()
    const lunch = await screen.findByLabelText('Ora e vaktit Dreka')
    expect(lunch.parentElement).toHaveTextContent(/^\d{2}:\d{2}$/)
    expect(lunch.parentElement).toHaveClass('h-touch')
    expect(screen.getByLabelText('Ora e vaktit Para gjumit').parentElement).toHaveTextContent('00:30')
    expect(document.body).not.toHaveTextContent(/[AP]M/)
  })

  it('ora e lëvizur vlen vetëm për llojin e ditës, faqja e thotë, dhe një orë para vaktit të mëparshëm paralajmëron (V208)', async () => {
    const user = userEvent.setup()
    await renderPage()
    const rest = await screen.findByRole('radio', { name: 'Ditë pushimi' })
    await user.click(rest)
    expect(screen.getByText('Orët që ndryshon këtu vlejnë vetëm për ditët e pushimit')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Ora e vaktit Darka'), { target: { value: '11:00' } })
    expect(screen.getByText(/^Bie para vaktit të mëparshëm: .+, \d\d:\d\d$/)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /^Stërvitje në/ }))
    expect(screen.getByText('Orët që ndryshon këtu vlejnë vetëm për ditët e stërvitjes')).toBeInTheDocument()
    expect(screen.queryByText(/^Bie para/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Ora e vaktit Darka')).not.toHaveValue('11:00')
    act(() => language.set('en'))
    await user.click(screen.getByRole('radio', { name: 'Rest day' }))
    expect(screen.getByText('Times you change here apply to rest days only')).toBeInTheDocument()
    expect(screen.getByText(/^Falls before the previous meal: /)).toBeInTheDocument()
  })
})
