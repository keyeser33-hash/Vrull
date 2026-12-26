import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { serverDown } from '@/data/server-state'
import { language } from '@/i18n/language'

// Cilësimet › Ndihmë dhe sugjerime (V117): pyetjet që hapen dhe fleta e dërgimit.
const data = vi.hoisted(() => ({
  send: vi.fn(async (_entry: unknown) => {}),
  sync: { syncing: false, last: { status: 'ok', at: '2026-12-07T08:00:00Z', pushed: 0, pulled: 0, rejected: 0 } } as { syncing: boolean; last?: unknown },
}))
vi.mock('@/data/app-data', () => ({
  feedbackRemote: { send: data.send, list: vi.fn(), markRead: vi.fn() },
  useSyncStatus: () => data.sync,
}))

async function renderPage() {
  const { HelpPage } = await import('./settings-help')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <h1>Cilësimet</h1> },
      { path: '/cilesimet/ndihme', element: <HelpPage /> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/ndihme'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const online = (value: boolean) => act(() => {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true })
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
})

describe('ndihmë dhe sugjerime', () => {
  beforeEach(() => {
    data.send.mockReset()
    data.send.mockResolvedValue(undefined)
    window.localStorage.clear()
    act(() => serverDown.set(false))
    online(true)
  })
  afterEach(() => language.set('sq'))

  it('tetë pyetje; një hapet dhe tregon përgjigjen, tjetra e mbyll', async () => {
    const user = userEvent.setup()
    await renderPage()
    const faq = screen.getByRole('region', { name: 'Pyetjet e shpeshta' })
    const questions = within(faq).getAllByRole('button')
    expect(questions).toHaveLength(8)
    expect(questions[0]).toHaveAttribute('aria-expanded', 'false')
    await user.click(questions[0])
    expect(questions[0]).toHaveAttribute('aria-expanded', 'true')
    // V225d: shigjeta poshtë hap në vend (dhe kthehet lart kur është hapur), jo shigjeta e një faqeje.
    const arrow = (button: HTMLElement) => button.querySelector('svg')!
    const down = render(<Icon name="poshte" />).container.querySelector('svg')!.innerHTML
    expect(arrow(questions[0]).innerHTML).toBe(down)
    expect(arrow(questions[0])).toHaveClass('rotate-180')
    expect(arrow(questions[1])).not.toHaveClass('rotate-180')
    expect(within(faq).getByText(/app-i punon edhe pa internet/)).toBeInTheDocument()
    await user.click(questions[1])
    expect(questions[0]).toHaveAttribute('aria-expanded', 'false')
    expect(within(faq).queryByText(/app-i punon edhe pa internet/)).toBeNull()
    expect(within(faq).getByText(/Eksporto të dhënat/)).toBeInTheDocument()
  })

  it('dërgimi: lloji, teksti 10+ shenja; versioni dhe sinkronizimi shtohen vetë; pastaj "Faleminderit"', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Dërgo një sugjerim ose problem/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Dërgo një sugjerim ose problem' })
    const submit = within(sheet).getByRole('button', { name: 'Dërgo' })
    expect(submit).toBeDisabled()
    await user.click(within(sheet).getByRole('button', { name: 'Problem' }))
    await user.type(within(sheet).getByRole('textbox'), 'shkurt')
    expect(submit).toBeDisabled()
    await user.type(within(sheet).getByRole('textbox'), ' por tani mjafton')
    expect(submit).toBeEnabled()
    await user.click(submit)
    expect(data.send).toHaveBeenCalledWith({
      kind: 'problem',
      body: 'shkurt por tani mjafton',
      app_version: expect.any(String),
      diagnostics: { sync: { status: 'ok', at: '2026-12-07T08:00:00Z' } },
    })
    expect(await screen.findByRole('dialog', { name: 'Faleminderit' })).toHaveTextContent('Sugjerimi u dërgua.')
  })

  it('pa internet butoni është i çaktivizuar dhe thotë "Duhet internet"', async () => {
    const user = userEvent.setup()
    online(false)
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Dërgo një sugjerim ose problem/ }))
    const sheet = await screen.findByRole('dialog')
    await user.type(within(sheet).getByRole('textbox'), 'Një ide e mirë për ekranin')
    const submit = within(sheet).getByRole('button', { name: 'Duhet internet' })
    expect(submit).toBeDisabled()
    expect(data.send).not.toHaveBeenCalled()
  })

  it('gabimi i serverit thuhet dhe teksti mbetet', async () => {
    const user = userEvent.setup()
    data.send.mockRejectedValue(new Error('500'))
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Dërgo një sugjerim ose problem/ }))
    const sheet = await screen.findByRole('dialog')
    await user.type(within(sheet).getByRole('textbox'), 'Një ide e mirë për ekranin')
    await user.click(within(sheet).getByRole('button', { name: 'Dërgo' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Nuk u dërgua. Provo përsëri.')
    expect(within(sheet).getByRole('textbox')).toHaveValue('Një ide e mirë për ekranin')
  })

  const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: /^(Dërgo një sugjerim|Send a suggestion)/ }))
    return screen.findByRole('dialog')
  }
  const closeSheet = async (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) => {
    await user.click(within(sheet).getAllByRole('button', { name: /^(Mbyll|Close)$/ })[0])
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }

  it('teksti dhe lloji mbeten pas mbylljes së fletës; pasi dërgohet, fusha del bosh (V225i)', async () => {
    const user = userEvent.setup()
    await renderPage()
    let sheet = await openSheet(user)
    await user.click(within(sheet).getByRole('button', { name: 'Problem' }))
    await user.type(within(sheet).getByRole('textbox'), 'Ora e pushimit ngec te seti i tretë')
    await closeSheet(user, sheet)
    sheet = await openSheet(user)
    expect(within(sheet).getByRole('textbox')).toHaveValue('Ora e pushimit ngec te seti i tretë')
    expect(within(sheet).getByRole('button', { name: 'Problem' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: 'Dërgo' }))
    const thanks = await screen.findByRole('dialog', { name: 'Faleminderit' })
    await closeSheet(user, thanks)
    sheet = await openSheet(user)
    expect(within(sheet).getByRole('textbox')).toHaveValue('')
  })

  it('serveri që nuk përgjigjet thuhet para dhe pas prekjes, me tekstin e ruajtur; edhe në anglisht (V225i)', async () => {
    const user = userEvent.setup()
    data.send.mockRejectedValue(new Error('unreachable'))
    await renderPage()
    const sheet = await openSheet(user)
    await user.type(within(sheet).getByRole('textbox'), 'Një ide e mirë për ekranin')
    await user.click(within(sheet).getByRole('button', { name: 'Dërgo' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Serveri nuk përgjigjet tani. Provo përsëri më vonë; pjesa tjetër punon në telefon. Teksti yt u ruajt në telefon.')
    await closeSheet(user, sheet)
    act(() => serverDown.set(true))
    const again = await openSheet(user)
    expect(within(again).getByRole('status')).toHaveTextContent('Serveri nuk përgjigjet tani.')
    expect(within(again).getByRole('textbox')).toHaveValue('Një ide e mirë për ekranin')
    act(() => language.set('en'))
    expect(within(again).getByRole('status')).toHaveTextContent('The server isn’t answering right now. Try again later; everything else works on your phone. Your text is saved on the phone.')
  })

  it('pa internet fleta thotë që teksti u ruajt në telefon', async () => {
    const user = userEvent.setup()
    online(false)
    await renderPage()
    const sheet = await openSheet(user)
    expect(within(sheet).queryByRole('status')).toBeNull()
    await user.type(within(sheet).getByRole('textbox'), 'Një ide')
    expect(within(sheet).getByRole('status')).toHaveTextContent('Pa internet. Teksti yt u ruajt në telefon.')
  })

  it('në anglisht', async () => {
    const user = userEvent.setup()
    language.set('en')
    await renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Help and feedback' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'What can my friends see?' }))
    expect(screen.getByText(/never shown/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Send a suggestion or problem/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Send a suggestion or problem' })
    expect(within(sheet).getByRole('button', { name: 'Idea' })).toHaveAttribute('aria-pressed', 'true')
    await user.type(within(sheet).getByRole('textbox'), 'A good idea for the screen')
    await user.click(within(sheet).getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('dialog', { name: 'Thank you' })).toBeInTheDocument()
  })
})
