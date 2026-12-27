import { act, render, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { db } from '@/data/app-data'
import type { AppPhase } from '@/data/phase'
import { completeOnboarding } from '@/data/profile'
import { startWorkout } from '@/data/training'
import type { WidgetTap } from './widget-data'
import type { WidgetSnapshot } from './widget-state'
import type { OpenAction } from './widget-sync'
import { useHomeWidget } from './use-home-widget'

// Widget-i "Vrull sot" (V155) në app: pamja i jepet telefonit kur app-i është gati (ose "Hape Vrullin për të nisur"
// para hapave të parë), gotat e radhës zbatohen me prekjen dhe butoni i widget-it hap Sot ose seancën. Plugin-i
// HomeWidget dhe Capacitor-i imitohen.

const native = vi.hoisted(() => ({
  isNative: true,
  updates: [] as { snapshot: WidgetSnapshot; ack: string[] }[],
  taps: [] as WidgetTap[],
  opens: [] as OpenAction[],
  tap: null as (() => void) | null,
  open: null as (() => void) | null,
  pause: null as (() => void) | null,
  resume: null as (() => void) | null,
}))

// Store-i i provës: mbi bazën e app-it, me përdorues dhe orë të fiksuar (e diel 20 dhjetor 2026, 10:00).
const hoisted = vi.hoisted(() => ({ store: null as unknown as import('@/data/store').LocalStore, now: 0 }))
vi.mock('@/data/app-data', async () => {
  const actual = await vi.importActual<typeof import('@/data/app-data')>('@/data/app-data')
  const { createLocalStore } = await import('@/data/store')
  hoisted.store = createLocalStore(actual.db, { userId: () => 'u1', now: () => new Date(hoisted.now) })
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
      if (event === 'resume') native.resume = listener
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

// Radha e njoftimit të seancës (dhe e orës), bosh përveç kur prova e mbush.
const queued = vi.hoisted(() => ({ actions: [] as import('@/lib/session-notification').NotificationAction[] }))
vi.mock('@/lib/session-notification-native', () => ({
  nativeSessionPort: {
    pending: async () => [...queued.actions],
    ack: async (ids: string[]) => {
      queued.actions = queued.actions.filter((action) => !ids.includes(action.id))
    },
  },
}))

// Faza ndryshon gjatë provës si te porta e app-it (hyrja, pastaj gati).
let setPhase: (phase: AppPhase) => void = () => {}
function Gate({ first }: { first: AppPhase }) {
  const [phase, change] = useState(first)
  setPhase = change
  useHomeWidget(phase)
  return <Outlet />
}

function renderAt(phase: AppPhase, path = '/') {
  const router = createMemoryRouter([{ element: <Gate first={phase} />, children: [{ path: '*', element: <p>Ekrani</p> }] }], { initialEntries: [path] })
  const view = render(<RouterProvider router={router} />)
  return { router, view }
}

/** Adresa e hapur, me parametrat. */
const url = (router: ReturnType<typeof renderAt>['router']) => router.state.location.pathname + router.state.location.search
/** Prekja e një shkurtoreje me app-in të hapur: plugin-i e mban veprimin dhe i thotë JS-it. */
const tap = async (action: OpenAction) => {
  native.opens = [action]
  act(() => native.open?.())
  await waitFor(() => expect(native.opens).toEqual([]))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
}
/** Butoni mbrapa i Android-it: një hap në histori. */
const back = (router: ReturnType<typeof renderAt>['router']) => act(() => router.navigate(-1))

const profile = { weightKg: 80, trainingDays: [1, 2, 3, 4, 5, 6, 7], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }
const onboard = () => completeOnboarding(hoisted.store, profile, () => new Date(2026, 11, 20, 9))
const sessions = () => hoisted.store.all('workout_sessions')
/** Një set te seanca, në orën e tanishme të provës; biblioteka e ushtrimeve nuk ngarkohet këtu, ndaj rreshti shkruhet drejt. */
const addSet = (session: string) =>
  hoisted.store.put('set_logs', { session_id: session, exercise_id: crypto.randomUUID(), set_number: 1, weight_kg: 60, reps: 10, is_warmup: false, logged_at: hoisted.store.now().toISOString() })

beforeEach(async () => {
  hoisted.now = new Date(2026, 11, 20, 10).getTime()
  native.isNative = true
  native.updates = []
  native.taps = []
  native.opens = []
  native.tap = null
  native.open = null
  native.pause = null
  native.resume = null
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
    await onboard()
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

  it('"Hap" gjatë kalimit te një faqe tjetër, para se ajo të vizatohet, çon te Sot', async () => {
    const { router } = renderAt('ready', '/')
    await waitFor(() => expect(native.updates.length).toBeGreaterThan(0))
    // Pa `act`: ruteri është te Progresi, React-i ende te Sot.
    const moved = router.navigate('/progresi')
    native.opens = ['open']
    native.open?.()
    await act(async () => {
      await moved
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(router.state.location.pathname).toBe('/')
  })

  it('proteina te "Uji dhe proteina" (V255) hap Ushqimin, edhe me app-in të mbyllur', async () => {
    native.opens = ['nutrition']
    const { router } = renderAt('ready', '/')
    await waitFor(() => expect(router.state.location.pathname).toBe('/ushqimi'))
    await act(() => router.navigate('/ushqimi?data=2026-12-18'))
    native.opens = ['nutrition']
    act(() => native.open?.())
    await waitFor(() => expect(url(router)).toBe('/ushqimi'))
  })

  it('në shfletues nuk bën asgjë', async () => {
    native.isNative = false
    renderAt('ready')
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(native.updates).toEqual([])
  })
})

describe('shkurtoret e ikonës (V193)', () => {
  it('me app-in të mbyllur "Shto ushqim" hap vaktin e çastit, dhe mbrapa kthen te Sot', async () => {
    await onboard()
    native.opens = ['food']
    const { router } = renderAt('ready')
    // Ora 10:00, zgjimi 07:00: vakti i radhës i planit.
    await waitFor(() => expect(url(router)).toMatch(/^\/ushqimi\/shto\/\w+$/))
    const { nutritionDay } = await import('@/data/nutrition')
    const day = await nutritionDay(hoisted.store, '2026-12-20', hoisted.store.now())
    expect(url(router)).toBe(`/ushqimi/shto/${day.next?.meal}`)
    await back(router)
    expect(url(router)).toBe('/')
  })

  it('"Shëno peshën" mbi seancën e hapur e lë seancën siç ishte, dhe mbrapa kthen tek ajo', async () => {
    await onboard()
    const session = await startWorkout(hoisted.store)
    const before = await sessions()
    const { router } = renderAt('ready', '/seanca?lista=1')
    await tap('weigh')
    expect(url(router)).toBe('/progresi/matja')
    await back(router)
    expect(url(router)).toBe('/seanca?lista=1')
    // "Fillo stërvitjen" me seancën përpara: asgjë nuk lëviz dhe nuk niset një e dytë.
    await tap('start')
    expect(url(router)).toBe('/seanca?lista=1')
    expect((await sessions()).map((row) => row.id)).toEqual([session])
    expect(await sessions()).toEqual(before)
  })

  it('e njëjta shkurtore dy herë nuk shton një hyrje të dytë në histori', async () => {
    const { router } = renderAt('ready', '/progresi')
    await tap('photo')
    await tap('photo')
    expect(url(router)).toBe('/progresi/fotot?kamera=front')
    await back(router)
    expect(url(router)).toBe('/progresi')
  })

  it('"Fillo stërvitjen" e nis stërvitjen e sotme dhe hap seancën', async () => {
    await onboard()
    await hoisted.store.writeDevice('rest-notify-choice', 'declined')
    native.opens = ['start']
    const { router } = renderAt('ready')
    await waitFor(() => expect(url(router)).toBe('/seanca'))
    expect(await sessions()).toHaveLength(1)
  })

  it('"Fillo stërvitjen" të nesërmen: seanca e harruar mbyllet si te Sot (V97a) dhe niset ajo e sotmja', async () => {
    await onboard()
    await hoisted.store.writeDevice('rest-notify-choice', 'declined')
    const old = await startWorkout(hoisted.store)
    await addSet(old)
    hoisted.now += 23 * 3_600_000
    const { router } = renderAt('ready', '/progresi')
    await tap('start')
    await waitFor(() => expect(url(router)).toBe('/seanca'))
    const rows = await sessions()
    expect(rows.map((row) => [row.id === old, row.status, row.date]).sort()).toEqual([
      [false, 'in_progress', '2026-12-21'],
      [true, 'completed', '2026-12-20'],
    ])
  })

  it('"Fillo stërvitjen" me një set nga njoftimi ende te radha: seti hyn para se seanca të mbyllet (V247)', async () => {
    await onboard()
    await hoisted.store.writeDevice('rest-notify-choice', 'declined')
    const old = await startWorkout(hoisted.store)
    await addSet(old)
    const [first] = await hoisted.store.where('set_logs', 'session_id', old)
    const at = hoisted.now + 600_000
    queued.actions = [
      { id: 'q1', type: 'save', at, sessionId: old, key: 'k', slotId: String(first.slot_id), exerciseId: String(first.exercise_id), position: 1, setNumber: 9, segment: null, technique: 'none', weightKg: 60, reps: 8, seconds: null, rir: null, restEndsAt: null, restSeconds: null },
    ]
    hoisted.now += 23 * 3_600_000
    const { router } = renderAt('ready', '/progresi')
    await tap('start')
    await waitFor(() => expect(url(router)).toBe('/seanca'))
    expect(await hoisted.store.where('set_logs', 'session_id', old)).toHaveLength(2)
    expect(await hoisted.store.get('workout_sessions', old)).toMatchObject({ status: 'completed', ended_at: new Date(at).toISOString() })
    expect(queued.actions).toEqual([])
  })

  it('"Fillo stërvitjen" mbi një seancë të djeshme pa sete e rinis orën e saj', async () => {
    await onboard()
    const old = await startWorkout(hoisted.store)
    hoisted.now += 23 * 3_600_000
    const { router } = renderAt('ready', '/progresi')
    await tap('start')
    await waitFor(() => expect(url(router)).toBe('/seanca'))
    expect(await sessions()).toMatchObject([{ id: old, status: 'in_progress', date: '2026-12-21', started_at: new Date(hoisted.now).toISOString() }])
  })

  it.each(['signed_out', 'onboarding', 'fetching', 'fetch_failed'] as const)('te faza %s prekja hidhet dhe nuk nis asgjë pas hyrjes', async (phase) => {
    await onboard()
    await hoisted.store.writeDevice('rest-notify-choice', 'declined')
    native.opens = ['start']
    const { router } = renderAt(phase)
    await waitFor(() => expect(native.opens).toEqual([]))
    // Edhe prekjet e tjera sa kohë hyrja është e hapur, qoftë kur ngjarja e plugin-it humbet dhe mbetet kthimi në app.
    await tap('start')
    native.opens = ['start']
    act(() => native.resume?.())
    await waitFor(() => expect(native.opens).toEqual([]))
    act(() => setPhase('ready'))
    await waitFor(() => expect(native.updates.at(-1)?.snapshot.frames[0].action).toBe('start'))
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(url(router)).toBe('/')
    expect(await sessions()).toEqual([])
  })

  it('gjatë leximit të parë prekja pret app-in gati', async () => {
    native.opens = ['weigh']
    const { router } = renderAt('loading')
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(native.opens).toEqual(['weigh'])
    act(() => setPhase('ready'))
    await waitFor(() => expect(url(router)).toBe('/progresi/matja'))
  })
})
