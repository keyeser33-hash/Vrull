import { act, render, waitFor } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { db } from '@/data/app-data'
import type { AppPhase } from '@/data/phase'
import { completeOnboarding } from '@/data/profile'
import type { WidgetTap } from './widget-data'
import type { WidgetAction, WidgetSnapshot } from './widget-state'
import { useHomeWidget } from './use-home-widget'

// Widget-i "Vrull sot" (V155) në app: pamja i jepet telefonit kur app-i është gati (ose "Hape Vrullin për të nisur"
// para hapave të parë), gotat e radhës zbatohen me prekjen dhe butoni i widget-it hap Sot ose seancën. Plugin-i
// HomeWidget dhe Capacitor-i imitohen.

const native = vi.hoisted(() => ({
  isNative: true,
  updates: [] as { snapshot: WidgetSnapshot; ack: string[] }[],
  taps: [] as WidgetTap[],
  opens: [] as (WidgetAction | null)[],
  tap: null as (() => void) | null,
  open: null as (() => void) | null,
  pause: null as (() => void) | null,
}))

// Store-i i provës: mbi bazën e app-it, me përdorues dhe orë të fiksuar (e diel 20 dhjetor 2026, 10:00).
const hoisted = vi.hoisted(() => ({ store: null as unknown as import('@/data/store').LocalStore }))
vi.mock('@/data/app-data', async () => {
  const actual = await vi.importActual<typeof import('@/data/app-data')>('@/data/app-data')
  const { createLocalStore } = await import('@/data/store')
  hoisted.store = createLocalStore(actual.db, { userId: () => 'u1', now: () => new Date(2026, 11, 20, 10) })
  return { ...actual, store: hoisted.store }
})

vi.mock('@capacitor/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@capacitor/core')>()),
  Capacitor: { isNativePlatform: () => native.isNative, getPlatform: () => 'android' },
}))

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (event: string, listener: () => void) => {
      if (event === 'pause') native.pause = listener
      return Promise.resolve({ remove: () => {} })
    },
  },
}))

vi.mock('@/lib/home-widget', () => ({
  nativeHomeWidget: {
    update: async (snapshot: WidgetSnapshot, ack: string[]) => {
      native.updates.push({ snapshot, ack })
      native.taps = native.taps.filter((tap) => !ack.includes(tap.id))
    },
    pending: async () => [...native.taps],
    onTap: (listener: () => void) => {
      native.tap = listener
      return () => {}
    },
    consumeOpen: async () => native.opens.shift() ?? null,
    onOpen: (listener: () => void) => {
      native.open = listener
      return () => {}
    },
  },
}))

function Gate({ phase }: { phase: AppPhase }) {
  useHomeWidget(phase)
  return <Outlet />
}

function renderAt(phase: AppPhase, path = '/') {
  const router = createMemoryRouter(
    [
      {
        element: <Gate phase={phase} />,
        children: [
          { path: '/', element: <p>Sot</p> },
          { path: '/progresi', element: <p>Progresi</p> },
          { path: '/seanca', element: <p>Seanca</p> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  const view = render(<RouterProvider router={router} />)
  return { router, view }
}

beforeEach(async () => {
  native.isNative = true
  native.updates = []
  native.taps = []
  native.opens = []
  native.tap = null
  native.open = null
  native.pause = null
  await Promise.all(db.tables.map((table) => table.clear()))
})

describe('widget-i në app', () => {
  it('para hapave të parë: "Hape Vrullin për të nisur", pa prekur gotat e radhës', async () => {
    native.taps = [{ id: 'a', ml: 250, at: new Date(2026, 11, 20, 9).getTime() }]
    renderAt('onboarding')
    await waitFor(() => expect(native.updates).toHaveLength(1))
    expect(native.updates[0].snapshot.frames[0].title).toBe('Hape Vrullin për të nisur')
    expect(native.updates[0].ack).toEqual([])
  })

  it('app-i gati: pamja nga baza; "+250 ml" me app-in të hapur zbatohet dhe hiqet nga radha', async () => {
    const store = hoisted.store
    await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 3, 4, 5, 6, 7], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(2026, 11, 20, 9))
    const view = renderAt('ready')
    await waitFor(() => expect(native.updates.length).toBeGreaterThan(0))
    expect(native.updates[0].snapshot.label).toBe('Vrull sot')
    expect(native.updates[0].snapshot.frames[0].action).toBe('start')
    native.taps = [{ id: 'gota', ml: 250, at: store.now().getTime() }]
    const before = native.updates.length
    act(() => native.tap?.())
    await waitFor(() => expect(native.updates.slice(before).some((update) => update.ack.includes('gota'))).toBe(true))
    expect(native.taps).toEqual([])
    expect((await store.all('water_logs')).map((row) => row.ml)).toEqual([250])
    view.view.unmount()
  })

  it('"Hap" çon te Sot; "Vazhdo" pa seancë të hapur gjithashtu', async () => {
    native.opens = ['open']
    const { router } = renderAt('ready', '/progresi')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await act(() => router.navigate('/progresi'))
    native.opens = ['resume']
    act(() => native.open?.())
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('në shfletues nuk bën asgjë', async () => {
    native.isNative = false
    renderAt('ready')
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(native.updates).toEqual([])
  })
})
