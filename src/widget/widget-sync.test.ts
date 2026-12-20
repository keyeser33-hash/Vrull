import { createDatabase } from '@/data/db'
import { completeOnboarding } from '@/data/profile'
import { appliedLog } from '@/data/reminder-actions'
import { createLocalStore } from '@/data/store'
import { currentI18n } from '@/i18n'
import type { WidgetTap } from './widget-data'
import type { WidgetSnapshot } from './widget-state'
import { createWidgetSync, type HomeWidgetPort, type OpenDeps, openRoute } from './widget-sync'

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

describe('butoni kryesor i widget-it', () => {
  function deps(changes: Partial<Record<keyof OpenDeps, unknown>> = {}) {
    const started: string[] = []
    const value: OpenDeps = {
      openSession: async () => (changes.openSession as string | null | undefined) ?? null,
      canStart: async () => (changes.canStart as boolean | undefined) ?? true,
      needsRestChoice: async () => (changes.needsRestChoice as boolean | undefined) ?? false,
      start: async () => void started.push('start'),
    }
    return { value, started }
  }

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
