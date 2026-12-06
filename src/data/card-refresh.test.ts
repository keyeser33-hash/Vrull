import { CARD_REFRESH_GAP_MS, createCardRefresher, syncChangedData } from './card-refresh'

// Rifreskimi i heshtur i kartës sime (V99b), me orë të fiksuar.
function setup(over: { online?: boolean; name?: string | null; fail?: boolean } = {}) {
  let clock = 1_000_000
  const state = { online: over.online ?? true, name: over.name === undefined ? 'Andi' : over.name }
  const published: string[] = []
  const refresher = createCardRefresher({
    now: () => clock,
    isOnline: () => state.online,
    name: () => state.name,
    publish: async (name) => {
      published.push(name)
      if (over.fail) throw new Error('pa rrjet')
    },
  })
  return { refresher, published, state, advance: (ms: number) => (clock += ms) }
}

describe('rifreskimi i kartës pas sinkronizimit', () => {
  it('dërgon kartën me emrin; një e dyta brenda 2 minutave nuk dërgohet, pas 2 minutave po', async () => {
    const { refresher, published, advance } = setup()
    expect(await refresher.notify()).toBe(true)
    advance(CARD_REFRESH_GAP_MS - 1)
    expect(await refresher.notify()).toBe(false)
    advance(1)
    expect(await refresher.notify()).toBe(true)
    expect(published).toEqual(['Andi', 'Andi'])
  })

  it('pa internet nuk bën asgjë dhe nuk e harxhon dritaren; kur kthehet rrjeti dërgon', async () => {
    const { refresher, published, state } = setup({ online: false })
    expect(await refresher.notify()).toBe(false)
    expect(published).toEqual([])
    state.online = true
    expect(await refresher.notify()).toBe(true)
  })

  it('pa emër (pa kartë) nuk dërgon asgjë', async () => {
    const { refresher, published } = setup({ name: null })
    expect(await refresher.notify()).toBe(false)
    expect(published).toEqual([])
  })

  it('një gabim është i heshtur dhe pritet 2 minuta para provës tjetër', async () => {
    const { refresher, published, advance } = setup({ fail: true })
    expect(await refresher.notify()).toBe(false)
    advance(1000)
    expect(await refresher.notify()).toBe(false)
    expect(published).toHaveLength(1)
    advance(CARD_REFRESH_GAP_MS)
    await refresher.notify()
    expect(published).toHaveLength(2)
  })

  it('thirrjet njëkohëshme dërgojnë një herë', async () => {
    const { refresher, published } = setup()
    await Promise.all([refresher.notify(), refresher.notify(), refresher.notify()])
    expect(published).toHaveLength(1)
  })

  it('vetëm një sinkronizim i suksesshëm me ndryshim e shkakton', () => {
    expect(syncChangedData({ status: 'ok', pushed: 1, pulled: 0 })).toBe(true)
    expect(syncChangedData({ status: 'ok', pushed: 0, pulled: 3 })).toBe(true)
    expect(syncChangedData({ status: 'ok', pushed: 0, pulled: 0 })).toBe(false)
    expect(syncChangedData({ status: 'offline', pushed: 0, pulled: 0 })).toBe(false)
    expect(syncChangedData({ status: 'error', pushed: 2, pulled: 0 })).toBe(false)
    expect(syncChangedData(undefined)).toBe(false)
  })
})
