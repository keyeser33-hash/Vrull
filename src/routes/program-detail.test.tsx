import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Programet me filtra, faqja e programit dhe fleta "Ndërro programin" (V103) me store të vërtetë.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  const store = createLocalStore(createDatabase(`program-detail-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 10, 15, 12) })
  data.store = store
  return { store, useLocalQuery: useLocalQueryFor(store) }
})

async function renderAt(path: string) {
  const { ProgramsPage } = await import('./program-editor')
  const { ProgramDetailPage } = await import('./program-detail')
  const { ProgramPage } = await import('./program')
  const router = createMemoryRouter(
    [
      { path: '/programi', element: <ProgramPage /> },
      { path: '/programet', element: <ProgramsPage /> },
      { path: '/programet/:templateId', element: <ProgramDetailPage /> },
      { path: '/cilesimet', element: <p>Cilësimet</p> },
    ],
    { initialEntries: path.split('|') },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('programet me filtra dhe faqja e programit', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  afterEach(() => {
    language.set('sq')
    cleanup()
  })

  it('filtrat dhe numri; "Hiq filtrat" kur s\'ka asnjë; adresa ruan filtrat', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programet')
    const region = await screen.findByRole('region', { name: 'Palestër' })
    expect(within(region).getByText('9 programe')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pa nivelin|Që të dalë/ })).toHaveAttribute('href', '/cilesimet')

    await user.click(screen.getByRole('button', { name: 'Fillestar' }))
    expect(await screen.findByRole('region', { name: 'Fillestar · palestër' })).toHaveTextContent('2 programe')
    expect(router.state.location.search).toContain('niveli=beginner')
    await user.click(screen.getByRole('button', { name: 'Shtëpi' }))
    expect(await screen.findByRole('region', { name: 'Fillestar · shtëpi' })).toHaveTextContent('1 program')
    await user.click(screen.getByRole('button', { name: '6' }))
    expect(await screen.findByText('Asnjë program me këto filtra')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hiq filtrat' }))
    expect(await screen.findByRole('region', { name: 'Shtëpi' })).toHaveTextContent('1 program')
    // Filtrat nuk shtojnë hyrje te historia: një mbrapa del nga faqja.
    expect(router.state.historyAction).toBe('REPLACE')
  })

  it('"Për ty" sipas profilit; filtrat nisin nga niveli dhe vendi i profilit', async () => {
    const { saveTrainingProfile, recommendationFor } = await import('@/data/training-profile')
    await saveTrainingProfile(data.store, { level: 'beginner', goal: 'mass', place: 'gym' })
    const recommended = (await recommendationFor(data.store))!.id
    await renderAt('/programet')
    const region = await screen.findByRole('region', { name: 'Fillestar · palestër' })
    expect(within(region).getByText('2 programe')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Që të dalë/ })).not.toBeInTheDocument()
    const forYou = within(region).getAllByText('Për ty')
    expect(forYou).toHaveLength(1)
    expect(forYou[0].closest('a')).toHaveAttribute('href', `/programet/${recommended}`)
  })

  it('faqja e Full body me theks te këmbët dhe vithet, shqip dhe anglisht', async () => {
    await renderAt('/programet/full_body_glutes_3')
    expect(await screen.findByRole('heading', { level: 1, name: 'Full body me theks te këmbët dhe vithet' })).toBeInTheDocument()
    expect(screen.getByText('Fillestar · 8 javë')).toBeInTheDocument()
    expect(screen.getByText('3 ditë në javë')).toBeInTheDocument()
    expect(screen.getByText('Palestër')).toBeInTheDocument()
    expect(screen.getByText(/^Për kë nis me pesha dhe do forcë e formë/)).toBeInTheDocument()
    const how = screen.getByRole('region', { name: 'Si ecën' })
    expect(within(how).getAllByRole('listitem')).toHaveLength(2)
    expect(how).toHaveTextContent('· 4 javë')
    const week = screen.getByRole('region', { name: 'Java tipike' })
    expect(within(week).getAllByRole('listitem')).toHaveLength(3)
    expect(week).toHaveTextContent('ushtrime')
    const sets = await screen.findByRole('region', { name: 'Setet në javë' })
    const rows = within(sets).getAllByRole('listitem')
    expect(rows).toHaveLength(6)
    expect(rows.map((row) => row.textContent).join(' ')).toMatch(/Vithet\d+(,\d)? sete/)
    expect(screen.getByText('Historia dhe rekordet e tua mbeten kur ndërron program.')).toBeInTheDocument()

    cleanup()
    language.set('en')
    await renderAt('/programet/full_body_glutes_3')
    expect(await screen.findByText('Beginner · 8 weeks')).toBeInTheDocument()
    await screen.findByRole('region', { name: 'Sets per week' })
    expect(screen.getByText('3 days a week')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Sets per week' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start this programme' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adapt it before starting' })).toBeInTheDocument()
  })

  it('"Si ecën" tregon intervalin e javës së parë dhe të fundit të çdo faze, shqip dhe anglisht (V144)', async () => {
    await renderAt('/programet/shortcut_to_size')
    const how = (await screen.findByRole('heading', { name: /Si ecën/i })).closest('section')!
    expect(within(how).getAllByText('12–15 → 3–5 përsëritje')).toHaveLength(3)
    expect(within(how).getAllByText('12–15 përsëritje')).toHaveLength(1)
    cleanup()
    language.set('en')
    await renderAt('/programet/shortcut_to_size')
    const howEn = (await screen.findByRole('heading', { name: /How it runs/i })).closest('section')!
    expect(within(howEn).getAllByText('12–15 → 3–5 reps')).toHaveLength(3)
  })

  it('shablloni i panjohur: gjendja bosh', async () => {
    await renderAt('/programet/nuk_ekziston')
    expect(await screen.findByText('Ky program nuk gjendet.')).toBeInTheDocument()
  })

  it('ndërrimi nga Shortcut to Size me ditë që ndryshojnë dhe "Ndrysho ditët"; programi i vjetër mbetet te "Të mitë"', async () => {
    const user = userEvent.setup()
    const { daysForTemplate } = await import('@/data/program-start')
    const { programList } = await import('@/data/program-editor')
    const { readProfile } = await import('@/data/profile')
    const router = await renderAt('/programet/full_body_glutes_3')
    const start = await screen.findByRole('button', { name: 'Fillo këtë program' })
    await waitFor(() => expect(start).toBeEnabled())
    await user.click(start)
    const sheet = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(sheet).toHaveTextContent('Shortcut to Size ndalon te Java 0.')
    expect(sheet).toHaveTextContent('Seancat, rekordet dhe arritjet')
    expect(sheet).toHaveTextContent('e1RM e çdo ushtrimi')
    expect(sheet).toHaveTextContent('Ushqimi, objektivat dhe matjet')
    const proposed = daysForTemplate('full_body_glutes_3', [1, 2, 4, 5])
    expect(proposed).toHaveLength(3)
    expect(within(sheet).getByText(/^Ditët e stërvitjes bëhen 3:/)).toBeInTheDocument()
    expect(within(sheet).getByText('Rikujtuesit e stërvitjes ndjekin ditët e reja')).toBeInTheDocument()

    await user.click(within(sheet).getByRole('button', { name: 'Ndrysho ditët' }))
    const picker = await screen.findByRole('dialog', { name: 'Ditët e stërvitjes' })
    const target = [2, 3, 6]
    const names = ['E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë', 'E diel']
    for (const [index, name] of names.entries()) {
      const button = within(picker).getByRole('button', { name })
      if ((button.getAttribute('aria-pressed') === 'true') !== target.includes(index + 1)) await user.click(button)
    }
    // Fleta e parë është e vjetër: pa një fletë të re te përmbledhja, roja e saj do të kishte skaduar.
    await new Promise((resolve) => setTimeout(resolve, 520))
    await user.click(within(picker).getByRole('button', { name: 'Gati' }))
    const back = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(back).toHaveTextContent('Ditët e stërvitjes bëhen 3: e martë, e mërkurë, e shtunë')
    // Edhe kalimi nga "Gati" te përmbledhja është fletë e re: prekja e dytë mbi "Anulo" s'e mbyll.
    await user.click(within(back).getByRole('button', { name: 'Anulo' }))
    expect(screen.getByRole('dialog', { name: 'Ndërro programin?' })).toBeInTheDocument()
    // Fleta nuk e merr prekjen e dytë të një prekjeje të dyfishtë (V215): prova pret sa një njeri.
    await new Promise((resolve) => setTimeout(resolve, 520))
    await user.click(within(back).getByRole('button', { name: 'Ndërro programin' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/programi'))
    expect((await readProfile(data.store)).trainingDays).toEqual(target)
    const programs = await programList(data.store)
    const old = programs.find((program) => program.name === 'Shortcut to Size')!
    expect(old.active).toBe(false)
    expect(old.pointer).not.toBeNull()
    expect(programs.find((program) => program.active)).toMatchObject({ template: 'full_body_glutes_3' })

    cleanup()
    await renderAt('/programet')
    const mine = await screen.findByRole('region', { name: 'Të mitë' })
    expect(within(mine).getByRole('link', { name: /Shortcut to Size/ })).toHaveTextContent('Java 0')
    // Programi aktiv është kopje e shabllonit: faqja thotë "Hap programin".
    cleanup()
    await renderAt('/programet/full_body_glutes_3')
    expect(await screen.findByRole('button', { name: 'Hap programin' })).toBeInTheDocument()
    // V144 (14): programi aktiv nuk ofron "Përshtate para nisjes".
    expect(screen.queryByRole('button', { name: /Përshtate/ })).not.toBeInTheDocument()
  })
})
