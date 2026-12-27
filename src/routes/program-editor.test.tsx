import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Ndërtuesi i programeve (V2-E1-10) me store të vërtetë: Programet, struktura, dita me tërheqje dhe
// sloti me nivelet, si te bordet "Programet", "Ndërto", "Dita" dhe "Sloti".
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  const store = createLocalStore(createDatabase(`editor-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 10, 15, 12) })
  data.store = store
  return { store, useLocalQuery: useLocalQueryFor(store) }
})

async function renderAt(path: string) {
  const { DayEditorPage, ProgramEditorPage, ProgramsPage } = await import('./program-editor')
  const { SlotEditorPage } = await import('./slot-editor')
  const { ProgramDetailPage } = await import('./program-detail')
  const { ProgramPage } = await import('./program')
  const router = createMemoryRouter(
    [
      { path: '/programi', element: <ProgramPage /> },
      { path: '/programet', element: <ProgramsPage /> },
      { path: '/programet/:templateId', element: <ProgramDetailPage /> },
      { path: '/programi/editori/:programId', element: <ProgramEditorPage /> },
      { path: '/programi/editori/:programId/dita/:dayId', element: <DayEditorPage /> },
      { path: '/programi/editori/:programId/sloti/:slotId', element: <SlotEditorPage /> },
    ],
    { initialEntries: path.split('|') },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** Një program Upper/Lower i ri, si te "Ndërto nga shablloni", me emrat në gjuhën e dhënë. */
async function upperLower(names = { block: { base: 'Bazat', strength: 'Forca' }, day: { upperA: 'Sipër A', lowerA: 'Poshtë A', upperB: 'Sipër B', lowerB: 'Poshtë B' } }) {
  const { createFromTemplate, programEditor } = await import('@/data/program-editor')
  const programId = await createFromTemplate(data.store, 'upper_lower_4', {
    program: { shortcut_to_size: 'Shortcut to Size', full_body_3: 'Full body 3 ditë', upper_lower_4: 'Upper/Lower 4 ditë', home_basics_3: 'Bazat në shtëpi', full_body_glutes_3: 'Full body me theks te këmbët dhe vithet', ppl_6: 'Push/Pull/Legs', upper_lower_glutes_4: 'Upper/Lower me theks poshtë', ppl_periodized_6: 'Push/Pull/Legs me periodizim', powerbuilding_5: 'Powerbuilding', glutes_legs_5: 'Këmbët dhe vithet, 5 ditë' },
    ...names,
  })
  return (await programEditor(data.store, programId))!
}

/** Fleta nuk e merr prekjen e dytë të një prekjeje të dyfishtë; prova pret sa një njeri. */
const secondTap = () => new Promise((resolve) => setTimeout(resolve, 520))

/** Rreshtat e listës së ditës janë 76 px me 8 px mes tyre, që tërheqja të gjejë vendin. */
function layoutRows() {
  return vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const row = this.closest('li')
    const index = row?.parentElement ? [...row.parentElement.children].indexOf(row) : 0
    return new DOMRect(0, 100 + index * 84, 358, 76)
  })
}

describe('ndërtuesi i programeve', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  })
  afterEach(() => {
    language.set('sq')
    vi.restoreAllMocks()
  })

  it('nga Programi te struktura e programit aktiv dhe te Programet', async () => {
    await renderAt('/programi')
    expect(await screen.findByRole('heading', { level: 1, name: 'Shortcut to Size' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ndrysho programin' })).toHaveAttribute('href', expect.stringMatching(/^\/programi\/editori\//))
    expect(screen.getByRole('link', { name: 'Shiko të gjitha programet' })).toHaveAttribute('href', '/programet')
  })

  it('Programet: aktivi me javën, të mitë me draftet dhe shabllonet, "Importo nga PDF"; pa miqtë ende', async () => {
    await upperLower()
    await renderAt('/programet')
    expect(await screen.findByRole('heading', { level: 1, name: 'Programet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ndërto program' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importo nga PDF' })).toBeInTheDocument()
    expect(screen.queryByText(/Nga miqtë/)).not.toBeInTheDocument()

    const active = await screen.findByRole('link', { name: /^Shortcut to Size/ })
    expect(active).toHaveTextContent('Java 0 · 4 ditë në javë')
    expect(active).toHaveTextContent('Aktiv')
    // Java 0 nuk numërohet (V97b): teksti thotë javën e teknikës, jo "java 1 nga 13".
    expect(active).toHaveTextContent('java e teknikës · historia dhe treguesi ruhen')
    expect(active).not.toHaveTextContent(/java \d+ nga/)
    expect(within(active).getByRole('img', { name: 'Java e teknikës' })).toBeInTheDocument()

    const mine = screen.getByRole('region', { name: 'Të mitë' })
    expect(within(mine).getByRole('link', { name: /Upper\/Lower 4 ditë/ })).toHaveTextContent('Draft · 2 blloqe · 4 ditë')
    // Pa profil stërvitjeje: "Të gjitha" dhe palestra, pa "Për ty" dhe me ftesën te Cilësimet.
    const templates = await screen.findByRole('region', { name: 'Palestër' })
    expect(within(templates).getAllByRole('link').map((row) => row.getAttribute('href'))).toEqual([
      '/cilesimet',
      '/programet/shortcut_to_size',
      '/programet/full_body_3',
      '/programet/upper_lower_4',
      '/programet/full_body_glutes_3',
      '/programet/ppl_6',
      '/programet/upper_lower_glutes_4',
      '/programet/ppl_periodized_6',
      '/programet/powerbuilding_5',
      '/programet/glutes_legs_5',
    ])
    expect(within(templates).getByText('9 programe')).toBeInTheDocument()
    expect(within(templates).queryByText('Për ty')).not.toBeInTheDocument()
    // V146 (10): çipat e ditëve 44 px dhe kalojnë në rresht të dytë, jo në rrëshqitje anash.
    const dayChips = within(screen.getByRole('group', { name: 'Ditë' })).getAllByRole('button')
    expect(dayChips.map((chip) => chip.textContent).slice(1)).toEqual(['3', '4', '5', '6'])
    for (const chip of dayChips) expect(chip).toHaveClass('min-h-touch', 'min-w-touch')
    expect(dayChips[0].parentElement).toHaveClass('flex-wrap')
  })

  it('javët e bllokut rrinë në një rresht edhe anglisht', async () => {
    const id = (await data.store.all('programs'))[0].id
    language.set('en')
    await renderAt(`/programi/editori/${id}`)
    for (const weeks of await screen.findAllByText(/^\d+ weeks$/)) expect(weeks).toHaveClass('min-w-[58px]', 'whitespace-nowrap')
  })

  it('emrat e shabllonit dalin në gjuhën e app-it, pa ndryshuar bazën (V224f)', async () => {
    const { createFromTemplate } = await import('@/data/program-editor')
    const names = { block: { base: 'Bazat', strength: 'Forca' }, day: { fullA: 'Dita A', fullB: 'Dita B', fullC: 'Dita C' }, program: { home_basics_3: 'Bazat në shtëpi' } }
    const id = await createFromTemplate(data.store, 'home_basics_3', names as unknown as Parameters<typeof createFromTemplate>[2])
    await data.store.put('programs', { id, draft: false })
    language.set('en')
    await renderAt(`/programi/editori/${id}`)
    const name = await screen.findByLabelText('Programme name')
    expect(name).toHaveValue('Home basics')
    expect(screen.getByText('Day A')).toBeInTheDocument()
    // Lënia e fushës pa ndryshim nuk e shkruan anglishten te baza.
    fireEvent.blur(name)
    expect((await data.store.get('programs', id))?.name).toBe('Bazat në shtëpi')
    expect((await data.store.where('program_days', 'program_id', id)).map((day) => day.name)).toContain('Dita A')
  })

  it('"Për ty" në shtëpi mbi fillestar thotë se programi i vetëm është për fillestarë (V224c); edhe në anglisht', async () => {
    const { readTrainingProfile, saveTrainingProfile } = await import('@/data/training-profile')
    const before = await readTrainingProfile(data.store)
    await saveTrainingProfile(data.store, { level: 'intermediate', goal: 'mass', place: 'home' })
    try {
      await renderAt('/programet')
      expect(await screen.findByText('I vetmi program për në shtëpi, për fillestarë. Shto përsëritje dhe ngadalëso uljen.')).toBeInTheDocument()
      act(() => language.set('en'))
      expect(screen.getByText('The only home programme is for beginners. Add reps and lower the weight more slowly.')).toBeInTheDocument()
    } finally {
      await saveTrainingProfile(data.store, before ?? { level: 'beginner', goal: 'mass', place: 'gym' })
    }
  })

  it('Programet: pas Javës 0 numëruesi është 1 nga 12, në shqip dhe anglisht (V97b)', async () => {
    const { skipWorkout } = await import('@/data/training')
    for (let day = 0; day < 4; day++) await skipWorkout(data.store)
    await renderAt('/programet')
    const active = await screen.findByRole('link', { name: /^Shortcut to Size/ })
    expect(active).toHaveTextContent('Faza 1 · Java 1')
    expect(active).toHaveTextContent('java 1 nga 12 · historia dhe treguesi ruhen')
    expect(within(active).getByRole('img', { name: 'Java 1 nga 12' })).toBeInTheDocument()
    act(() => language.set('en'))
    expect(await screen.findByText(/week 1 of 12 · history and progress are kept/)).toBeInTheDocument()
    expect(within(active).getByRole('img', { name: 'Week 1 of 12' })).toBeInTheDocument()
  })

  it('"Ndërto program" dhe "Mbyll" pa asnjë ushtrim: drafti bosh nuk mbetet te "Të mitë"', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programi|/programet')
    await user.click(await screen.findByRole('button', { name: 'Ndërto program' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Program i ri' })).toBeInTheDocument()
    const programId = router.state.location.pathname.split('/').at(-1)!
    expect(await data.store.get('programs', programId)).toMatchObject({ draft: true })
    await user.click(screen.getByRole('button', { name: 'Mbrapa te programet' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Programet' })).toBeInTheDocument()
    await waitFor(async () => expect(await data.store.get('programs', programId)).toBeUndefined())
    await waitFor(() => expect(screen.getAllByRole('link').some((link) => link.getAttribute('href')?.endsWith(programId))).toBe(false))
  })

  it('Ndërto nga shablloni: struktura, javët e blloqeve, progresi i zgjuar, "Ruaj programin" dhe "Fillo programin"', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programi|/programet')
    await user.click(await screen.findByRole('link', { name: /Full body 3 ditë/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Full body 3 ditë' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Përshtate para nisjes' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Program i ri' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mbrapa te programet' })).toBeInTheDocument()
    expect(screen.getByLabelText('Emri i programit')).toHaveValue('Full body 3 ditë')
    expect(screen.getByText('Nisur nga shablloni Full body 3 ditë')).toBeInTheDocument()
    expect(screen.getByText('Full body 3 ditë · 8 javë gjithsej')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bazat, nga 16 nëntor' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Forca, nga 14 dhjetor' })).toBeInTheDocument()

    const strength = screen.getByRole('group', { name: 'Javët e bllokut Forca' })
    await user.click(within(strength).getByRole('button', { name: 'Një javë më pak' }))
    expect(await screen.findByText('Full body 3 ditë · 7 javë gjithsej')).toBeInTheDocument()
    expect(within(strength).getByText('3 javë')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Shto bllok' }))
    expect(await screen.findByRole('button', { name: 'Blloku 3, nga 4 janar' })).toBeInTheDocument()

    expect(screen.getByText('3 në javë')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Dita 1, Dita A: 5 ushtrime · ~\d+ min$/ })).toBeInTheDocument()

    // Progresi i zgjuar: i ndezur, RIR ≥ 2 dhe +2,5 kg; me dumbbell +2 (hapi 2 kg).
    const smart = screen.getByRole('region', { name: 'Progresi i zgjuar' })
    expect(within(smart).getByRole('switch', { name: 'Progresi i zgjuar' })).toHaveAttribute('aria-checked', 'true')
    expect(within(smart).getByText(/Me dumbbell shtesa është \+2 kg/)).toBeInTheDocument()
    await user.selectOptions(within(smart).getByRole('combobox', { name: 'Pragu i RIR-it' }), '3')
    const programId = router.state.location.pathname.split('/').at(-1)!
    await waitFor(async () => expect((await data.store.get('programs', programId))?.progression).toEqual({ minRir: 3, incrementKg: 2.5 }))

    await user.click(screen.getByRole('button', { name: 'Ruaj programin' }))
    const saved = await screen.findByRole('dialog', { name: 'Programi u ruajt' })
    expect((await data.store.get('programs', programId))?.draft).toBe(false)
    await user.click(within(saved).getByRole('button', { name: 'Fillo programin' }))
    // V215: çdo nisje kalon nga "Ndërro programin?", me ditët që do të kesh.
    const change = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(change).toHaveTextContent('Ditët e stërvitjes bëhen 3:')
    await secondTap()
    await user.click(within(change).getByRole('button', { name: 'Ndërro programin' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/programi'))
    expect((await data.store.all('user_settings'))[0].active_program_id).toBe(programId)
    expect(await screen.findByRole('heading', { level: 1, name: 'Full body 3 ditë' })).toBeInTheDocument()
    // Provat e tjera nisin me Shortcut to Size aktiv; ekrani mbyllet para ndërrimit.
    cleanup()
    const { switchProgram } = await import('@/data/training')
    const { programList } = await import('@/data/program-editor')
    await switchProgram(data.store, (await programList(data.store)).find((program) => program.name === 'Shortcut to Size')!.id)
  })

  it('programi i mbaruar: "Përfunduar" te "Të mitë", "Rinis nga e para" me xhiro të re dhe "Shiko rezultatin" (V271b)', async () => {
    const user = userEvent.setup()
    const view = await upperLower()
    const { ensureProgramState, switchProgram } = await import('@/data/training')
    const { programList } = await import('@/data/program-editor')
    const running = (await programList(data.store)).find((program) => program.active)!
    await data.store.put('programs', { id: view.id, draft: false })
    await ensureProgramState(data.store, view.id)
    const [state] = await data.store.where('program_state', 'program_id', view.id)
    await data.store.put('program_state', { id: state.id, completed_at: '2026-11-01T18:00:00.000Z' })

    await renderAt('/programet')
    const row = (await screen.findAllByRole('link', { name: /Upper\/Lower 4 ditë/ })).find((link) => link.getAttribute('href') === `/programi/editori/${view.id}`)!
    expect(row).toHaveTextContent('Përfunduar · 2 blloqe')
    act(() => language.set('en'))
    expect(row).toHaveTextContent('Completed · 2 blocks')
    cleanup()

    await renderAt(`/programi/editori/${view.id}`)
    expect(await screen.findByRole('link', { name: 'See results' })).toHaveAttribute('href', `/programi/rezultati?programi=${view.id}`)
    act(() => language.set('sq'))
    expect(screen.queryByRole('button', { name: 'Fillo programin' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Rinis nga e para' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    await secondTap()
    await user.click(within(sheet).getByRole('button', { name: 'Rinis nga e para' }))
    await waitFor(async () => expect((await data.store.where('program_state', 'program_id', view.id))[0]).toMatchObject({ run: 2, week: 1, completed_at: null }))
    await waitFor(async () => expect((await data.store.all('user_settings'))[0].active_program_id).toBe(view.id))
    cleanup()

    // Edhe kur i mbaruari është ende aktiv (asnjë tjetër s'u zgjodh): rinisje pa pyetje, me të njëjtat ditë.
    await data.store.put('program_state', { id: state.id, completed_at: '2026-11-20T18:00:00.000Z' })
    const days = (await data.store.all('user_settings'))[0].training_days
    await renderAt(`/programi/editori/${view.id}`)
    expect(await screen.findByRole('link', { name: 'Shiko rezultatin' })).toHaveAttribute('href', `/programi/rezultati?programi=${view.id}`)
    await user.click(screen.getByRole('button', { name: 'Rinis nga e para' }))
    await waitFor(async () => expect((await data.store.where('program_state', 'program_id', view.id))[0]).toMatchObject({ run: 3, week: 1, completed_at: null }))
    expect((await data.store.all('user_settings'))[0].training_days).toEqual(days)
    cleanup()
    await switchProgram(data.store, running.id)
  })

  it('dita: ushtrimet me recetën dhe blloqet që ndryshojnë; radha me shigjetat dhe me tërheqje', async () => {
    const view = await upperLower()
    const [upperA] = view.days
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}|/programi/editori/${view.id}/dita/${upperA.id}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Sipër A' })).toBeInTheDocument()
    expect(screen.getByText(/^Dita 1 nga 4 · 6 ushtrime · ~\d+ min$/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Ushtrimet e ditës me radhë' })
    const rows = () => within(list).getAllByRole('link').map((link) => link.textContent)
    expect(rows()[0]).toBe('1 · Bench Press4 × 6–8 · RIR 2 · pushim 2:30Te blloku Forca: 4 × 4–6 · RIR 1')
    // Ushtrimi i Shortcut to Size me të njëjtën ID të bibliotekës ripërdoret (Side_Lateral_Raise).
    expect(rows()[4]).toBe('5 · Dumbbell Lateral Raise3 × 12–15 · RIR 1 · pushim 1:00')

    // Për aksesueshmërinë: prekja e dorezës shfaq "lart" dhe "poshtë"; shigjetat e tastierës lëvizin.
    const handle = screen.getByRole('button', { name: 'Tërhiq për radhitje: Bench Press' })
    await user.click(handle)
    expect(handle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Zhvendose lart: Bench Press' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Zhvendose poshtë: Bench Press' }))
    await waitFor(() => expect(rows()[1]).toMatch(/^2 · Bench Press/))
    expect(screen.getByRole('status')).toHaveTextContent('Bench Press: vendi 2 nga 6')
    handle.focus()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(rows()[2]).toMatch(/^3 · Bench Press/))

    // Tërheqja me miun: Bench Press (i treti) shkon i pari.
    layoutRows()
    const drag = screen.getByRole('button', { name: 'Tërhiq për radhitje: Bench Press' })
    fireEvent.pointerDown(drag, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 300 })
    fireEvent.pointerMove(drag, { pointerId: 1, pointerType: 'mouse', clientY: 250 })
    fireEvent.pointerMove(drag, { pointerId: 1, pointerType: 'mouse', clientY: 120 })
    expect(screen.getByRole('listitem', { name: 'Bench Press, duke u tërhequr' })).toBeInTheDocument()
    fireEvent.pointerUp(drag, { pointerId: 1, pointerType: 'mouse', clientY: 120 })
    fireEvent.click(drag)
    await waitFor(() => expect(rows()[0]).toMatch(/^1 · Bench Press/))
    expect(drag).toHaveAttribute('aria-pressed', 'false')
    const { programEditor } = await import('@/data/program-editor')
    expect((await programEditor(data.store, view.id))!.days[0].slots.map((slot) => slot.name).slice(0, 3)).toEqual(['Bench Press', 'Wide-Grip Pulldown', 'Incline Dumbbell Press'])

    // Prekja e gjatë me gisht: pa pritur, lëvizja e gishtit nuk e nis tërheqjen.
    fireEvent.pointerDown(drag, { pointerId: 2, pointerType: 'touch', button: 0, clientY: 138 })
    fireEvent.pointerMove(drag, { pointerId: 2, pointerType: 'touch', clientY: 400 })
    expect(screen.queryByRole('listitem', { name: /duke u tërhequr/ })).not.toBeInTheDocument()
    fireEvent.pointerUp(drag, { pointerId: 2, pointerType: 'touch', clientY: 400 })

    await user.click(screen.getByRole('button', { name: 'Shto ushtrim' }))
    const picker = screen.getByRole('dialog', { name: 'Shto ushtrim' })
    expect(picker).toHaveAccessibleDescription('Del i fundit te Sipër A, me 3 sete dhe 8–12 përsëritje me RIR 2; ushtrimet me kohë me 30 sekonda. I ndryshon pas shtimit.')
    await user.type(within(picker).getByLabelText('Kërko ushtrimin'), 'goblet squat')
    await user.click(await within(picker).findByRole('button', { name: /^Goblet Squat/ }))
    await waitFor(() => expect(rows()[6]).toBe('7 · Goblet Squat3 × 8–12 · RIR 2 · pushim 1:30'))

    // Ushtrimi me kohë (V211): sekonda, jo përsëritje.
    await user.click(screen.getByRole('button', { name: 'Shto ushtrim' }))
    const again = screen.getByRole('dialog', { name: 'Shto ushtrim' })
    await user.type(within(again).getByLabelText('Kërko ushtrimin'), 'plank')
    await user.click(await within(again).findByRole('button', { name: /^Plank/ }))
    await waitFor(() => expect(rows()[7]).toMatch(/^8 · Plank3 × 30\ss · pushim/))
  })

  it('sloti: niveli "Ky bllok", vlerat me burimin, RIR-i dhe "Ruaj për bllokun Forca"; "Hiq ndryshimin"', async () => {
    const view = await upperLower()
    const bench = view.days[0].slots[0]
    const strength = view.blocks[1]
    const user = userEvent.setup()
    const dayPath = `/programi/editori/${view.id}/dita/${view.days[0].id}`
    const router = await renderAt(`${dayPath}|/programi/editori/${view.id}/sloti/${bench.id}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    expect(screen.getByText('Sipër A · ushtrimi 1')).toBeInTheDocument()
    expect(screen.getByText('Gjoksi · ndihmës: gjoksi i sipërm, deltoidi i përparmë, tricepsi')).toBeInTheDocument()
    const level = screen.getByRole('radiogroup', { name: 'Niveli' })
    expect(within(level).getByRole('radio', { name: 'Gjithë programi' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Përsëritjet: 6–8' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ruaj për gjithë programin' })).toBeEnabled()

    await user.click(within(level).getByRole('radio', { name: 'Ky bllok' }))
    await user.click(within(screen.getByRole('radiogroup', { name: 'Cili bllok' })).getByRole('radio', { name: 'Forca' }))
    expect(router.state.location.search).toBe(`?blloku=${strength.id}`)
    expect(screen.getByText('Forca ndryshon 1 vlerë. Të tjerat vijnë nga programi.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Përsëritjet: 4–6' })).toBeInTheDocument()
    expect(screen.getAllByText('blloku Forca · programi 6–8')).toHaveLength(1)
    expect(screen.getByText('blloku Forca · programi 2')).toBeInTheDocument()
    const sets = screen.getByRole('group', { name: 'Setet: 4' })
    expect(within(sets.parentElement!).getByText('nga programi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: '2' }))
    await user.click(screen.getByRole('button', { name: 'Një set më pak' }))
    await user.click(screen.getByRole('button', { name: 'Rest-pause' }))
    await user.click(screen.getByRole('button', { name: 'Ruaj për bllokun Forca' }))
    // "Ruaj për…" ruan dhe kthehet te dita, që e thotë ndryshimin e bllokut.
    expect(await screen.findByRole('heading', { level: 1, name: 'Sipër A' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(dayPath)
    expect(screen.getByRole('link', { name: /^1 · Bench Press/ })).toHaveTextContent('Te blloku Forca: 3 × 4–6 · RIR 2')
    const { programEditor } = await import('@/data/program-editor')
    const plans = (await programEditor(data.store, view.id))!
    expect(plans.plan(strength.id, 2, view.days[0].id).slots[0]).toMatchObject({ sets: 3, target: { min: 4, max: 6, rir: { min: 2, max: 2 } }, technique: { type: 'rest_pause' } })
    expect(plans.plan(view.blocks[0].id, 2, view.days[0].id).slots[0]).toMatchObject({ sets: 4, technique: { type: 'none' } })

    await user.click(screen.getByRole('link', { name: /^1 · Bench Press/ }))
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Niveli' })).getByRole('radio', { name: 'Ky bllok' }))
    await user.click(within(screen.getByRole('radiogroup', { name: 'Cili bllok' })).getByRole('radio', { name: 'Forca' }))
    expect(screen.getByText('Forca ndryshon 3 vlera. Të tjerat vijnë nga programi.')).toBeInTheDocument()

    // Receta te fleta: intervali i ri vlen pas "Ruaj për…".
    await user.click(screen.getByRole('button', { name: 'Përsëritjet: 4–6' }))
    const recipe = screen.getByRole('dialog', { name: 'Receta' })
    expect(recipe).toHaveAccessibleDescription('Vlen për: blloku Forca.')
    const max = within(recipe).getByLabelText('Përsëritje, max')
    await user.clear(max)
    await user.type(max, '3')
    await user.click(within(recipe).getByRole('button', { name: 'Përdor recetën' }))
    expect(within(recipe).getByRole('alert')).toHaveTextContent('Maksimumi duhet të jetë sa minimumi ose më shumë.')
    await user.clear(max)
    await user.type(max, '5')
    await user.click(within(recipe).getByRole('button', { name: 'Përdor recetën' }))
    expect(await screen.findByRole('button', { name: 'Përsëritjet: 4–5' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Hiq ndryshimin' }))
    expect(await screen.findByText('Forca: ende pa ndryshime. Vlerat vijnë nga programi.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Përsëritjet: 6–8' })).toBeInTheDocument()
  })

  it('sloti: progresi i zgjuar si programi ose me rregull më vete në nivelin e zgjedhur', async () => {
    const view = await upperLower()
    const curl = view.days[0].slots[5]
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}/sloti/${curl.id}`)
    const smart = await screen.findByRole('region', { name: 'Progresi i zgjuar' })
    expect(within(smart).getByRole('radio', { name: 'Si programi' })).toHaveAttribute('aria-checked', 'true')
    expect(smart).toHaveTextContent('Programi: RIR ≥ 2, +2,5 kg. Propozimi del te seanca.')
    await user.click(within(smart).getByRole('radio', { name: 'Rregull më vete' }))
    await user.selectOptions(within(smart).getByRole('combobox', { name: 'Pragu i RIR-it' }), '1')
    await user.selectOptions(within(smart).getByRole('combobox', { name: 'Shtesa' }), '1')
    await user.click(screen.getByRole('button', { name: 'Ruaj për gjithë programin' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Sipër A' })).toBeInTheDocument()
    const { programEditor } = await import('@/data/program-editor')
    const plan = (await programEditor(data.store, view.id))!.plan(view.blocks[0].id, 1, view.days[0].id).slots[5]
    expect(plan.progression).toEqual({ minRir: 1, incrementKg: 1 })
  })

  it('anglisht: struktura dhe dita e një programi të ndërtuar në anglisht', async () => {
    language.set('en')
    const view = await upperLower({ block: { base: 'Foundations', strength: 'Strength' }, day: { upperA: 'Upper A', lowerA: 'Lower A', upperB: 'Upper B', lowerB: 'Lower B' } })
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'New programme' })).toBeInTheDocument()
    expect(screen.getByLabelText('Programme name')).toBeInTheDocument()
    expect(screen.getByText(/ · 8 weeks in total$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Foundations, from 16 November' })).toBeInTheDocument()
    expect(screen.getByText('4 a week')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Smart progression' })).toHaveTextContent('When every set reaches the top of the range at RIR')
    expect(screen.getByRole('button', { name: 'Save programme' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^Day 1, Upper A/ }))
    expect(await screen.findByText(/^Day 1 of 4 · 6 exercises · ~\d+ min$/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^1 · Bench Press/ })).toHaveTextContent('4 × 6–8 · RIR 2 · rest 2:30In the Strength block: 4 × 4–6 · RIR 1')
    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Ushtrim|javë|Ruaj|pushim/)
  })

  it('superset-i: dita tregon grupin me vijë anash, sloti e shkëput dhe e lidh, pushimi vlen për gjithë grupin (V110)', async () => {
    const view = await upperLower()
    const upperB = view.days[2]
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}/dita/${upperB.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sipër B' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Ushtrimet e ditës me radhë' })
    expect(within(list).getByRole('link', { name: /^Superset A · 1 nga 2.*Triceps Pressdown/ })).toBeInTheDocument()
    expect(within(list).getByRole('link', { name: /^Superset A · 2 nga 2.*Hammer Curls/ })).toBeInTheDocument()
    expect(within(list).getAllByRole('listitem').filter((row) => row.className.includes('border-l-ember-text'))).toHaveLength(2)

    const { programEditor } = await import('@/data/program-editor')
    const slots = async () => (await programEditor(data.store, view.id))!.days[2].slots
    const [, , , , pushdown, curl] = await slots()
    await user.click(within(list).getByRole('link', { name: /Hammer Curls/ }))
    expect(await screen.findByRole('heading', { name: 'Superset A · 2 nga 2' })).toBeInTheDocument()
    expect(screen.getByText('Pushimi pas raundit')).toBeInTheDocument()
    expect(screen.getByText('Vlen për të gjitha ushtrimet e superset-it ose qarkut.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Lidhe me ushtrimin e mëparshëm/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Shkëpute' }))
    await waitFor(async () => expect((await slots()).map((slot) => slot.supersetGroup)).toEqual(Array(6).fill(null)))
    expect(await screen.findByRole('heading', { name: 'Superset dhe qark' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Shkëpute' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Lidhe me ushtrimin e mëparshëm/ }))
    await waitFor(async () => expect((await slots())[5].supersetGroup).not.toBeNull())
    expect((await slots())[4].supersetGroup).toBe((await slots())[5].supersetGroup)
    expect(pushdown.id).toBe((await slots())[4].id)
    expect(curl.id).toBe((await slots())[5].id)
  })

  it('superset-i: sloti i parë i ditës nuk ka "Lidhe", dhe grupi me 4 e çaktivizon për të pestin', async () => {
    const view = await upperLower()
    const { linkSlotToPrevious } = await import('@/data/program-editor')
    const day = view.days[0]
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}/sloti/${day.slots[0].id}`)
    expect(await screen.findByRole('heading', { name: 'Superset dhe qark' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Lidhe me ushtrimin e mëparshëm/ })).not.toBeInTheDocument()
    cleanup()
    for (const slot of day.slots.slice(1, 4)) await linkSlotToPrevious(data.store, slot.id)
    await renderAt(`/programi/editori/${view.id}/sloti/${day.slots[4].id}`)
    const link = await screen.findByRole('button', { name: /^Lidhe me ushtrimin e mëparshëm/ })
    expect(link).toBeDisabled()
    expect(link).toHaveTextContent('Bashkë me të mëparshmin do të ishin mbi 4 ushtrime')
    await user.click(link)
    cleanup()
    await renderAt(`/programi/editori/${view.id}/sloti/${day.slots[2].id}`)
    expect(await screen.findByRole('heading', { name: 'Qark A · 3 nga 4' })).toBeInTheDocument()
  })

  it('superset-i: anglisht te dita dhe te faqja e shabllonit "Java tipike"', async () => {
    language.set('en')
    const view = await upperLower({ block: { base: 'Foundations', strength: 'Strength' }, day: { upperA: 'Upper A', lowerA: 'Lower A', upperB: 'Upper B', lowerB: 'Lower B' } })
    await renderAt(`/programi/editori/${view.id}/dita/${view.days[2].id}`)
    expect(await screen.findByRole('link', { name: /^Superset A · 1 of 2/ })).toBeInTheDocument()
    cleanup()
    await renderAt(`/programi/editori/${view.id}/sloti/${view.days[2].slots[5].id}`)
    expect(await screen.findByRole('heading', { name: 'Superset A · 2 of 2' })).toBeInTheDocument()
    expect(screen.getByText('Rest after the round')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unlink' })).toBeInTheDocument()
    cleanup()
    await renderAt('/programet/upper_lower_4')
    expect(await screen.findByText('Superset A: Triceps Pushdown + Hammer Curls')).toBeInTheDocument()
  })

  it('kthimi te programi i nisur: ditët me orën e secilës dhe "Vazhdo nga" (V215), shqip dhe anglisht', async () => {
    const user = userEvent.setup()
    const { programList } = await import('@/data/program-editor')
    const { startTemplate } = await import('@/data/program-start')
    const { switchProgram } = await import('@/data/training')
    const old = (await programList(data.store)).find((program) => program.name === 'Shortcut to Size')!
    await switchProgram(data.store, old.id)
    const [row] = await data.store.all('user_settings')
    const times = { '1': '18:00', '2': '18:00', '4': '18:00', '5': '07:15' }
    await data.store.put('user_settings', { id: row.id, training_days: [1, 2, 4, 5], training_times: times })
    const [state] = await data.store.where('program_state', 'program_id', old.id)
    await data.store.put('program_state', { id: state.id, started_at: '2026-11-02T18:00:00Z', week: 1, completed_at: null, run: 1 })
    await startTemplate(data.store, 'full_body_3', { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as never)
    expect((await data.store.all('user_settings'))[0].training_days).toHaveLength(3)

    const router = await renderAt(`/programet|/programi/editori/${old.id}`)
    const resume = await screen.findByRole('button', { name: /^Vazhdo nga / })
    const label = resume.textContent!
    await user.click(resume)
    const sheet = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(sheet).toHaveTextContent('Ditët e stërvitjes bëhen 4: e hënë, e martë, e enjte, e premte')
    await secondTap()
    await user.click(within(sheet).getByRole('button', { name: label }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/programi'))
    const [after] = await data.store.all('user_settings')
    expect(after).toMatchObject({ active_program_id: old.id, training_days: [1, 2, 4, 5], training_times: times })

    cleanup()
    language.set('en')
    const other = (await programList(data.store)).find((program) => program.name === 'Full body 3')!
    const [otherState] = await data.store.where('program_state', 'program_id', other.id)
    await data.store.put('program_state', { id: otherState.id, week: 2 })
    await renderAt(`/programi/editori/${other.id}`)
    await user.click(await screen.findByRole('button', { name: /^Continue from / }))
    const english = await screen.findByRole('dialog', { name: 'Change programme?' })
    await user.click(within(english).getByRole('button', { name: 'Change days' }))
    const picker = await screen.findByRole('dialog', { name: 'Training days' })
    // Më pak ditë se programi lejohet (Q3).
    await user.click(within(picker).getByRole('button', { name: 'Monday' }))
    expect(within(picker).getByRole('button', { name: 'Done' })).toBeEnabled()
  })

  it('editori i ushtrimit: mbrapa me ndryshime pyet "Ruaj" ose "Hiq ndryshimet" (V215)', async () => {
    const view = await upperLower()
    const [upperA] = view.days
    const bench = upperA.slots[0]
    const dayPath = `/programi/editori/${view.id}/dita/${upperA.id}`
    const user = userEvent.setup()
    const router = await renderAt(`${dayPath}|/programi/editori/${view.id}/sloti/${bench.id}`)
    const sets = async () => (await data.store.get('program_slots', bench.id))!.sets
    await user.click(await screen.findByRole('button', { name: 'Një set më shumë' }))

    // Butoni mbrapa i telefonit është `history.back`.
    await act(() => router.navigate(-1))
    let sheet = await screen.findByRole('dialog', { name: 'Ruaj ndryshimet?' })
    expect(router.state.location.pathname).toContain('/sloti/')
    // Mbrapa edhe një herë: fleta mbyllet dhe drafti mbetet.
    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('group', { name: 'Setet: 5' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mbrapa te dita' }))
    sheet = await screen.findByRole('dialog', { name: 'Ruaj ndryshimet?' })
    await user.click(within(sheet).getByRole('button', { name: 'Hiq ndryshimet' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Sipër A' })).toBeInTheDocument()
    expect(await sets()).toBe(4)

    cleanup()
    language.set('en')
    const again = await renderAt(`${dayPath}|/programi/editori/${view.id}/sloti/${bench.id}`)
    await user.click(await screen.findByRole('button', { name: 'One set more' }))
    await act(() => again.navigate(-1))
    sheet = await screen.findByRole('dialog', { name: 'Save your changes?' })
    await user.click(within(sheet).getByRole('button', { name: 'Save for the whole programme' }))
    await waitFor(() => expect(again.state.location.pathname).toBe(dayPath))
    expect(await sets()).toBe(5)
  })

  it('"Shto ushtrim" gjen emrat e app-it dhe muskulin, me filtrat e Bibliotekës (V216)', async () => {
    const view = await upperLower()
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}/dita/${view.days[0].id}`)
    await user.click(await screen.findByRole('button', { name: 'Shto ushtrim' }))
    const sheet = await screen.findByRole('dialog', { name: 'Shto ushtrim' })
    const search = within(sheet).getByRole('searchbox')
    await user.type(search, 'triceps pressdown')
    expect(await within(sheet).findByRole('button', { name: /^Triceps Pressdown/ })).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'bicepsi')
    expect(within(sheet).queryByText('Asnjë ushtrim me këtë emër')).not.toBeInTheDocument()
    await user.clear(search)
    await user.click(within(sheet).getByRole('button', { name: 'Kabëll' }))
    await user.type(search, 'squat')
    expect(within(sheet).queryByRole('button', { name: /^Squat/ })).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Kabëll' }))
    expect(within(sheet).getAllByRole('button', { name: /^Squat/ })[0]).toHaveTextContent(/^SquatShufër/)
  })

  it('fleta e ndërrimit: seanca e hapur me numrin e seteve dhe ditët që mbeten, shqip dhe anglisht', async () => {
    const user = userEvent.setup()
    const { startTemplate } = await import('@/data/program-start')
    const { saveSet, startWorkout, trainingSnapshot } = await import('@/data/training')
    const names = { program: { full_body_3: 'Full body 3', upper_lower_4: 'Upper/Lower 4' }, block: {}, day: {} } as never
    await startTemplate(data.store, 'upper_lower_4', names, [1, 2, 4, 5])
    const sessionId = await startWorkout(data.store)
    const slot = (await trainingSnapshot(data.store))!.plan.slots[0]
    await saveSet(data.store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 8 })

    await renderAt('/programet/shortcut_to_size')
    await user.click(await screen.findByRole('button', { name: 'Fillo këtë program' }))
    let sheet = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(sheet).toHaveTextContent('Stërvitja e hapur me 1 set mbyllet si e bërë')
    expect(sheet).toHaveTextContent('Ditët e stërvitjes mbeten: e hënë, e martë, e enjte, e premte')
    expect(sheet).toHaveTextContent('E vazhdon kur të duash nga Programet, nga vendi ku e le.')
    expect(sheet).not.toHaveTextContent('Rikujtuesit e stërvitjes ndjekin')

    cleanup()
    language.set('en')
    await data.store.remove('set_logs', (await data.store.where('set_logs', 'session_id', sessionId))[0].id)
    await renderAt('/programet/shortcut_to_size')
    await user.click(await screen.findByRole('button', { name: 'Start this programme' }))
    sheet = await screen.findByRole('dialog', { name: 'Change programme?' })
    expect(sheet).not.toHaveTextContent('open workout')
    expect(sheet).toHaveTextContent('Training days stay the same: Monday, Tuesday, Thursday, Friday')
    expect(sheet).toHaveTextContent('Pick it up from Programmes whenever you like, where you left off.')
    await data.store.remove('workout_sessions', sessionId)
  })

  it('programi i përfunduar: fleta e ndërrimit nuk premton vazhdim, shqip dhe anglisht', async () => {
    const user = userEvent.setup()
    const { startTemplate } = await import('@/data/program-start')
    const names = { program: { full_body_3: 'Full body 3', upper_lower_4: 'Upper/Lower 4' }, block: {}, day: {} } as never
    const programId = await startTemplate(data.store, 'upper_lower_4', names, [1, 2, 4, 5])
    const [state] = await data.store.where('program_state', 'program_id', programId)
    await data.store.put('program_state', { id: state.id, completed_at: '2026-11-15T12:00:00.000Z' })

    await renderAt('/programet/shortcut_to_size')
    await user.click(await screen.findByRole('button', { name: 'Fillo këtë program' }))
    let sheet = await screen.findByRole('dialog', { name: 'Ndërro programin?' })
    expect(sheet).toHaveTextContent('Upper/Lower 4 ndalon këtu. E gjen përsëri te Programet.')
    expect(sheet).not.toHaveTextContent('nga vendi ku e le')
    cleanup()
    language.set('en')
    await renderAt('/programet/shortcut_to_size')
    await user.click(await screen.findByRole('button', { name: 'Start this programme' }))
    sheet = await screen.findByRole('dialog', { name: 'Change programme?' })
    expect(sheet).toHaveTextContent('Upper/Lower 4 stops here. You can find it again under Programmes.')
  })

  it('ndërrimi i Plank-ut me setet dhe pushimin të paruajtura: ruhen bashkë me ushtrimin, pa pyetur', async () => {
    const user = userEvent.setup()
    const { addSlot, editSlot, programEditor, startProgram } = await import('@/data/program-editor')
    const { exerciseFromLibrary } = await import('@/data/training')
    const { loadLibrary } = await import('@/program/library')
    const plank = (await loadLibrary()).find((candidate) => candidate.id === 'Plank')!
    const programId = await startProgram(data.store, 'Barku 2')
    const dayId = (await programEditor(data.store, programId))!.days[0].id
    const slotId = await addSlot(data.store, dayId, { exerciseId: await exerciseFromLibrary(data.store, plank), sets: 3, restSeconds: 60 })
    // Receta me kohë: ndërrimi e kthen në përsëritje, dhe forma rindërtohet.
    await editSlot(data.store, slotId, { blockId: null, week: null }, { prescription: { type: 'timed', seconds: 45 } })

    await renderAt(`/programi/editori/${programId}/sloti/${slotId}`)
    await user.click(await screen.findByRole('button', { name: 'Një set më shumë' }))
    await user.click(screen.getByRole('button', { name: 'Një set më shumë' }))
    await user.click(screen.getByRole('button', { name: '15 sekonda më shumë' }))
    await user.click(screen.getByRole('button', { name: 'Ndrysho ushtrimin' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ushtrimi' })
    await user.type(within(sheet).getByRole('searchbox'), 'Oblique Crunches')
    await secondTap()
    await user.click(await within(sheet).findByRole('button', { name: /^Oblique Crunches - On The Floor/ }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { level: 1, name: 'Oblique Crunches - On The Floor' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Setet: 5' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^Pushimi: 1:15/ })).toBeInTheDocument()
  })

  /** Sloti i Plank-ut te Shortcut to Size: sekondat 60–105 sipas javës, me Side Plank në javë të tjera. */
  async function shortcutPlank() {
    const { programList, programEditor } = await import('@/data/program-editor')
    const old = (await programList(data.store)).find((program) => program.name === 'Shortcut to Size')!
    const view = (await programEditor(data.store, old.id))!
    const day = view.days.find((candidate) => candidate.slots.some((slot) => slot.name === 'Plank'))!
    return { view, day, slot: day.slots.find((slot) => slot.name === 'Plank')! }
  }

  it('Plank te Shortcut to Size: dita dhe faqja e ushtrimit tregojnë sekondat që dalin', async () => {
    const { view, day, slot } = await shortcutPlank()
    const user = userEvent.setup()
    await renderAt(`/programi/editori/${view.id}/dita/${day.id}`)
    expect(await screen.findByText(/^3 × 60–105 s/)).toBeInTheDocument()
    cleanup()
    await renderAt(`/programi/editori/${view.id}/sloti/${slot.id}`)
    expect(await screen.findByRole('button', { name: /^Koha: 60–105\ss$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Ky bllok' }))
    await user.click(screen.getByRole('radio', { name: 'Faza 2' }))
    expect(await screen.findByRole('button', { name: /^Koha: 75–90\ss$/ })).toBeInTheDocument()
  })

  it('ndërrimi i nivelit me ndryshime të paruajtura pyet, dhe "Ruaj" ruan te niveli i vjetër', async () => {
    const view = await upperLower()
    const [upperA] = view.days
    const bench = upperA.slots[0]
    const user = userEvent.setup()
    const router = await renderAt(`/programi/editori/${view.id}/sloti/${bench.id}`)
    const sets = async () => (await data.store.get('program_slots', bench.id))!.sets
    await user.click(await screen.findByRole('button', { name: 'Një set më shumë' }))
    await user.click(screen.getByRole('radio', { name: 'Ky bllok' }))
    let sheet = await screen.findByRole('dialog', { name: 'Ruaj ndryshimet?' })
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj për gjithë programin' }))
    await waitFor(() => expect(router.state.location.search).toContain('blloku='))
    expect(await sets()).toBe(5)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    // Faqja mbetet e hapur: ndryshimi tjetër pyet përsëri.
    await user.click(screen.getByRole('button', { name: 'Një set më shumë' }))
    await user.click(screen.getByRole('radio', { name: 'Gjithë programi' }))
    sheet = await screen.findByRole('dialog', { name: 'Ruaj ndryshimet?' })
    await user.click(within(sheet).getByRole('button', { name: 'Hiq ndryshimet' }))
    await waitFor(() => expect(router.state.location.search).not.toContain('blloku='))
    expect(screen.getByRole('group', { name: 'Setet: 5' })).toBeInTheDocument()
  })

  it('Plank i ndërruar vetëm për një bllok: editori dhe dita tregojnë përsëritje, si seanca', async () => {
    const user = userEvent.setup()
    const { addSlot, editSlot, programEditor, setSlotExercise, startProgram } = await import('@/data/program-editor')
    const { exerciseFromLibrary } = await import('@/data/training')
    const { loadLibrary } = await import('@/program/library')
    const library = await loadLibrary()
    const entry = (id: string) => library.find((candidate) => candidate.id === id)!
    const programId = await startProgram(data.store, 'Barku')
    const view = (await programEditor(data.store, programId))!
    const dayId = view.days[0].id
    const slotId = await addSlot(data.store, dayId, { exerciseId: await exerciseFromLibrary(data.store, entry('Plank')), sets: 3, restSeconds: 60 })
    await editSlot(data.store, slotId, { blockId: null, week: null }, { prescription: { type: 'timed', seconds: 45 } })
    await setSlotExercise(data.store, slotId, { blockId: view.blocks[0].id, week: null }, entry('Crunches'))

    await renderAt(`/programi/editori/${programId}/dita/${dayId}`)
    expect(await screen.findByText(/Te blloku Blloku 1: Crunch · 3 × 8–12 · RIR 2/)).toBeInTheDocument()
    cleanup()
    await renderAt(`/programi/editori/${programId}/sloti/${slotId}?blloku=${view.blocks[0].id}`)
    expect(await screen.findByRole('button', { name: 'Përsëritjet: 8–12' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rest-pause' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Koha/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Gjithë programi' }))
    expect(await screen.findByRole('button', { name: /^Koha: 45\ss$/ })).toBeInTheDocument()
  })
})
