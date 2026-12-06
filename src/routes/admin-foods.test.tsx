import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useParams } from 'react-router'
import { draftFromFood } from '@/catalog/admin'
import { buildIndex } from '@/catalog/search'
import type { CatalogDraftRow, CatalogServerData, CatalogServerRow } from '@/catalog/server-row'
import type { CatalogFood } from '@/catalog/types'
import type { CatalogAdminRemote } from '@/data/catalog-admin'
import { language } from '@/i18n'
import type { ExternalFood } from '@/nutrition/off'

// Cilësimet › Admini › Lista e ushqimeve (V135): versioni, tab-et, kërkimi, USDA, publikimi, pa internet dhe jo-Admini.

const food = (patch: Partial<CatalogFood>): CatalogFood => ({
  id: 'usda-fdc-1',
  nameEn: 'Egg',
  nameSq: 'Vezë',
  nameSqChecked: true,
  group: 'Eggs',
  source: 'usda_foundation',
  license: 'CC0-1.0',
  kcal: 143,
  proteinG: 12.6,
  carbsG: 0.7,
  fatG: 9.5,
  fiberG: 0,
  portions: [],
  alsoIn: [],
  commonRank: null,
  dish: null,
  ...patch,
})
const EGG = food({})
const BREAD = food({ id: 'usda-fdc-2', nameEn: 'Bread', nameSq: 'Bukë', group: 'Bakery' })
const draftRow = (id: string, data: CatalogServerData, status: 'draft' | 'gati'): CatalogDraftRow => ({ id, data, status, created_at: '2026-12-06T10:00:00Z', updated_at: '2026-12-06T10:00:00Z' })

const state = vi.hoisted(() => ({
  admin: true,
  drafts: [] as CatalogDraftRow[],
  published: [] as CatalogServerRow[],
  publish: vi.fn(async (_notes: string | null): Promise<number> => 4),
  saveDraft: vi.fn(async (_id: string, _data: CatalogServerData, _status: string): Promise<void> => undefined),
  usda: vi.fn(async (_query: string): Promise<ExternalFood[]> => []),
  catalogAdmin: null as unknown,
}))

vi.mock('@/catalog/use-catalog', () => ({ useCatalog: () => ({ index: buildIndex([EGG, BREAD]), complete: true, failed: false }) }))
vi.mock('@/data/app-data', async () => {
  const { createCatalogAdmin: create } = await import('@/data/catalog-admin')
  const remote: CatalogAdminRemote = {
    listDrafts: async () => state.drafts,
    getDraft: async (id) => state.drafts.find((row) => row.id === id) ?? null,
    saveDraft: (id, data, status) => state.saveDraft(id, data, status),
    setStatus: async () => undefined,
    deleteDraft: async () => undefined,
    recentPublished: async () => state.published,
    getPublished: async () => null,
    latestVersion: async () => ({ version: 3, publishedAt: '2026-12-04T10:00:00Z', notes: 'Admini: 2 pjata' }),
    publish: (notes) => state.publish(notes),
    uploadPhoto: async () => undefined,
    removePhoto: async () => undefined,
    signedUrl: async () => null,
  }
  return {
    catalogAdmin: create(remote, () => true),
    searchUsda: (query: string) => state.usda(query),
    useAuth: () => ({ status: 'signed_in', userId: 'u', email: null, admin: state.admin }),
  }
})

const published = (id: string, version: number, patch: Partial<CatalogServerData> = {}): CatalogServerRow => ({ ...draftFromFood(food({ id })), ...patch, id, status: 'publikuar', list_version: version, updated_at: '2026-12-04T10:00:00Z' })

function Editor() {
  const { id } = useParams()
  return <h1>Redaktori {id}</h1>
}

async function renderPage() {
  const { AdminFoodsPage } = await import('./admin-foods')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <h1>Cilësimet</h1> },
      { path: '/cilesimet/admin/ushqimet', element: <AdminFoodsPage /> },
      { path: '/cilesimet/admin/ushqimet/:id', element: <Editor /> },
    ],
    { initialEntries: ['/cilesimet', '/cilesimet/admin/ushqimet'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('Lista e ushqimeve (Admini)', () => {
  beforeEach(() => {
    state.admin = true
    state.drafts = [draftRow('usda-fdc-1', draftFromFood(EGG), 'draft'), draftRow('usda-fdc-2', draftFromFood(BREAD), 'gati')]
    state.published = [published('vrull-dish-byrek', 3), published('usda-fdc-9', 2, { deleted_at: '2026-12-01T10:00:00Z' })]
    state.publish.mockReset().mockResolvedValue(4)
    state.saveDraft.mockReset().mockResolvedValue(undefined)
    state.usda.mockReset().mockResolvedValue([])
  })
  afterEach(() => {
    language.set('sq')
    vi.restoreAllMocks()
  })

  it('lart versioni dhe publikimi i fundit; tab-et Drafte · Gati · Të publikuara', async () => {
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByText('Lista v3')).toBeInTheDocument()
    expect(screen.getByText(/Publikimi i fundit më/)).toBeInTheDocument()
    expect(screen.getByText('Admini: 2 pjata')).toBeInTheDocument()
    const draftTab = screen.getByRole('tab', { name: /Drafte/ })
    expect(draftTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: /Vezë/ })).toHaveAttribute('href', '/cilesimet/admin/ushqimet/usda-fdc-1')
    expect(screen.queryByRole('link', { name: /Bukë/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Gati/ }))
    expect(screen.getByRole('link', { name: /Bukë/ })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Të publikuara/ }))
    expect(screen.getByRole('link', { name: /v3/ })).toHaveAttribute('href', '/cilesimet/admin/ushqimet/vrull-dish-byrek')
    expect(screen.getByRole('link', { name: /Hiqet nga lista/ })).toBeInTheDocument()
  })

  it('"Publiko N" del vetëm kur ka "gati"', async () => {
    state.drafts = [draftRow('usda-fdc-1', draftFromFood(EGG), 'draft')]
    await renderPage()
    await screen.findByText('Lista v3')
    expect(screen.queryByRole('button', { name: /^Publiko/ })).not.toBeInTheDocument()
  })

  it('"Kërko në listë" gjen ushqimin e telefonit dhe e hap te redaktori me të njëjtën ID', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await user.type(await screen.findByRole('searchbox', { name: 'Kërko në listë' }), 'buk')
    await user.click(screen.getByRole('link', { name: /Bukë/ }))
    expect(router.state.location.pathname).toBe('/cilesimet/admin/ushqimet/usda-fdc-2')
    expect(await screen.findByRole('heading', { name: 'Redaktori usda-fdc-2' })).toBeInTheDocument()
  })

  it('"Pjatë e re" hap redaktorin me "re"', async () => {
    const user = userEvent.setup()
    const router = await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Pjatë e re' }))
    expect(router.state.location.pathname).toBe('/cilesimet/admin/ushqimet/re')
  })

  it('"Shto nga USDA": vetëm Foundation dhe SR Legacy, ruan draftin usda-fdc-<id> dhe hap redaktorin', async () => {
    const user = userEvent.setup()
    const rice: ExternalFood = { source: 'usda', sourceId: '168936', name: 'Rice, white', brand: null, kcal: 365, proteinG: 7, carbsG: 80, fatG: 0.7, fiberG: 1.3, servingG: null, servingLabel: null, usdaType: 'foundation' }
    const branded: ExternalFood = { ...rice, sourceId: '5', name: 'Branded rice', usdaType: null }
    state.usda.mockResolvedValue([rice, branded])
    const router = await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Shto nga USDA' }))
    const sheet = screen.getByRole('dialog')
    await user.type(within(sheet).getByRole('searchbox', { name: 'Kërko te USDA' }), 'rice')
    await user.click(within(sheet).getByRole('button', { name: 'Kërko' }))
    expect(state.usda).toHaveBeenCalledWith('rice')
    expect(within(sheet).queryByText('Branded rice')).not.toBeInTheDocument()
    await user.click(await within(sheet).findByRole('button', { name: /Rice, white/ }))
    await waitFor(() => expect(state.saveDraft).toHaveBeenCalledTimes(1))
    const [id, data, status] = state.saveDraft.mock.calls[0]
    expect([id, status, data.source, data.source_id]).toEqual(['usda-fdc-168936', 'draft', 'usda_foundation', '168936'])
    await waitFor(() => expect(router.state.location.pathname).toBe('/cilesimet/admin/ushqimet/usda-fdc-168936'))
  })

  it('"Publiko 1" hap fletën me çfarë del dhe shënimin, pastaj thërret publikimin', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Publiko 1' }))
    const sheet = screen.getByRole('dialog', { name: 'Publiko në Listë' })
    expect(within(sheet).getByText(/versionin 4 me 1 ushqim\./)).toBeInTheDocument()
    expect(within(sheet).getByText('Bukë')).toBeInTheDocument()
    await user.type(within(sheet).getByRole('textbox', { name: 'Shënimi i versionit' }), 'Buka e re')
    await user.click(within(sheet).getByRole('button', { name: 'Publiko' }))
    expect(state.publish).toHaveBeenCalledWith('Buka e re')
    expect(await screen.findByText('U publikua versioni 4.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('gabimet e publikimit: nothing_ready rifreskon, not_admin dhe gabim tjetër dalin te flleta', async () => {
    const user = userEvent.setup()
    await renderPage()
    state.publish.mockRejectedValueOnce(new Error('not_admin'))
    await user.click(await screen.findByRole('button', { name: 'Publiko 1' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publiko' }))
    expect(await screen.findByText('Vetëm Admini publikon.')).toBeInTheDocument()
    state.publish.mockRejectedValueOnce(new Error('boom'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publiko' }))
    expect(await screen.findByText('Publikimi nuk u krye. Provo përsëri.')).toBeInTheDocument()
  })

  it('pa internet një gjendje që e thotë; jo-Admini sheh që faqja është e Adminit', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    await renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Lista e ushqimeve hapet vetëm me internet')
    expect(screen.queryByRole('button', { name: 'Pjatë e re' })).not.toBeInTheDocument()
  })

  it('jo-Admini', async () => {
    state.admin = false
    await renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Kjo faqe është vetëm për Adminin.')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('anglisht', async () => {
    language.set('en')
    const user = userEvent.setup()
    await renderPage()
    expect(await screen.findByText('List v3')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Drafts/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Published/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New dish' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publish 1' }))
    expect(within(screen.getByRole('dialog', { name: 'Publish to the list' })).getByText(/version 4 with 1 food\./)).toBeInTheDocument()
  })
})
