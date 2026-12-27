import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { TABLES } from '@/data/tables'
import { language } from '@/i18n/language'

// Ekrani i importit (V236b) dhe programi si skedar (V236c) me store të vërtetë: skedari, ushtrimet e panjohura,
// importi, "Hiqe importin"; "Hap skedarin" te Programet me pamjen para shtimit; anglishtja.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as import('@/data/db').LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const { useLocalQueryFor } = await import('@/test/local-query')
  const db = createDatabase(`import-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 10, 8, 10, 0) })
  data.store = store
  data.db = db
  return { store, db, currentUserId: () => '11111111-1111-4111-8111-111111111111', useLocalQuery: useLocalQueryFor(store) }
})

const CSV = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps
2026-10-05 18:00:00,Push,1h,Bench Press (Barbell),1,80,5
2026-10-05 18:00:00,Push,1h,Zzyzx Press,1,20,12
2026-10-07 18:00:00,Pull,50m,Barbell Squat,1,100,5
`

async function renderAt(path: string) {
  const { WorkoutImportPage } = await import('./workout-import')
  const { ProgramsPage, ProgramEditorPage } = await import('./program-editor')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet/importo', element: <WorkoutImportPage /> },
      { path: '/progresi/historiku', element: <h1>Historiku</h1> },
      { path: '/programet', element: <ProgramsPage /> },
      { path: '/programi/editori/:programId', element: <ProgramEditorPage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const csv = (text: string) => new File([text], 'strong.csv', { type: 'text/csv' })

beforeEach(async () => {
  await import('@/data/app-data')
  for (const table of TABLES) await data.db[table].clear()
  await data.store.put('user_settings', {})
})
afterEach(() => {
  act(() => language.set('sq'))
})

describe('importi nga Hevy dhe Strong', () => {
  it('tregon përmbledhjen dhe ushtrimet e panjohura, importon, dhe e heq', async () => {
    const user = userEvent.setup()
    await renderAt('/cilesimet/importo')
    await user.upload(screen.getByLabelText('Skedari CSV'), csv(CSV))
    expect(await screen.findByRole('heading', { name: '2 stërvitje · 3 sete' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'kg' })).toBeChecked()
    expect(screen.getByRole('heading', { name: '2 ushtrime për të parë' })).toBeInTheDocument()
    expect(screen.getByText('Barbell Bench Press - Medium Grip')).toBeInTheDocument()
    expect(screen.getByText('Ushtrim i imi, me këtë emër')).toBeInTheDocument()
    expect(screen.getByText('1 ushtrim u njoh vetë.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ndrysho: Bench Press (Barbell)' }))
    const sheet = await screen.findByRole('dialog', { name: 'Zgjidh ushtrimin' })
    await user.click(within(sheet).getByRole('button', { name: 'Mbaje si ushtrim timin' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getAllByText('Ushtrim i imi, me këtë emër')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Importo 2 stërvitje' }))
    expect(await screen.findByRole('heading', { name: 'U shtuan 2 stërvitje' })).toBeInTheDocument()
    expect((await data.store.all('exercises')).map((row) => row.name).sort()).toEqual(['Barbell Squat', 'Bench Press (Barbell)', 'Zzyzx Press'])

    await user.click(await screen.findByRole('button', { name: 'Hiqe importin' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Hiqe importin' })).getByRole('button', { name: 'Hiqe' }))
    await waitFor(async () => expect(await data.store.all('set_logs')).toEqual([]))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hiqe importin' })).toBeNull())
    expect(await data.store.all('exercises')).toEqual([])
  })

  it('thotë që telefoni tjetër të përditësohet më parë (V264h), edhe në anglisht', async () => {
    await renderAt('/cilesimet/importo')
    expect(await screen.findByText('Nëse përdor edhe një telefon tjetër, përditësoje app-in atje më parë. Një version i vjetër do të jepte arritje për stërvitjet e importuara.')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('If you use another phone too, update the app there first. An older version would give achievements for the imported workouts.')).toBeInTheDocument()
  })

  it('rreshtat mbi 200 përsëritje thuhen veç, edhe në anglisht', async () => {
    const user = userEvent.setup()
    await renderAt('/cilesimet/importo')
    await user.upload(screen.getByLabelText('Skedari CSV'), csv(`${CSV}2026-10-07 18:00:00,Pull,50m,Barbell Squat,2,20,500\n`))
    expect(await screen.findByText('1 rresht me mbi 200 përsëritje nuk hyn')).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('1 row with more than 200 reps is left out')).toBeInTheDocument()
  })

  it('një skedar tjetër e thotë pse, edhe në anglisht', async () => {
    const user = userEvent.setup()
    await renderAt('/cilesimet/importo')
    await user.upload(screen.getByLabelText('Skedari CSV'), csv('a,b\n1,2\n'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ky skedar nuk është eksport i Hevy ose Strong.')
    act(() => language.set('en'))
    expect(screen.getByRole('alert')).toHaveTextContent('This file is not a Hevy or Strong export.')
    expect(screen.getByRole('heading', { level: 1, name: 'Import workouts' })).toBeInTheDocument()
    await user.upload(screen.getByLabelText('The CSV file'), csv(CSV))
    expect(await screen.findByRole('button', { name: 'Import 2 workouts' })).toBeInTheDocument()
  })
})

describe('programi si skedar', () => {
  const FILE = {
    format: 'vrull-program',
    version: 1,
    name: 'Nga miku',
    blocks: [{ name: 'Blloku 1', weeks: 4 }],
    days: [{ name: 'Dita 1' }],
    exercises: [{ libraryId: null, name: 'Zzyzx Press', equipment: 'cable', tracking: 'weight_reps' }],
    slots: [{ day: 0, exercise: 0, sets: 3, restSeconds: 90 }],
    rules: [],
  }
  const file = (value: unknown) => new File([JSON.stringify(value)], 'nga-miku.vrull.json', { type: 'application/json' })

  it('pamja para shtimit, pastaj drafti te ndërtuesi', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/programet')
    await user.upload(await screen.findByTestId('program-file-input'), file(FILE))
    const sheet = await screen.findByRole('dialog', { name: 'Shto programin' })
    expect(within(sheet).getByRole('heading', { name: 'Nga miku' })).toBeInTheDocument()
    expect(within(sheet).getByText('1 bllok · 4 javë · 1 ditë · 1 ushtrim')).toBeInTheDocument()
    expect(within(sheet).getByText('Zzyzx Press')).toBeInTheDocument()
    expect(await data.store.all('programs')).toEqual([])
    await user.click(within(sheet).getByRole('button', { name: 'Shtoje programin' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/programi\/editori\//))
    expect((await data.store.all('programs'))[0]).toMatchObject({ name: 'Nga miku', draft: true })
  })

  it('një skedar më i ri thotë fjalinë e vet, edhe në anglisht', async () => {
    const user = userEvent.setup()
    await renderAt('/programet')
    await user.upload(await screen.findByTestId('program-file-input'), file({ ...FILE, version: 2 }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ky skedar është nga një version më i ri i Vrull.')
    act(() => language.set('en'))
    expect(screen.getByRole('alert')).toHaveTextContent('This file comes from a newer version of Vrull.')
    expect(screen.getByRole('button', { name: 'Open a file' })).toBeInTheDocument()
  })
})
