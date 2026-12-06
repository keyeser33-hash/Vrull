import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { language } from '@/i18n/language'

// Cilësimet › Privatësia (V118): faqe teksti në dy gjuhë, me lidhjet te eksporti dhe fshirja.
async function renderPage() {
  const { PrivacyPage } = await import('./settings-privacy')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <h1>Cilësimet</h1> },
      { path: '/cilesimet/privatesia', element: <PrivacyPage /> },
      { path: '/cilesimet/llogaria', element: <h1>Llogaria</h1> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/privatesia'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
}

describe('privatësia', () => {
  afterEach(() => language.set('sq'))

  it('thotë ku ruhen të dhënat, çfarë shohin miqtë, çfarë i dërgohet AI-së, pa reklama; lidhjet shkojnë te Llogaria', async () => {
    await renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Privatësia' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Çfarë ruhet dhe ku' }).parentElement).toHaveTextContent(/Supabase.*Frankfurt/)
    expect(screen.getByRole('heading', { level: 2, name: 'Çfarë shohin miqtë' }).parentElement).toHaveTextContent('nuk shihen kurrë')
    const ai = screen.getByRole('heading', { level: 2, name: 'Çfarë i dërgohet AI-së dhe kur' }).parentElement as HTMLElement
    for (const what of ['kutia e ushqimit', 'fotoja e ushqimit', 'PDF-ja e programit', 'trajnerit', 'Anthropic']) expect(ai).toHaveTextContent(what)
    expect(screen.getByRole('heading', { level: 2, name: 'Reklama dhe ndjekje' }).parentElement).toHaveTextContent('Asnjë reklamë dhe asnjë ndjekje')
    const links = screen.getByRole('region', { name: 'Të dhënat e tua' })
    expect(within(links).getByRole('link', { name: /Eksporto të dhënat/ })).toHaveAttribute('href', '/cilesimet/llogaria')
    expect(within(links).getByRole('link', { name: /Fshi llogarinë/ })).toHaveAttribute('href', '/cilesimet/llogaria')
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'What friends see' }).parentElement).toHaveTextContent('never shown')
    expect(screen.getByRole('heading', { level: 2, name: 'What is sent to the AI and when' }).parentElement).toHaveTextContent('Anthropic')
    expect(screen.getByRole('link', { name: /Delete account/ })).toHaveAttribute('href', '/cilesimet/llogaria')
  })
})
