import { createDatabase } from '@/data/db'
import { completeOnboarding } from '@/data/profile'
import { appliedLog } from '@/data/reminder-actions'
import { createLocalStore } from '@/data/store'
import { currentI18n } from '@/i18n'
import type { WidgetTap } from './widget-data'
import type { WidgetSnapshot } from './widget-state'
import { createWidgetSync, type HomeWidgetPort, type OpenAction, type OpenDeps, openRoute, openStep, SHORTCUT_ACTIONS } from './widget-sync'

// Lidhja e widget-it me telefonin (V155): gotat e radhës zbatohen para pamjes, dhe pamja i heq nga radha në të njëjtin
// hap; butoni kryesor hap seancën ose Sot.

const USER = '11111111-1111-4111-8111-111111111111'
const at = (day: number, hours: number) => new Date(2026, 11, day, hours)

function fakePort(taps: WidgetTap[] = []) {
  const updates: { snapshot: WidgetSnapshot; ack: string[] }[] = []
  let queue = [...taps]
  const port: HomeWidgetPort = {
    update: async (snapshot, ack) => {
      updates.push({ snapshot, ack })
      queue = queue.filter((tap) => !ack.includes(tap.id))
    },
    pending: async () => [...queue],
    onTap: () => () => {},
    consumeOpen: async () => null,
    onOpen: () => () => {},
  }
  return { port, updates, queue: () => queue }
}

async function onboarded() {
  const store = createLocalStore(createDatabase(`widget-sync-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(20, 10) })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }, () => at(20, 9))
  return store
}

describe('rifreskimi i widget-it', () => {
  it('gotat e radhës hyjnë te uji dhe hiqen nga radha me pamjen që i ka', async () => {
    const store = await onboarded()
    const { port, updates, queue } = fakePort([{ id: 'a', ml: 250, at: at(20, 9).getTime() }])
    const sync = createWidgetSync({ store, port, i18n: currentI18n, applied: appliedLog() })
    await sync.refresh()
    expect(updates).toHaveLength(1)
    expect(updates[0].ack).toEqual(['a'])
    expect(updates[0].snapshot.frames[0].water).toMatchObject({ totalMl: 250 })
    expect(queue()).toEqual([])
    // Rifreskimet njëri pas tjetrit radhiten: asnjë gotë nuk zbatohet dy herë.
    await Promise.all([sync.refresh(), sync.refresh()])
    expect(updates.map((update) => update.ack)).toEqual([['a'], [], []])
    expect(await store.all('water_logs')).toHaveLength(1)
  })

  it('para hapave të parë: "Hape Vrullin për të nisur", pa prekur radhën', async () => {
    const store = createLocalStore(createDatabase(`widget-sync-${crypto.randomUUID()}`), { userId: () => USER, now: () => at(20, 10) })
    const { port, updates, queue } = fakePort([{ id: 'a', ml: 250, at: at(20, 9).getTime() }])
    await createWidgetSync({ store, port, i18n: currentI18n, applied: appliedLog() }).setup()
    expect(updates[0].snapshot.frames[0]).toMatchObject({ title: 'Hape Vrullin për të nisur', water: null, action: 'open' })
    expect(updates[0].ack).toEqual([])
    expect(queue()).toHaveLength(1)
  })
})

function deps(changes: Partial<Record<keyof OpenDeps, unknown>> = {}) {
  const started: string[] = []
  const value: OpenDeps = {
    openSession: async () => (changes.openSession as string | null | undefined) ?? null,
    canStart: async () => (changes.canStart as boolean | undefined) ?? true,
    needsRestChoice: async () => (changes.needsRestChoice as boolean | undefined) ?? false,
    start: async () => void started.push('start'),
    addFood: async () => '/ushqimi/shto/lunch',
  }
  return { value, started }
}

describe('butoni kryesor i widget-it', () => {
  it('"Fillo" e nis stërvitjen dhe hap seancën', async () => {
    const { value, started } = deps()
    expect(await openRoute('start', value)).toBe('/seanca')
    expect(started).toEqual(['start'])
  })

  it('me seancë të hapur hap seancën pa nisur një të re, edhe nga "Fillo"', async () => {
    const { value, started } = deps({ openSession: 's1' })
    expect(await openRoute('start', value)).toBe('/seanca')
    expect(await openRoute('resume', value)).toBe('/seanca')
    expect(started).toEqual([])
  })

  it('herën e parë (fleta e njoftimeve), pa stërvitje sot ose "Vazhdo" pa seancë: Sot', async () => {
    for (const [action, changes] of [
      ['start', { needsRestChoice: true }],
      ['start', { canStart: false }],
      ['resume', {}],
      ['open', { openSession: 's1' }],
    ] as const) {
      const { value, started } = deps(changes)
      expect(await openRoute(action, value)).toBe('/')
      expect(started).toEqual([])
    }
  })
})

describe('shkurtoret e ikonës (V193)', () => {
  it('ushqimi, pesha dhe fotoja hapin vendin e tyre pa nisur stërvitje, edhe me seancë të hapur', async () => {
    const routes = { food: '/ushqimi/shto/lunch', weigh: '/progresi/matja', photo: '/progresi/fotot?kamera=front' } as const
    for (const openSession of [null, 's1']) {
      for (const action of ['food', 'weigh', 'photo'] as const) {
        const { value, started } = deps({ openSession })
        expect(await openRoute(action, value)).toBe(routes[action])
        expect(started).toEqual([])
      }
    }
  })

  it('çdo shkurtore ka vendin e vet', async () => {
    const opened = await Promise.all(SHORTCUT_ACTIONS.map((action) => openRoute(action, deps().value)))
    expect(new Set(opened).size).toBe(SHORTCUT_ACTIONS.length)
    expect(opened).not.toContain('/')
  })

  it('një veprim i panjohur hap Sot dhe nuk nis stërvitjen', async () => {
    const { value, started } = deps()
    expect(await openRoute('fshi' as OpenAction, value)).toBe('/')
    expect(started).toEqual([])
  })
})

describe('prekja e proteinës te "Uji dhe proteina" (V255)', () => {
  it('hap Ushqimin e sotëm, pa prekur seancën', async () => {
    const { value, started } = deps({ openSession: 's1' })
    expect(await openRoute('nutrition', value)).toBe('/ushqimi')
    expect(started).toEqual([])
    expect(openStep({ pathname: '/ushqimi', search: '?data=2026-12-18' }, '/ushqimi')).toBe('push')
    expect(openStep({ pathname: '/ushqimi', search: '' }, '/ushqimi')).toBe('stay')
  })
})

describe('kalimi te ekrani', () => {
  const at = (url: string) => {
    const [pathname, search = ''] = url.split('?')
    return { pathname, search: search ? `?${search}` : '' }
  }

  it('një ekran tjetër shtohet mbi atë që është hapur', () => {
    expect(openStep(at('/'), '/progresi/matja')).toBe('push')
    expect(openStep(at('/seanca'), '/ushqimi/shto/lunch')).toBe('push')
    expect(openStep(at('/ushqimi/shto/lunch'), '/ushqimi/shto/dinner')).toBe('push')
    expect(openStep(at('/progresi/fotot'), '/progresi/fotot?kamera=front')).toBe('push')
  })

  it('ekrani i hapur mbetet ku ishte, edhe me një fletë mbi të ose me kamerën te një pozë tjetër', () => {
    expect(openStep(at('/'), '/')).toBe('stay')
    expect(openStep(at('/seanca?lista=1'), '/seanca')).toBe('stay')
    expect(openStep(at('/ushqimi/shto/lunch?ndrysho=sasia&ushqimi=f1'), '/ushqimi/shto/lunch')).toBe('stay')
    expect(openStep(at('/progresi/fotot?kamera=front'), '/progresi/fotot?kamera=front')).toBe('stay')
    expect(openStep(at('/progresi/fotot?kamera=side'), '/progresi/fotot?kamera=front')).toBe('stay')
  })

  it('një fletë e hapur zëvendësohet nga ajo e re, pa dy hyrje në histori', () => {
    expect(openStep(at('/progresi/fotot?foto=p1'), '/progresi/fotot?kamera=front')).toBe('replace')
  })

  it('i njëjti ekran për një ditë tjetër nuk vlen për sot', () => {
    expect(openStep(at('/ushqimi/shto/lunch?data=2026-12-18'), '/ushqimi/shto/lunch')).toBe('push')
    expect(openStep(at('/progresi/matja?data=2026-12-18'), '/progresi/matja')).toBe('push')
  })
})
