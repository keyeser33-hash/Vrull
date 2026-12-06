import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import { language } from '@/i18n'
import type { FakeLocalMusic } from '@/music-local/fake'

// Cilësimet › Muzika ime (V137): lista në Dexie, plugin-i `LocalMusic` i imituar, gjendja bosh, shtimi pa dyfishim,
// luajtja, "Nuk gjendet", heqja me "Zhbëj", rreshti te Cilësimet dhe anglishtja.

const mocks = vi.hoisted(() => ({ db: null as unknown as LocalDatabase, bridge: null as unknown as FakeLocalMusic }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  mocks.db = createDatabase(`music-page-${crypto.randomUUID()}`)
  return { db: mocks.db }
})
vi.mock('@/music-local/native', async () => {
  const { createFakeLocalMusic } = await import('@/music-local/fake')
  mocks.bridge = createFakeLocalMusic()
  return { nativeLocalMusic: mocks.bridge, localMusicPlugin: () => mocks.bridge }
})

const track = (n: number, patch: Record<string, unknown> = {}) => ({ uri: `content://m/${n}`, title: `Kënga ${n}`, artist: n === 1 ? 'Kaltrina V.' : null, durationMs: 185_000, ...patch })

async function renderPage() {
  const { MusicLibraryPage } = await import('./settings-music')
  return render(
    <MemoryRouter>
      <MusicLibraryPage />
    </MemoryRouter>,
  )
}

async function seed(...numbers: number[]) {
  const { localLibrary } = await import('@/music-local')
  await localLibrary.add(numbers.map((n) => track(n)))
}

beforeEach(async () => {
  const { localLibrary } = await import('@/music-local')
  await localLibrary.clear()
  const bridge = mocks.bridge
  bridge.calls.length = 0
  bridge.picked = []
  bridge.gone.clear()
  bridge.released.length = 0
  bridge.queue = []
  bridge.emit({ status: 'none', index: 0, uri: null, title: null, artist: null, durationMs: null, shuffle: false })
})

afterEach(() => language.set('sq'))

describe('Muzika ime', () => {
  it('pa këngë: gjendja bosh thotë që skedarët mbeten në telefon dhe ofron dy mënyrat e shtimit', async () => {
    await renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Muzika jote, në telefon' })).toBeInTheDocument()
    expect(screen.getByText('Vrull nuk i ngarkon askund; lexon vetëm titullin, artistin dhe kohëzgjatjen.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shto skedarë' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Shto një dosje' })).toBeEnabled()
  })

  it('shton skedarë pa dyfishim dhe i liston me titullin, artistin dhe kohëzgjatjen', async () => {
    const user = userEvent.setup()
    await renderPage()
    mocks.bridge.picked = [track(1), track(2)]
    await user.click(await screen.findByRole('button', { name: 'Shto skedarë' }))
    expect(await screen.findByText('U shtuan 2 këngë')).toBeInTheDocument()
    const list = screen.getByRole('list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('Kaltrina V. · 3:05')).toBeInTheDocument()
    mocks.bridge.picked = [track(2), track(3)]
    await user.click(screen.getByRole('button', { name: 'Shto një dosje' }))
    expect(await screen.findByText('U shtua 1 këngë')).toBeInTheDocument()
    expect(mocks.bridge.calls).toContain('pickFolder')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(3)
  })

  it('prekja e një kënge e luan nga ajo; kënga që luan dallohet dhe pauza e ndalon', async () => {
    const user = userEvent.setup()
    await seed(1, 2, 3)
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Kënga 2' }))
    await waitFor(() => expect(mocks.bridge.state).toMatchObject({ status: 'playing', index: 1 }))
    expect(mocks.bridge.queue.map((item) => item.title)).toEqual(['Kënga 1', 'Kënga 2', 'Kënga 3'])
    const row = (await screen.findByRole('button', { name: 'Kënga 2' })).closest('li') as HTMLElement
    await waitFor(() => expect(row.querySelector('[data-current]')).not.toBeNull())
    expect(row).toHaveTextContent('Po luan')
    await user.click(screen.getByRole('button', { name: 'Pauzë' }))
    await waitFor(() => expect(mocks.bridge.state.status).toBe('paused'))
    await user.click(screen.getByRole('button', { name: 'Kënga tjetër' }))
    await waitFor(() => expect(mocks.bridge.state.index).toBe(2))
    await user.click(screen.getByRole('button', { name: 'Përziej' }))
    await waitFor(() => expect(mocks.bridge.state.shuffle).toBe(true))
    expect(screen.getByRole('button', { name: 'Përziej, e ndezur' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('skedari që mungon del "Nuk gjendet" dhe nuk luhet', async () => {
    const user = userEvent.setup()
    await seed(1, 2)
    mocks.bridge.gone.add('content://m/2')
    await renderPage()
    expect(await screen.findByText(/Nuk gjendet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kënga 2' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Kënga 1' }))
    await waitFor(() => expect(mocks.bridge.queue.map((item) => item.title)).toEqual(['Kënga 1']))
  })

  it('heq një këngë, lë lejen dhe "Zhbëj" e kthen me leje', async () => {
    const user = userEvent.setup()
    await seed(1, 2)
    await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Hiq Kënga 1' }))
    expect(await screen.findByRole('status')).toHaveTextContent('U hoq Kënga 1')
    expect(mocks.bridge.released).toEqual([])
    expect(screen.queryByRole('button', { name: 'Kënga 1' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Zhbëj' }))
    expect(await screen.findByRole('button', { name: 'Kënga 1' })).toBeInTheDocument()
    const titles = within(screen.getByRole('list')).getAllByRole('listitem').map((item) => item.textContent)
    expect(titles[0]).toContain('Kënga 1')
    expect(mocks.bridge.released).toEqual([])
  })

  it('lejet lirohen kur "Zhbëj" zëvendësohet ose faqja mbyllet', async () => {
    const user = userEvent.setup()
    await seed(1, 2, 3)
    const view = await renderPage()
    await user.click(await screen.findByRole('button', { name: 'Hiq Kënga 1' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Hiq Kënga 2' }))
    await waitFor(() => expect(mocks.bridge.released).toEqual(['content://m/1']))
    view.unmount()
    await waitFor(() => expect(mocks.bridge.released).toEqual(['content://m/1', 'content://m/2']))
  })

  it('kënga pa titull ka emrin e saj', async () => {
    const { localLibrary } = await import('@/music-local')
    await localLibrary.add([track(9, { title: '  ' })])
    await renderPage()
    expect(await screen.findByRole('button', { name: 'Kënga pa titull' })).toBeInTheDocument()
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'My music' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Add files' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a folder' })).toBeInTheDocument()
    expect(screen.getByText('Vrull does not upload them anywhere; it only reads the title, artist and length.')).toBeInTheDocument()
    await act(async () => {
      await seed(1)
    })
    expect(await screen.findByRole('button', { name: 'Remove Kënga 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shuffle' })).toBeInTheDocument()
  })
})

describe('rreshti "Muzika ime" te Cilësimet', () => {
  it('tregon numrin e këngëve dhe hap faqen', async () => {
    await seed(1, 2, 3)
    const { MusicRow } = await import('./settings-music-row')
    render(
      <MemoryRouter>
        <MusicRow />
      </MemoryRouter>,
    )
    const link = await screen.findByRole('link', { name: 'Muzika ime, 3 këngë' })
    expect(link).toHaveAttribute('href', '/cilesimet/muzika')
  })
})
