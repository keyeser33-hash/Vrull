import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'

// Cilësimet › Admin › Sugjerimet (V117): lista më të rejat të parat, "Shëno si të lexuar".
const data = vi.hoisted(() => ({
  list: vi.fn(async (): Promise<unknown[]> => []),
  markRead: vi.fn(async (_id: string, _at: string) => {}),
}))
vi.mock('@/data/app-data', () => ({ feedbackRemote: { send: vi.fn(), list: data.list, markRead: data.markRead } }))

const row = (id: string, createdAt: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'idea',
  body: `Tekst ${id}`,
  app_version: '0.41.0',
  diagnostics: { sync: { status: 'ok', at: '2026-12-07T08:00:00Z' } },
  created_at: createdAt,
  read_at: null,
  ...extra,
})

async function renderPage() {
  const { AdminFeedbackPage } = await import('./admin-feedback')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet/admin', element: <h1>Admini</h1> },
      { path: '/cilesimet/admin/sugjerimet', element: <AdminFeedbackPage /> },
    ],
    { initialEntries: ['/cilesimet/admin', '/cilesimet/admin/sugjerimet'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
}

describe('sugjerimet te Admini', () => {
  beforeEach(() => {
    data.list.mockReset()
    data.markRead.mockReset()
    data.markRead.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  })
  afterEach(() => language.set('sq'))

  it('më të rejat të parat, me llojin, versionin dhe sinkronizimin; "Shëno si të lexuar" e shënon', async () => {
    data.list.mockResolvedValue([row('a', '2026-12-05T10:00:00Z'), row('b', '2026-12-07T10:00:00Z', { kind: 'problem', app_version: '0.41.1' })])
    const user = userEvent.setup()
    await renderPage()
    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Problem')
    expect(items[0]).toHaveTextContent('Tekst b')
    expect(items[0]).toHaveTextContent('Versioni 0.41.1')
    expect(items[0]).toHaveTextContent('Sinkronizimi: në rregull')
    expect(items[1]).toHaveTextContent('Tekst a')
    await user.click(within(items[0]).getByRole('button', { name: /^Shëno si të lexuar/ }))
    expect(data.markRead).toHaveBeenCalledWith('b', expect.any(String))
    expect(await within(screen.getAllByRole('listitem')[0]).findByText('Lexuar')).toBeInTheDocument()
    expect(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: /^Shëno si të lexuar/ })).toBeInTheDocument()
  })

  it('pa sugjerime thuhet me fjalë; pa internet nuk lexohet asgjë', async () => {
    data.list.mockResolvedValue([])
    await renderPage()
    expect(await screen.findByText('Asnjë sugjerim ende.')).toBeInTheDocument()
  })

  it('pa internet: mesazhi, pa thirrur serverin', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    await renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Sugjerimet lexohen vetëm me internet.')
    expect(data.list).not.toHaveBeenCalled()
  })

  it('një gabim te "lexuar" thuhet dhe rreshti mbetet pa lexuar', async () => {
    data.list.mockResolvedValue([row('a', '2026-12-05T10:00:00Z')])
    data.markRead.mockRejectedValue(new Error('500'))
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: /^Shëno si të lexuar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nuk u shënua')
    expect(screen.getByRole('button', { name: /^Shëno si të lexuar/ })).toBeInTheDocument()
  })

  it('vetëm admini: gabimi 42501 thotë "Vetëm admini"', async () => {
    data.list.mockRejectedValue(new Error('42501'))
    await renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vetëm admini i lexon sugjerimet.')
  })

  it('në anglisht', async () => {
    language.set('en')
    data.list.mockResolvedValue([row('a', '2026-12-05T10:00:00Z', { kind: 'problem' })])
    await renderPage()
    const item = await screen.findByRole('listitem')
    expect(item).toHaveTextContent('Problem')
    expect(item).toHaveTextContent('Version 0.41.0')
    expect(item).toHaveTextContent('Sync: fine')
    expect(screen.getByRole('heading', { level: 1, name: 'Feedback' })).toBeInTheDocument()
    await userEvent.setup().click(within(item).getByRole('button', { name: /^Mark as read/ }))
    expect(data.markRead).toHaveBeenCalledWith('a', expect.any(String))
    expect(await within(screen.getByRole('listitem')).findByText('Read')).toBeInTheDocument()
  })
})
