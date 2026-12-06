import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'
import { createFakeWatch, type FakeWatch } from '@/watch/fake-plugin'

// Cilësimet › Ora (V132): gjendja, versioni i orës kundrejt telefonit, "Provo në orë", hapat e instalimit, web, rreshti te
// Cilësimet dhe seksioni i Privatësisë. Plugin-i native zëvendësohet me atë të rremë; null = web.

const watch = vi.hoisted(() => ({ plugin: null as FakeWatch | null }))
vi.mock('@/watch/native', () => ({ watchPlugin: () => watch.plugin }))

async function renderPage() {
  const { WatchPage, WatchRow } = await import('./settings-watch')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <WatchRow /> },
      { path: '/cilesimet/ora', element: <WatchPage /> },
      { path: '/cilesimet/privatesia', element: <h1>Privatësia</h1> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/ora'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(() => {
  act(() => language.set('sq'))
  watch.plugin = null
})

describe('Cilësimet › Ora', () => {
  it('e lidhur me versionin më të vjetër: thotë të instalosh të riun; "Provo në orë" dërgon dridhjen', async () => {
    const user = userEvent.setup()
    watch.plugin = createFakeWatch({ state: 'connected', watchVersion: '0.1.0' })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'E lidhur' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(`Ora ka 0.1.0, telefoni ${__APP_VERSION__}: instalo versionin e ri në orë`)
    // Prushi vetëm te "Provo në orë".
    expect(screen.getAllByRole('button').filter((button) => button.className.includes('bg-ember'))).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Provo në orë' }))
    expect(watch.plugin.state.pings).toBe(1)
    expect(await screen.findByText('Dridhja u dërgua. Kontrollo orën.')).toBeInTheDocument()
  })

  it('"Provo në orë" që dështon tregon pse', async () => {
    const user = userEvent.setup()
    watch.plugin = createFakeWatch({ state: 'connected', watchVersion: __APP_VERSION__ })
    await renderPage()
    expect(await screen.findByText(`Ora dhe telefoni kanë të njëjtin version: ${__APP_VERSION__}`)).toBeInTheDocument()
    watch.plugin.state.state = 'no_watch'
    await user.click(screen.getByRole('button', { name: 'Provo në orë' }))
    expect(await screen.findByText('Ora nuk u arrit. Hap app-in e Vrullit në orë dhe provo përsëri.')).toBeInTheDocument()
  })

  it.each([
    ['no_app', 'Pa app në orë'],
    ['no_watch', 'Pa orë'],
    ['unsupported', 'Vetëm në telefon'],
  ] as const)('gjendja %s: pa "Provo në orë"', async (state, title) => {
    watch.plugin = createFakeWatch({ state, watchVersion: null })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: title })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Provo në orë' })).toBeNull()
  })

  it('në web: "Vetëm në telefon", pa gabim', async () => {
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Vetëm në telefon' })).toBeInTheDocument()
  })

  it('plugin-i që prishet nuk rrëzon faqen: "Vetëm në telefon"', async () => {
    watch.plugin = createFakeWatch({ failing: true })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Vetëm në telefon' })).toBeInTheDocument()
  })

  it('hapat e instalimit dhe lidhja te Release-t', async () => {
    watch.plugin = createFakeWatch({ state: 'no_app', watchVersion: null })
    await renderPage()
    const install = await screen.findByRole('region', { name: 'Instalimi në orë' })
    expect(install).toHaveTextContent(`adb install TrainingHub-wear-${__APP_VERSION__}.apk`)
    expect(install).toHaveTextContent('adb pair')
    expect(install).toHaveTextContent('Korrigjimi pa tel')
    expect(screen.getByRole('link', { name: 'Hap faqen e Release-ve' })).toHaveAttribute('href', 'https://github.com/keyeser33-hash/Vrull/releases')
  })

  it('në anglisht: tekstet e faqes', async () => {
    act(() => language.set('en'))
    watch.plugin = createFakeWatch({ state: 'connected', watchVersion: '0.1.0' })
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Connected' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(`The watch has 0.1.0, the phone ${__APP_VERSION__}: install the new version on the watch`)
    expect(screen.getByRole('button', { name: 'Test on the watch' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the Releases page' })).toBeInTheDocument()
  })

  it('rreshti te Cilësimet tregon gjendjen si vlerë', async () => {
    watch.plugin = createFakeWatch({ state: 'no_app', watchVersion: null })
    const router = await renderPage()
    await act(() => router.navigate('/cilesimet'))
    const row = await screen.findByRole('link', { name: 'Ora, Pa app në orë' })
    expect(row).toHaveAttribute('href', '/cilesimet/ora')
  })
})
