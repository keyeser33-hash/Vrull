import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'
import type { FakeLocalMusic } from '@/music-local/fake'

// Luajtësi i Vrullit si burim i "Trupi në ritëm" (V137): seanca e vërtetë mbi IndexedDB në memorie, plugin-i `LocalMusic`
// i imituar, plugin-i i muzikës së app-eve të tjera i imituar dhe tempo pa rrjet.

// Ora e fiksuar e sesioneve të imituara (docs/MESIMET.md: pa orën e vërtetë te provat).
const AT = 1_800_000_000_000
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const db = createDatabase(`music-${crypto.randomUUID()}`)
  let clock = AT
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date((clock += 1000)) })
  data.store = store
  data.db = db
  return { store, db, useAppUpdate: () => ({ status: 'idle' }), updater: {}, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

// Plugin-i i imituar (MusicPlugin.java): leja, sesioni që luan dhe kontrollet.
const native = vi.hoisted(() => {
  const listeners = new Set<(event: { session: unknown }) => void>()
  const state = {
    granted: true,
    sdk: 34,
    installer: 'com.google.android.packageinstaller' as string | null,
    session: null as Record<string, unknown> | null,
  }
  const emit = () => listeners.forEach((listener) => listener({ session: state.session }))
  const bridge = {
    available: () => true,
    getAccess: vi.fn(async () => ({ granted: state.granted, sdk: state.sdk, installer: state.installer })),
    openAccessSettings: vi.fn(async () => {}),
    openAppInfo: vi.fn(async () => {}),
    getNowPlaying: vi.fn(async () => ({ session: state.session })),
    control: vi.fn(async (_options: { action: string; positionMs?: number; queueItemId?: number }) => {}),
    openApp: vi.fn(async () => {}),
    startListening: vi.fn(async () => {
      if (!state.granted) throw Object.assign(new Error('Mungon qasja te njoftimet'), { code: 'NO_ACCESS' })
      queueMicrotask(emit)
    }),
    stopListening: vi.fn(async () => {}),
    addListener: vi.fn(async (_event: string, listener: (event: { session: unknown }) => void) => {
      listeners.add(listener)
      return { remove: async () => void listeners.delete(listener) }
    }),
  }
  return { state, bridge, emit }
})
vi.mock('@/lib/music-native', () => ({ nativeMusicBridge: native.bridge }))

const local = vi.hoisted(() => ({ bridge: null as unknown as FakeLocalMusic }))
vi.mock('@/music-local/native', async () => {
  const { createFakeLocalMusic } = await import('@/music-local/fake')
  local.bridge = createFakeLocalMusic()
  return { nativeLocalMusic: local.bridge, localMusicPlugin: () => local.bridge }
})
vi.mock('@/data/song-tempo', () => ({
  findTempo: async (song: { title: string | null }) => (song.title === 'Kënga 1' ? { status: 'found', tempo: { bpm: 132, source: 'getsongbpm', url: 'https://getsongbpm.com/x', at: 1 } } : { status: 'missing' }),
  saveTapTempo: async () => ({ bpm: 100, source: 'tap', url: null, at: 1 }),
}))

const other = (overrides: Record<string, unknown> = {}) => ({
  packageName: 'com.spotify.music',
  appName: 'Spotify',
  title: 'Nga Spotify',
  artist: 'Kaltrina V.',
  durationMs: 188_000,
  canOpen: true,
  state: 'playing',
  speed: 1,
  positionMs: 1000,
  positionAt: AT,
  actions: ['play', 'pause', 'next', 'previous', 'seekTo'],
  queue: { length: -1, title: null, upcoming: [] },
  ...overrides,
})

async function startSession() {
  const { completeOnboarding } = await import('@/data/profile')
  const { startWorkout } = await import('@/data/training')
  await import('@/data/app-data')
  await Promise.all(data.db.tables.map((table) => table.clear()))
  localStorage.clear()
  await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' })
  return startWorkout(data.store)
}

async function renderSession(path = '/seanca') {
  const { appRoutes } = await import('@/router')
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  await screen.findByRole('button', { name: /^(Ruaj setin|Log set)$/ })
  return router
}

async function seedTracks(count: number) {
  const { localLibrary } = await import('@/music-local')
  await localLibrary.clear()
  await localLibrary.add(Array.from({ length: count }, (_, index) => ({ uri: `content://m/${index + 1}`, title: `Kënga ${index + 1}`, artist: index === 0 ? 'Artisti' : null, durationMs: 200_000 })))
}

beforeEach(async () => {
  await import('@/music-local/native')
  native.state.granted = false
  native.state.session = null
  vi.clearAllMocks()
  local.bridge.calls.length = 0
  local.bridge.emit({ status: 'none', index: 0, uri: null, title: null, artist: null, durationMs: null, shuffle: false })
  await startSession()
})

afterEach(() => language.set('sq'))

describe('"Trupi në ritëm" me luajtësin e Vrullit (V137)', () => {
  it('pa leje por me këngë në listë: ikona del, "Luaj muzikën time" nis radhën, dhe burimi është Vrulli me tempon, radhën dhe "Luaj tani"', async () => {
    const user = userEvent.setup()
    await seedTracks(3)
    await renderSession()
    await user.click(await screen.findByRole('button', { name: 'Hap Trupi në ritëm: asnjë app muzike nuk luan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Trupi në ritëm' })
    expect(within(dialog).queryByText('Qasja te njoftimet')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Luaj muzikën time' }))
    expect(await within(dialog).findByText('Luhet te Vrull')).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Kënga 1' })).toBeInTheDocument()
    expect(await within(dialog).findByText('132')).toBeInTheDocument()
    const queue = within(dialog).getByRole('region', { name: 'Pastaj' })
    await user.click(within(queue).getByRole('button', { name: /Luaj tani: Kënga 3/ }))
    await waitFor(() => expect(local.bridge.state).toMatchObject({ index: 2, title: 'Kënga 3' }))
    await user.click(within(dialog).getByRole('button', { name: 'Pauzë' }))
    await waitFor(() => expect(local.bridge.state.status).toBe('paused'))
    expect(native.bridge.control).not.toHaveBeenCalled()
    // "Hap app-in" bëhet "Muzika ime" dhe hap faqen e listës.
    expect(within(dialog).queryByRole('button', { name: /^Hap Vrull/ })).toBeNull()
  })

  it('një app tjetër luan dhe Vrulli është në pauzë: mbetet app-i tjetër; kur Vrulli luan, kalon te ai', async () => {
    native.state.granted = true
    native.state.session = other()
    await seedTracks(2)
    await renderSession('/seanca?ritmi=1')
    const dialog = await screen.findByRole('dialog', { name: 'Trupi në ritëm' })
    expect(await within(dialog).findByText('Luhet te Spotify')).toBeInTheDocument()
    act(() => {
      local.bridge.queue = [
        { uri: 'content://m/1', title: 'Kënga 1', artist: null, durationMs: 200_000 },
        { uri: 'content://m/2', title: 'Kënga 2', artist: null, durationMs: 200_000 },
      ]
      local.bridge.emit({ status: 'paused', index: 0, uri: 'content://m/1', title: 'Kënga 1', artist: null, durationMs: 200_000, positionAt: AT })
    })
    expect(await within(dialog).findByText('Luhet te Spotify')).toBeInTheDocument()
    act(() => local.bridge.emit({ status: 'playing' }))
    expect(await within(dialog).findByText('Luhet te Vrull')).toBeInTheDocument()
  })

  it('pa këngë dhe pa app muzike: "Shto MP3" hap faqen e listës', async () => {
    const user = userEvent.setup()
    native.state.granted = true
    await seedTracks(0)
    const router = await renderSession('/seanca?ritmi=1')
    const dialog = await screen.findByRole('dialog', { name: 'Trupi në ritëm' })
    await user.click(await within(dialog).findByRole('button', { name: 'Shto MP3' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/cilesimet/muzika'))
  })

  it('në anglisht', async () => {
    language.set('en')
    native.state.granted = true
    await seedTracks(1)
    await renderSession('/seanca?ritmi=1')
    const dialog = await screen.findByRole('dialog', { name: 'Body beat' })
    expect(await within(dialog).findByRole('button', { name: 'Play my music' })).toBeInTheDocument()
  })
})
