import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Ushqimi › Lista e blerjeve (V107): e mërkura 9 dhjetor, stërvitje e hënë, e mërkurë, e premte; plani i Vrullit.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`shopping-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date('2026-12-09T09:00:00') })
  data.store = store
  return { store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})
// Lista e Vrullit nuk ngarkohet te kjo provë: plani i Vrullit s'ka ushqime të saj.
vi.mock('@/catalog/use-catalog', () => ({ useCatalog: () => ({ index: null, complete: false, failed: false }) }))
const share = vi.hoisted(() => vi.fn())
vi.mock('@/lib/share-text', () => ({ shareText: share }))

describe('Lista e blerjeve', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T09:00:00'))
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    const { EMPTY_TARGETS_PROFILE, saveTargetsProfile } = await import('@/data/targets-profile')
    const { savePlanBase } = await import('@/data/plan-base')
    await completeOnboarding(data.store, { weightKg: 62, trainingDays: [1, 3, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-01T08:00:00'))
    await saveTargetsProfile(data.store, { ...EMPTY_TARGETS_PROFILE, sex: 'female', heightCm: 165, activity: 'light', goal: 'lose' }, '2026-12-01')
    await savePlanBase(data.store, 'vrull')
  })
  afterAll(() => vi.useRealTimers())
  afterEach(() => {
    language.set('sq')
    window.localStorage.clear()
    share.mockReset()
  })

  async function renderPage() {
    const { ShoppingListPage } = await import('./shopping-list')
    const router = createMemoryRouter([{ path: '/ushqimi/plani', element: <p>Plani</p> }, { path: '/ushqimi/blerjet', element: <ShoppingListPage /> }], { initialEntries: ['/ushqimi/plani', '/ushqimi/blerjet'], initialIndex: 1 })
    return render(<RouterProvider router={router} />)
  }

  it('grupet sipas dyqanit, nëntitulli dhe shënimi', async () => {
    await renderPage()
    expect(await screen.findByText('7 ditët që vijnë · 3 stërvitje, 4 pushim')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lista e blerjeve' })).toBeInTheDocument()
    for (const title of ['Fruta dhe perime', 'Mish dhe peshk', 'Bulmet dhe vezë', 'Furra', 'Ushqime të thata']) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Të tjera' })).not.toBeInTheDocument()
    const bakery = screen.getByRole('region', { name: 'Furra' })
    expect(within(bakery).getByText('Bukë integrale')).toBeInTheDocument()
    expect(within(bakery).getByText(/bukë · \d+ feta/)).toBeInTheDocument()
    expect(screen.getByText('Sasitë vijnë nga Plani im dhe objektivat e tua; ndryshimi i planit e ndryshon listën. Orizi, fasulet, mishi dhe patatet janë në peshën para gatimit, përveç rreshtave që thonë se pesha është e gatuar.')).toBeInTheDocument()
  })

  it('"E mora" mbetet pas rivizatimit dhe rreshti i marrë zbret në fund të grupit', async () => {
    const user = userEvent.setup()
    const { unmount } = await renderPage()
    const dairy = await screen.findByRole('region', { name: 'Bulmet dhe vezë' })
    const first = within(dairy).getAllByRole('checkbox')[0]
    const name = first.getAttribute('aria-label')!.replace('E mora: ', '')
    await user.click(first)
    const boxes = within(screen.getByRole('region', { name: 'Bulmet dhe vezë' })).getAllByRole('checkbox')
    expect(boxes.at(-1)).toBeChecked()
    expect(boxes.at(-1)).toHaveAccessibleName(`E mora: ${name}`)
    unmount()
    await renderPage()
    expect(await screen.findByRole('checkbox', { name: `E mora: ${name}` })).toBeChecked()
  })

  it('"Ndaj listën" jep tekstin me grupet dhe sasitë, pa "E mora"', async () => {
    const user = userEvent.setup()
    share.mockResolvedValue('shared')
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Ndaj listën' }))
    expect(share).toHaveBeenCalledTimes(1)
    const [title, text] = share.mock.calls[0] as [string, string]
    expect(title).toBe('Lista e blerjeve')
    expect(text).toContain('Lista e blerjeve\n\nFruta dhe perime\n- ')
    expect(text).toMatch(/- Vezë: \d+ vezë/)
    expect(text).toMatch(/- Oriz i bardhë: \d+\sg/)
    expect(text).not.toMatch(/E mora/)
  })

  it('kopjimi në shfletues thotë që lista u kopjua; gabimi thotë që nuk u nda', async () => {
    const user = userEvent.setup()
    share.mockResolvedValueOnce('copied').mockRejectedValueOnce(new Error('x'))
    await renderPage()
    const button = await screen.findByRole('button', { name: 'Ndaj listën' })
    await user.click(button)
    expect(await screen.findByText('Lista u kopjua')).toBeInTheDocument()
    await user.click(button)
    expect(await screen.findByText('Lista nuk u nda. Provo përsëri.')).toBeInTheDocument()
  })

  it('anglishtja: grupet, sasitë dhe teksti i ndarjes', async () => {
    const user = userEvent.setup()
    language.set('en')
    share.mockResolvedValue('shared')
    await renderPage()
    expect(await screen.findByText('Next 7 days · 3 training, 4 rest')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Shopping list' })).toBeInTheDocument()
    for (const title of ['Fruit and vegetables', 'Meat and fish', 'Dairy and eggs', 'Bakery', 'Dry goods']) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText(/loaf · \d+ slices/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Share list' }))
    const text = (share.mock.calls[0] as [string, string])[1]
    expect(text).toMatch(/- Egg, whole|- Egg: \d+ eggs/i)
    expect(text).toContain('Bakery\n- ')
  })

  it('gjendja bosh kur plani s’ka artikuj', async () => {
    const { shoppingData } = await import('@/data/shopping')
    const spy = vi.spyOn(await import('@/data/shopping'), 'shoppingData')
    spy.mockResolvedValue({ ...(await shoppingData(data.store)), lines: [] })
    await renderPage()
    expect(await screen.findByText('Plani nuk ka ushqime')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ndaj listën' })).not.toBeInTheDocument()
    spy.mockRestore()
  })
})
