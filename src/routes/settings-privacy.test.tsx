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
    expect(screen.getByRole('heading', { level: 2, name: 'Çfarë ruhet dhe ku' }).parentElement).toHaveTextContent('pyet GitHub-in, pa të dhënat e tua')
    expect(screen.getByRole('heading', { level: 2, name: 'Çfarë shohin miqtë' }).parentElement).toHaveTextContent('nuk shihen kurrë')
    const ai = screen.getByRole('heading', { level: 2, name: 'Çfarë i dërgohet AI-së dhe kur' }).parentElement as HTMLElement
    for (const what of ['kutia e ushqimit', 'fotoja e ushqimit', 'PDF-ja e programit', 'trajnerit', 'Anthropic']) expect(ai).toHaveTextContent(what)
    // V250b: miqtë shohin numrin e ditëve, dhe çfarë del nga telefoni.
    const friends = screen.getByRole('heading', { level: 2, name: 'Çfarë shohin miqtë' }).parentElement as HTMLElement
    expect(friends).toHaveTextContent('sa ditë këtë javë shënove ushqimin, proteinën dhe ujin, kurrë çfarë ose sa hëngre')
    for (const what of ['deri në 80 të fundit', 'suplementet', 'dy të fundit me peshat']) expect(ai).toHaveTextContent(what)
    expect(screen.getByRole('heading', { level: 2, name: 'Çfarë tjetër del nga telefoni' }).parentElement).toHaveTextContent('Open Food Facts')
    expect(screen.getByRole('heading', { level: 2, name: 'Muzika' }).parentElement).toHaveTextContent('GetSongBPM')
    // Health Connect (V125): çfarë lexohet dhe pse, çfarë shkruhet, ku mbeten të dhënat.
    const health = screen.getByRole('heading', { level: 2, name: 'Health Connect' }).parentElement as HTMLElement
    for (const what of ['hapat (për Sot dhe Progresin)', 'gjumin (për check-in-in e mëngjesit)', 'zemrën në qetësi (për gatishmërinë)', 'shkruan stërvitjet', 'mbeten në telefon', 'nuk i shohin miqtë, AI-ja ose mentori', 'cilësimet e Health Connect'])
      expect(health).toHaveTextContent(what)
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Çfarë ruhet dhe ku',
      'Kopja te telefoni',
      'Çfarë shohin miqtë',
      'Çfarë i dërgohet AI-së dhe kur',
      'Çfarë tjetër del nga telefoni',
      'Health Connect',
      'Reklama dhe ndjekje',
      'Moti dhe qyteti',
      'Ora',
      'Muzika',
      'Të dhënat e tua',
    ])
    // Ora (V131): mostrat e zemrës mbeten në telefon, pa miqtë, AI-në dhe mentorin.
    expect(screen.getByRole('heading', { level: 2, name: 'Ora' }).parentElement).toHaveTextContent('nuk i shohin miqtë, AI-ja ose mentori')
    // Muzika ime (V137): skedarët mbeten në telefon, lista nuk sinkronizohet dhe fshihet me llogarinë.
    const music = screen.getByRole('heading', { level: 2, name: 'Muzika' }).parentElement as HTMLElement
    for (const what of ['mbeten në telefon', 'nuk sinkronizohet me Supabase', 'nuk hyn te eksporti', 'Fshihet bashkë me të dhënat lokale']) expect(music).toHaveTextContent(what)
    // Moti (V127): vetëm koordinatat e qytetit, jo vendndodhja e telefonit.
    expect(screen.getByRole('heading', { level: 2, name: 'Moti dhe qyteti' }).parentElement).toHaveTextContent('Vendndodhja e telefonit nuk lexohet')
    expect(screen.getByRole('heading', { level: 2, name: 'Reklama dhe ndjekje' }).parentElement).toHaveTextContent('Asnjë reklamë dhe asnjë ndjekje')
    const links = screen.getByRole('region', { name: 'Të dhënat e tua' })
    expect(within(links).getByRole('link', { name: /Eksporto të dhënat/ })).toHaveAttribute('href', '/cilesimet/llogaria')
    expect(within(links).getByRole('link', { name: /Fshi llogarinë/ })).toHaveAttribute('href', '/cilesimet/llogaria')
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'What is stored and where' }).parentElement).toHaveTextContent('asks GitHub, without sending your data')
    // Faqja e AI-së e pronarit merr emrin dhe email-in (V250b).
    expect(screen.getByRole('heading', { level: 2, name: 'What is stored and where' }).parentElement).toHaveTextContent('in the app they see your name and email')
    expect(screen.getByRole('heading', { level: 2, name: 'The copy on your phone' }).parentElement).toHaveTextContent('Documents/Vrull')
    expect(screen.getByRole('heading', { level: 2, name: 'What friends see' }).parentElement).toHaveTextContent('never shown')
    expect(screen.getByRole('heading', { level: 2, name: 'What is sent to the AI and when' }).parentElement).toHaveTextContent('Anthropic')
    expect(screen.getByRole('heading', { level: 2, name: 'Health Connect' }).parentElement).toHaveTextContent('stays on your phone')
    expect(screen.getByRole('heading', { level: 2, name: 'Weather and city' }).parentElement).toHaveTextContent('name you type into the city search')
    expect(screen.getByRole('heading', { level: 2, name: 'Weather and city' }).parentElement).toHaveTextContent('never read')
    expect(screen.getByRole('heading', { level: 2, name: 'Watch' }).parentElement).toHaveTextContent('never see them')
    expect(screen.getByRole('heading', { level: 2, name: 'Music' }).parentElement).toHaveTextContent('not synced with Supabase')
    expect(screen.getByRole('link', { name: /Delete account/ })).toHaveAttribute('href', '/cilesimet/llogaria')
  })
})
