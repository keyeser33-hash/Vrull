import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { draftFromFood, newDishData } from '@/catalog/admin'
import { buildIndex } from '@/catalog/search'
import type { CatalogDraftRow, CatalogServerData } from '@/catalog/server-row'
import type { CatalogFood } from '@/catalog/types'
import { language } from '@/i18n'
import { installDoubleTapGuard } from '@/lib/double-tap'
import { tap } from '@/test/tap'
import { onTestFinished } from 'vitest'

// Redaktori i ushqimit dhe i pjatës (V135, V136): fushat, kontrolli i makrove, kufijtë e SQL-it, përbërësit, fotografimi
// me udhëzuesin, licenca dhe veprimet.

const food = (patch: Partial<CatalogFood>): CatalogFood => ({
  id: 'usda-fdc-1',
  nameEn: 'Egg, whole',
  nameSq: 'Vezë',
  nameSqChecked: false,
  group: 'Eggs',
  source: 'usda_foundation',
  license: 'CC0-1.0',
  kcal: 143,
  proteinG: 12.6,
  carbsG: 0.7,
  fatG: 9.5,
  fiberG: 0,
  portions: [{ label: '1 large', grams: 50 }],
  alsoIn: [],
  commonRank: null,
  dish: null,
  ...patch,
})
const EGG = food({})
const FLOUR = food({ id: 'usda-fdc-2', nameEn: 'Flour', nameSq: 'Miell', kcal: 364, proteinG: 10, carbsG: 74, fatG: 1, fiberG: 3, group: 'Grains' })

const state = vi.hoisted(() => ({
  admin: true,
  drafts: [] as CatalogDraftRow[],
  saveDraft: vi.fn(async (_id: string, _data: CatalogServerData, _status: string): Promise<void> => undefined),
  deleteDraft: vi.fn(async (_id: string): Promise<void> => undefined),
  uploadPhoto: vi.fn(async (_path: string, _data: ArrayBuffer): Promise<void> => undefined),
  removePhoto: vi.fn(async (_path: string): Promise<void> => undefined),
}))

vi.mock('@/catalog/use-catalog', () => ({ useCatalog: () => ({ index: buildIndex([EGG, FLOUR]), complete: true, failed: false }) }))
vi.mock('@/catalog/admin-photo', () => ({ preparePhoto: async () => new ArrayBuffer(8) }))
vi.mock('@/data/app-data', async () => {
  const { createCatalogAdmin: create } = await import('@/data/catalog-admin')
  return {
    catalogAdmin: create(
      {
        listDrafts: async () => state.drafts,
        getDraft: async (id) => state.drafts.find((row) => row.id === id) ?? null,
        saveDraft: async (id, data, status) => {
          await state.saveDraft(id, data, status)
          state.drafts = [...state.drafts.filter((row) => row.id !== id), { id, data, status: status as 'draft' | 'gati', created_at: '', updated_at: '' }]
        },
        setStatus: async () => undefined,
        deleteDraft: (id) => state.deleteDraft(id),
        recentPublished: async () => [],
        getPublished: async () => null,
        latestVersion: async () => null,
        publish: async () => 1,
        uploadPhoto: (path, data) => state.uploadPhoto(path, data),
        removePhoto: (path) => state.removePhoto(path),
        signedUrl: async () => 'https://example.test/signed.jpg',
      },
      () => true,
    ),
    useAuth: () => ({ status: 'signed_in', userId: 'u', email: null, admin: state.admin }),
  }
})

async function renderPage(path: string) {
  const { AdminFoodPage } = await import('./admin-food')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet/admin/ushqimet', element: <h1>Lista</h1> },
      { path: '/cilesimet/admin/ushqimet/:id', element: <AdminFoodPage /> },
    ],
    { initialEntries: ['/cilesimet/admin/ushqimet', path], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const field = (name: string) => screen.getByRole('textbox', { name })

describe('Redaktori i ushqimit', () => {
  beforeEach(() => {
    state.admin = true
    state.drafts = []
    state.saveDraft.mockClear()
    state.deleteDraft.mockClear()
    state.uploadPhoto.mockClear()
    state.removePhoto.mockClear()
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    language.set('sq')
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('një ushqim i Listës hapet me të dhënat e tij; "Ruaj draftin" krijon draft me të njëjtën ID', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    expect(await screen.findByDisplayValue('Vezë')).toBeInTheDocument()
    expect(field('Emri anglisht')).toHaveValue('Egg, whole')
    expect(field('Kalori')).toHaveValue('143')
    expect(field('Karbohidratet pa fibrat')).toHaveValue('0.7')
    await user.type(field('Emri shqip'), ' e freskët')
    await user.click(screen.getByRole('switch', { name: 'Emri shqip u kontrollua' }))
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findByText('U ruajt.')).toBeInTheDocument()
    expect(state.saveDraft).toHaveBeenCalledTimes(1)
    const [id, data, status] = state.saveDraft.mock.calls[0]
    expect([id, status]).toEqual(['usda-fdc-1', 'draft'])
    expect(data).toMatchObject({ source: 'usda_foundation', source_id: '1', name_sq: 'Vezë e freskët', name_sq_checked: true, kcal: 143, license: 'CC0-1.0' })
  })

  it('dy prekje të shpejta te "Hiq porcionin 1" heqin vetëm një porcion', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    await user.click(screen.getByRole('button', { name: 'Shto porcion' }))
    await user.click(screen.getByRole('button', { name: 'Shto porcion' }))
    onTestFinished(installDoubleTapGuard())
    const first = () => screen.getByRole('button', { name: 'Hiq porcionin 1' })
    await tap(first(), 1000)
    await tap(first(), 1120)
    expect(screen.getAllByRole('button', { name: /^Hiq porcionin / })).toHaveLength(2)
  })

  it('kontrolli i makrove paralajmëron mbi 10% dhe nuk e ndalon ruajtjen', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    expect(screen.getByRole('status')).toHaveTextContent('Kaloritë përputhen me makrot')
    await user.clear(field('Kalori'))
    await user.type(field('Kalori'), '250')
    expect(screen.getByText(/Kaloritë dallojnë mbi 10%/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.saveDraft).toHaveBeenCalledTimes(1))
  })

  it('kufijtë e SQL-it: gabimi del te fusha dhe nuk ruhet', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    await user.clear(field('Kalori'))
    await user.type(field('Kalori'), '960')
    await user.clear(field('Emri anglisht'))
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findByText('Kaloritë duhet të jenë mes 0 dhe 950.')).toBeInTheDocument()
    expect(field('Kalori')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Emri anglisht')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Ndreq gabimet e shënuara')
    expect(state.saveDraft).not.toHaveBeenCalled()
  })

  it('porcionet: shto, gramë mbi 0, hiq', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    await user.click(screen.getByRole('button', { name: 'Shto porcion' }))
    await user.type(screen.getAllByRole('textbox', { name: 'Etiketa anglisht' })[1], '1 cup')
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findAllByText('Gramët duhet të jenë mbi 0.')).not.toHaveLength(0)
    await user.type(screen.getAllByRole('textbox', { name: 'Gramë' })[1], '243')
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.saveDraft).toHaveBeenCalledTimes(1))
    expect(state.saveDraft.mock.calls[0][1].portions).toEqual([
      { label_en: '1 large', label_sq: null, grams: 50 },
      { label_en: '1 cup', label_sq: null, grams: 243 },
    ])
    await user.click(screen.getByRole('button', { name: 'Hiq porcionin 2' }))
    expect(screen.getAllByRole('textbox', { name: 'Gramë' })).toHaveLength(1)
  })

  it('ikona: rrjetë me radio me emër; "Automatike" e kthen', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    const group = screen.getByRole('radiogroup', { name: 'Ikona e ushqimit' })
    expect(within(group).getByRole('radio', { name: 'Automatike' })).toBeChecked()
    await user.click(within(group).getByRole('radio', { name: 'Molle' }))
    expect(within(group).getByRole('radio', { name: 'Molle' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.saveDraft.mock.calls[0]?.[1].icon).toBe('molle'))
  })

  it('"Gati", "Kthe në draft", "Hiq nga lista" dhe "Fshi draftin"', async () => {
    const user = userEvent.setup()
    state.drafts = [{ id: 'usda-fdc-1', data: draftFromFood(EGG), status: 'draft', created_at: '', updated_at: '' }]
    const router = await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    await screen.findByDisplayValue('Vezë')
    await user.click(screen.getByRole('button', { name: 'Gati' }))
    expect(await screen.findByText('U ruajt si gati.')).toBeInTheDocument()
    expect(state.saveDraft.mock.calls[0][2]).toBe('gati')
    await user.click(screen.getByRole('button', { name: 'Kthe në draft' }))
    await waitFor(() => expect(state.saveDraft.mock.calls[1][2]).toBe('draft'))
    await user.click(screen.getByRole('button', { name: 'Hiq nga lista' }))
    await waitFor(() => expect(state.saveDraft.mock.calls[2][1].deleted_at).not.toBeNull())
    expect(await screen.findByRole('button', { name: 'Kthe te lista' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fshi draftin' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fshi draftin' }))
    expect(state.deleteDraft).toHaveBeenCalledWith('usda-fdc-1')
    await waitFor(() => expect(router.state.location.pathname).toBe('/cilesimet/admin/ushqimet'))
  })

  it('pa internet dhe jo-Admini', async () => {
    state.admin = false
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Kjo faqe është vetëm për Adminin.')
    expect(screen.queryByRole('button', { name: 'Ruaj draftin' })).not.toBeInTheDocument()
  })
})

describe('Pjata e re dhe fotoja', () => {
  beforeEach(() => {
    state.admin = true
    state.drafts = []
    state.saveDraft.mockClear()
    state.uploadPhoto.mockClear()
    state.removePhoto.mockClear()
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    language.set('sq')
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  async function fillDish(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByRole('heading', { name: 'Receta' })
    await user.type(field('Emri shqip'), 'Tavë dheu')
    await user.type(field('Emri anglisht'), 'Clay pot casserole')
    await user.click(screen.getByRole('button', { name: 'Shto përbërës' }))
    const sheet = screen.getByRole('dialog')
    await user.type(within(sheet).getByRole('searchbox'), 'miell')
    await user.click(within(sheet).getByRole('button', { name: /Miell/ }))
    await user.click(screen.getByRole('button', { name: 'Shto përbërës' }))
    await user.type(within(screen.getByRole('dialog')).getByRole('searchbox'), 'vez')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Vezë/ }))
    await user.clear(screen.getAllByRole('textbox', { name: 'Gramë' })[0])
    await user.type(screen.getAllByRole('textbox', { name: 'Gramë' })[0], '200')
    await user.type(field('Burimi i recetës: emri'), 'Gatim')
    await user.type(field('Burimi i recetës: titulli'), 'Tavë dheu')
    // Pjata ka të paktën një porcion 1–1000 g.
    await user.click(screen.getByRole('button', { name: 'Shto porcion' }))
    await user.type(field('Etiketa anglisht'), '1 serving')
    await user.type(screen.getAllByRole('textbox', { name: 'Gramë' })[0], '250')
  }

  it('pjata e re: përbërësit nga lista, makrot llogariten, ID vrull-dish-<slug>', async () => {
    const user = userEvent.setup()
    const router = await renderPage('/cilesimet/admin/ushqimet/re')
    await fillDish(user)
    // 200 g miell + 100 g vezë: kcal (728 + 143) / 300 · 100 = 290,3
    expect(field('Kalori')).toHaveValue('290.3')
    // Makrot llogariten nga përbërësit: fushat janë vetëm për lexim.
    expect(field('Kalori')).toHaveAttribute('aria-readonly', 'true')
    expect(field('Kalori')).toHaveAttribute('readonly')
    expect(screen.getByText('Makrot llogariten nga përbërësit dhe nuk shkruhen me dorë.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.saveDraft).toHaveBeenCalledTimes(1))
    const [id, data] = state.saveDraft.mock.calls[0]
    expect(id).toBe('vrull-dish-tave-dheu')
    expect(data).toMatchObject({ source: 'vrull_recipe', source_id: 'tave-dheu', license: 'vrull', kcal: 290.3, recipe_source: 'Gatim, Tavë dheu' })
    expect(data.ingredients).toEqual([
      { text: 'Miell', grams: 200, id: 'usda-fdc-2' },
      { text: 'Vezë', grams: 100, id: 'usda-fdc-1' },
    ])
    await waitFor(() => expect(router.state.location.pathname).toBe('/cilesimet/admin/ushqimet/vrull-dish-tave-dheu'))
  })

  it('përbërës i ndryshuar me një përbërës që mungon te lista: ruajtja refuzon me gabim te ai përbërës', async () => {
    const user = userEvent.setup()
    const dish = newDishData()
    state.drafts = [
      {
        id: 'vrull-dish-tave',
        status: 'draft',
        created_at: '',
        updated_at: '',
        data: {
          ...dish,
          source_id: 'tave',
          name_en: 'Tave',
          portions: [{ label_en: '1 serving', label_sq: null, grams: 200 }],
          ingredients: [
            { text: 'Miell', grams: 200, id: 'usda-fdc-2' },
            { text: 'Diçka e hequr', grams: 100, id: 'usda-fdc-404' },
          ],
          recipe_source: 'Gatim, Tavë',
          recipe: { ...dish.recipe!, source: { label: 'Gatim', title: 'Tavë', url: null } },
        },
      },
    ]
    await renderPage('/cilesimet/admin/ushqimet/vrull-dish-tave')
    await screen.findByRole('heading', { name: 'Receta' })
    await user.clear(screen.getAllByRole('textbox', { name: 'Gramë' })[1])
    await user.type(screen.getAllByRole('textbox', { name: 'Gramë' })[1], '150')
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect((await screen.findAllByText(/makrot nuk llogariten/)).length).toBeGreaterThan(0)
    expect(state.saveDraft).not.toHaveBeenCalled()
  })

  it('ruajtja dështon pas ngarkimit të fotos: skedari i ngarkuar fshihet', async () => {
    const user = userEvent.setup()
    vi.useFakeTimers({ toFake: ['Date'], now: 1733480000000 })
    state.saveDraft.mockRejectedValueOnce(new Error('rrjeti'))
    await renderPage('/cilesimet/admin/ushqimet/re')
    await fillDish(user)
    await user.upload(screen.getByTestId('photo-gallery'), new File(['x'], 'pjata.jpg', { type: 'image/jpeg' }))
    await screen.findByDisplayValue('Vrull')
    await user.click(screen.getByRole('radio', { name: 'E jona' }))
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.removePhoto).toHaveBeenCalledWith('vrull-dish-tave-dheu/1733480000000.jpg'))
  })

  it('një pjatë me një përbërës nuk ruhet', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/re')
    await screen.findByRole('heading', { name: 'Receta' })
    await user.type(field('Emri anglisht'), 'Soup')
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findByText('Një pjatë ka të paktën dy përbërës.')).toBeInTheDocument()
    expect(state.saveDraft).not.toHaveBeenCalled()
  })

  it('"Fotografo pjatën" hap udhëzuesin para kamerës; "Zgjidh foto" pa capture', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/re')
    await screen.findByRole('heading', { name: 'Receta' })
    expect(screen.getByTestId('photo-gallery')).not.toHaveAttribute('capture')
    expect(screen.getByTestId('photo-camera')).toHaveAttribute('capture', 'environment')
    const click = vi.spyOn(screen.getByTestId('photo-camera'), 'click')
    await user.click(screen.getByRole('button', { name: 'Fotografo pjatën' }))
    const guide = screen.getByRole('dialog', { name: 'Si ta fotografosh pjatën' })
    expect(within(guide).getByText('Nga sipër ose në 45°.')).toBeInTheDocument()
    expect(within(guide).getByText('Pjata zë rreth dy të tretat e kornizës.')).toBeInTheDocument()
    expect(within(guide).getByText('Pa tekst e pa duar.')).toBeInTheDocument()
    expect(click).not.toHaveBeenCalled()
    await user.click(within(guide).getByRole('button', { name: 'Hap kamerën' }))
    expect(click).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('foto e re: burimi "Vrull", pa licencë nuk ruhet; me "E jona" ngarkohet te <id>/<ms>.jpg dhe ruhet', async () => {
    const user = userEvent.setup()
    vi.useFakeTimers({ toFake: ['Date'], now: 1733480000000 })
    await renderPage('/cilesimet/admin/ushqimet/re')
    await fillDish(user)
    await user.upload(screen.getByTestId('photo-gallery'), new File(['x'], 'pjata.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByDisplayValue('Vrull')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Fotoja e ruajtur e pjatës' })).toHaveAttribute('src', 'blob:preview')
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findByText('Zgjidh licencën e fotos.')).toBeInTheDocument()
    expect(state.uploadPhoto).not.toHaveBeenCalled()
    expect(state.saveDraft).not.toHaveBeenCalled()
    await user.click(screen.getByRole('radio', { name: 'E jona' }))
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    await waitFor(() => expect(state.saveDraft).toHaveBeenCalledTimes(1))
    expect(state.uploadPhoto.mock.calls[0][0]).toBe('vrull-dish-tave-dheu/1733480000000.jpg')
    expect(state.saveDraft.mock.calls[0][1].photo).toEqual({ path: 'vrull-dish-tave-dheu/1733480000000.jpg', source: 'Vrull', author: null, url: null, license: 'own' })
  })

  it('foto pa burim nuk ruhet', async () => {
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/re')
    await fillDish(user)
    await user.upload(screen.getByTestId('photo-gallery'), new File(['x'], 'pjata.jpg', { type: 'image/jpeg' }))
    await user.clear(await screen.findByRole('textbox', { name: 'Burimi' }))
    await user.click(screen.getByRole('radio', { name: 'CC BY 4.0' }))
    await user.click(screen.getByRole('button', { name: 'Ruaj draftin' }))
    expect(await screen.findByText('Foto pa burim nuk ruhet.')).toBeInTheDocument()
    expect(state.saveDraft).not.toHaveBeenCalled()
  })

  it('fotoja e ruajtur ka pamje paraprake me adresë të nënshkruar; "Hiq foton" e heq', async () => {
    const user = userEvent.setup()
    const saved = { ...draftFromFood(EGG), photo: { path: 'usda-fdc-1/1733480000000.jpg', source: 'Wikimedia Commons', author: 'A', url: null, license: 'CC-BY-4.0' as const } }
    state.drafts = [{ id: 'usda-fdc-1', data: saved, status: 'draft', created_at: '', updated_at: '' }]
    await renderPage('/cilesimet/admin/ushqimet/usda-fdc-1')
    expect(await screen.findByRole('img', { name: 'Fotoja e ruajtur e pjatës' })).toHaveAttribute('src', 'https://example.test/signed.jpg')
    expect(screen.getByRole('radio', { name: 'CC BY 4.0' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Hiq foton' }))
    expect(screen.queryByRole('img', { name: 'Fotoja e ruajtur e pjatës' })).not.toBeInTheDocument()
  })

  it('anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderPage('/cilesimet/admin/ushqimet/re')
    expect(await screen.findByRole('heading', { name: 'Recipe' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Albanian name' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Photograph the dish' }))
    expect(within(screen.getByRole('dialog', { name: 'How to photograph the dish' })).getByText('No text and no hands.')).toBeInTheDocument()
  })
})
