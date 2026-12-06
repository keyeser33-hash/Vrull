import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import type { Pose } from '@/data/photos'
import { language } from '@/i18n'
import { weightUnit } from '@/lib/weight-unit'

// Progresi › Fotot › Krahaso (V123) me store të vërtetë: butoni te Fotot, parazgjedhjet (data e parë dhe e
// fundit), pesha e javës poshtë secilës foto, zgjedhja e pozës dhe e datave, rrëshqitësi "Para · Pas", lb dhe
// anglishtja. Fotot lexohen nga telefoni (`_photo_files`), pa rrjet.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const photoApi = await import('@/data/photos')
  const db = createDatabase(`photos-compare-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  Object.assign(data, { store, db })
  // Rrjeti nuk duhet: çdo shkarkim do ta rrëzonte provën.
  const remote = {
    upload: async () => {},
    download: async (): Promise<ArrayBuffer> => {
      throw new Error('pa rrjet')
    },
  }
  return {
    store,
    photos: {
      timeline: () => photoApi.photoTimeline(store, db),
      add: (input: Parameters<typeof photoApi.addPhoto>[2]) => photoApi.addPhoto(store, db, input),
      remove: (id: string) => photoApi.removePhoto(store, db, id),
      data: (photo: { id: string; storagePath: string }) => photoApi.photoData(db, remote, photo),
    },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

// `fmt.unit` vendos hapësirën që nuk thyhet para njësisë.
const nb = (text: string) => text.replace(/ (kg|lb)\b/g, ' $1')

async function addPhotos(entries: [string, Pose][]) {
  const { addPhoto } = await import('@/data/photos')
  for (const [date, pose] of entries) await addPhoto(data.store, data.db, { date, pose, data: new Uint8Array([1, 2, 3]).buffer, width: 1200, height: 1600 })
}

async function reset() {
  const { removePhoto } = await import('@/data/photos')
  for (const row of await data.store.all('progress_photos')) await removePhoto(data.store, data.db, row.id)
  for (const row of await data.store.all('body_measurements')) await data.store.remove('body_measurements', row.id)
}

async function renderAt(path: string) {
  const { PhotosPage } = await import('./photos')
  const { PhotosComparePage } = await import('./photos-compare')
  const router = createMemoryRouter(
    [
      { path: '/progresi/fotot', element: <PhotosPage /> },
      { path: '/progresi/fotot/krahaso', element: <PhotosComparePage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** Përpara: 5 tetor, 2 nëntor, 1 dhjetor; anash vetëm 1 dhjetor. Pesha: java e 5 tetorit 84, java e 1 dhjetorit 80 dhe 81. */
async function seed() {
  const { saveMeasurement } = await import('@/data/progress')
  await addPhotos([
    ['2026-10-05', 'front'],
    ['2026-11-02', 'front'],
    ['2026-12-01', 'front'],
    ['2026-12-01', 'side'],
  ])
  await saveMeasurement(data.store, '2026-10-06', { weight_kg: 84 })
  await saveMeasurement(data.store, '2026-12-02', { weight_kg: 80 })
  await saveMeasurement(data.store, '2026-12-03', { weight_kg: 81 })
}

const captions = (region: HTMLElement) => within(region).getAllByRole('figure').map((figure) => figure.querySelector('figcaption')!.textContent)

describe('Krahaso fotot', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    URL.createObjectURL = () => 'blob:foto'
    URL.revokeObjectURL = () => {}
  })
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    language.set('sq')
    weightUnit.set('kg')
  })

  it('Fotot: "Krahaso" del vetëm kur një pozë ka dy data dhe hap krahasimin', async () => {
    const user = userEvent.setup()
    await addPhotos([
      ['2026-11-02', 'front'],
      ['2026-12-01', 'side'],
    ])
    await renderAt('/progresi/fotot')
    expect(await screen.findByRole('region', { name: 'Fotot e progresit' })).toBeInTheDocument()
    await screen.findByRole('heading', { level: 2, name: /2 nëntor/ })
    expect(screen.queryByRole('link', { name: 'Krahaso' })).toBeNull()
    await addPhotos([['2026-12-01', 'front']])
    await user.click(await screen.findByRole('link', { name: 'Krahaso' }))
    // Fillimisht elementi që vjen nga baza, pastaj kreu.
    expect(await screen.findByLabelText('Data e parë')).toHaveValue('2026-11-02')
    expect(screen.getByRole('heading', { level: 1, name: 'Krahaso fotot' })).toBeInTheDocument()
  })

  it('parazgjedhja: data e parë dhe e fundit krah për krah, me peshën e asaj jave; data e parë ndryshon', async () => {
    await seed()
    await renderAt('/progresi/fotot/krahaso')
    const first = await screen.findByLabelText('Data e parë')
    const second = screen.getByLabelText('Data e dytë')
    expect(first).toHaveValue('2026-10-05')
    expect(second).toHaveValue('2026-12-01')
    // Vetëm "Para" ka dy data: pa zgjedhje poze.
    expect(screen.queryByRole('radio')).toBeNull()
    // Data e parë ka vetëm datat para të dytës; e dyta vetëm ato pas së parës.
    expect(within(first).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual(['2026-10-05', '2026-11-02'])
    expect(within(second).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual(['2026-11-02', '2026-12-01'])
    const sides = screen.getByRole('region', { name: 'Krah për krah' })
    // Java e 1 dhjetorit (30 nëntor – 6 dhjetor): (80 + 81) / 2 = 80,5.
    expect(captions(sides)).toEqual(['5 tetor' + nb('84 kg atë javë'), '1 dhjetor' + nb('80,5 kg atë javë')])
    // Fotot vijnë nga telefoni pas vizatimit: pritet secila.
    expect(await within(sides).findByRole('img', { name: 'Para, 5 tetor' })).toHaveAttribute('src', 'blob:foto')
    expect(await within(sides).findByRole('img', { name: 'Para, 1 dhjetor' })).toBeInTheDocument()

    fireEvent.change(first, { target: { value: '2026-11-02' } })
    // Java e 2 nëntorit pa peshim: vetëm data.
    await waitFor(() => expect(captions(sides)).toEqual(['2 nëntor', '1 dhjetor' + nb('80,5 kg atë javë')]))
    expect(within(second).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual(['2026-12-01'])
  })

  it('"Para · Pas": fotoja e dytë mbi të parën; rrëshqitësi lëviz kufirin', async () => {
    await seed()
    await renderAt('/progresi/fotot/krahaso')
    const overlay = await screen.findByRole('region', { name: 'Para · Pas' })
    const slider = within(overlay).getByRole('slider', { name: 'Sa duket fotoja e dytë' })
    expect(slider).toHaveAttribute('aria-valuetext', '50% e fotos së dytë')
    expect(within(overlay).getByTestId('compare-after')).toHaveStyle({ clipPath: 'inset(0 0 0 50%)' })
    fireEvent.change(slider, { target: { value: '20' } })
    expect(slider).toHaveAttribute('aria-valuetext', '80% e fotos së dytë')
    expect(within(overlay).getByTestId('compare-after')).toHaveStyle({ clipPath: 'inset(0 0 0 20%)' })
    // Të njëjtat dy foto lexohen tashmë te krah-për-krah: këtu `alt=""`, që lexuesi i ekranit të mos i lexojë dy herë.
    await waitFor(() => expect(overlay.querySelectorAll('img')).toHaveLength(2))
    for (const image of overlay.querySelectorAll('img')) expect(image).toHaveAttribute('alt', '')
    expect(within(overlay).queryByRole('img', { name: /Para, / })).toBeNull()
  })

  it('dy poza me dy data: zgjedhja e pozës nis nga data e parë dhe e fundit e saj', async () => {
    const user = userEvent.setup()
    await seed()
    await addPhotos([['2026-11-16', 'side']])
    await renderAt('/progresi/fotot/krahaso')
    const front = await screen.findByRole('radio', { name: 'Para' })
    expect(front).toBeChecked()
    expect(screen.queryByRole('radio', { name: 'Mbrapa' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Anash' }))
    expect(screen.getByLabelText('Data e parë')).toHaveValue('2026-11-16')
    expect(screen.getByLabelText('Data e dytë')).toHaveValue('2026-12-01')
    expect(captions(screen.getByRole('region', { name: 'Krah për krah' }))).toEqual(['16 nëntor', '1 dhjetor' + nb('80,5 kg atë javë')])
  })

  it('pa asnjë pozë me dy data: e thotë', async () => {
    await addPhotos([['2026-12-01', 'front']])
    await renderAt('/progresi/fotot/krahaso')
    expect(await screen.findByText('Duhen të paktën dy data me të njëjtën pozë për krahasim.')).toBeInTheDocument()
  })

  it('në anglisht dhe me lb, pa asnjë tekst shqip', async () => {
    await seed()
    language.set('en')
    weightUnit.set('lb')
    await renderAt('/progresi/fotot/krahaso')
    expect(await screen.findByLabelText('First date')).toHaveValue('2026-10-05')
    expect(screen.getByRole('heading', { level: 1, name: 'Compare photos' })).toBeInTheDocument()
    const sides = screen.getByRole('region', { name: 'Side by side' })
    // 84 kg = 185,2 lb; 80,5 kg = 177,5 lb.
    expect(captions(sides)).toEqual(['5 October' + nb('185.2 lb that week'), '1 December' + nb('177.5 lb that week')])
    const overlay = screen.getByRole('region', { name: 'Before · After' })
    expect(within(overlay).getByRole('slider', { name: 'How much of the second photo shows' })).toHaveAttribute('aria-valuetext', '50% of the second photo')
    await waitFor(() => expect(overlay.querySelectorAll('img')).toHaveLength(2))
    expect(document.body.textContent).not.toMatch(/[ëç]/)
  })
})
