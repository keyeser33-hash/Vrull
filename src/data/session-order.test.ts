import { createDatabase } from './db'
import { applyOrder, dropToday, moveLater, restoreToday, SESSION_ORDER_KEY, sessionOrder } from './session-order'
import { createLocalStore } from './store'

// "Më vonë" dhe "Jo sot" (V171, SPEC §0.3x), pa UI: radha e slotit ruhet në telefon për seancën e hapur dhe
// vendoset mbi planin.

const slot = (slotId: string, position: number, sets = 3, supersetGroup: number | null = null) => ({ slotId, position, sets, supersetGroup })
const PLAN = [slot('a', 1), slot('b', 2, 3, 1), slot('c', 3, 3, 1), slot('d', 4)]
const NONE = new Map<string, number>()
const ids = (slots: { slotId: string }[]) => slots.map((entry) => entry.slotId)
const apply = (later: string[], dropped: string[] = [], done = NONE) => applyOrder(PLAN, { later, dropped }, done)

describe('applyOrder', () => {
  it('pa asgjë plani mbetet', () => {
    expect(ids(apply([]).slots)).toEqual(['a', 'b', 'c', 'd'])
    expect(apply([]).dropped).toEqual([])
  })

  it('"Më vonë" e çon slotin vetëm në fund', () => {
    expect(ids(apply(['a']).slots)).toEqual(['b', 'c', 'd', 'a'])
  })

  it('superset-i shkon i tëri, edhe kur kërkohet nga i dyti', () => {
    expect(ids(apply(['b']).slots)).toEqual(['a', 'd', 'b', 'c'])
    expect(ids(apply(['c']).slots)).toEqual(['a', 'd', 'b', 'c'])
  })

  it('radha e kërkesave ruhet, dhe e dyta e çon sërish pas të tjerëve', () => {
    expect(ids(apply(['a', 'd']).slots)).toEqual(['b', 'c', 'a', 'd'])
    expect(ids(apply(['d', 'a']).slots)).toEqual(['b', 'c', 'd', 'a'])
  })

  it('"Jo sot" pa sete e heq slotin; me sete e mbyll me aq sa ka', () => {
    const empty = apply([], ['a'])
    expect(ids(empty.slots)).toEqual(['b', 'c', 'd'])
    expect(empty.dropped).toEqual([PLAN[0]])
    const partial = apply([], ['a'], new Map([['a', 2]]))
    expect(partial.slots[0]).toMatchObject({ slotId: 'a', sets: 2 })
    expect(partial.dropped).toEqual([PLAN[0]])
  })

  it('teknika e setit të fundit nuk kalon te seti i fundit i bërë (V270f)', () => {
    const plan = [{ ...slot('a', 1), technique: { type: 'drop_set' } }]
    const at = (done: number) => applyOrder(plan, { later: [], dropped: ['a'] }, new Map([['a', done]])).slots[0]
    expect(at(1)).toMatchObject({ sets: 1, technique: { type: 'none' } })
    expect(at(3)).toMatchObject({ sets: 3, technique: { type: 'drop_set' } })
  })

  it('partneri i superset-it vazhdon vetëm; një slot i hequr dhe i çuar më vonë mbetet i hequr', () => {
    expect(ids(apply(['c'], ['b']).slots)).toEqual(['a', 'd', 'c'])
  })

  it('setet mbi planin nuk e rrisin numrin', () => {
    expect(apply([], ['a'], new Map([['a', 7]])).slots[0].sets).toBe(3)
  })
})

describe('radha e seancës në telefon', () => {
  const at = { sessionId: 's1', workout: 'w1' }
  const makeStore = () => createLocalStore(createDatabase(`order-${crypto.randomUUID()}`), { userId: () => 'u', now: () => new Date('2026-12-22T10:00:00Z') })

  it('ruan "Më vonë" dhe "Jo sot", dhe "Kthe" i heq që të dyja', async () => {
    const store = makeStore()
    await moveLater(store, { ...at, slotId: 'a' })
    await moveLater(store, { ...at, slotId: 'd' })
    await moveLater(store, { ...at, slotId: 'a' })
    await dropToday(store, { ...at, slotId: 'b' })
    await dropToday(store, { ...at, slotId: 'b' })
    expect(await sessionOrder(store, 's1', 'w1')).toEqual({ later: ['d', 'a'], dropped: ['b'] })
    await dropToday(store, { ...at, slotId: 'a' })
    await restoreToday(store, { ...at, slotId: 'a' })
    expect(await sessionOrder(store, 's1', 'w1')).toEqual({ later: ['d'], dropped: ['b'] })
  })

  it('seanca ose stërvitja tjetër nuk e merr', async () => {
    const store = makeStore()
    await dropToday(store, { ...at, slotId: 'a' })
    expect(await sessionOrder(store, 's2', 'w1')).toEqual({ later: [], dropped: [] })
    expect(await sessionOrder(store, 's1', 'w2')).toEqual({ later: [], dropped: [] })
    await moveLater(store, { sessionId: 's2', workout: 'w1', slotId: 'd' })
    expect(await sessionOrder(store, 's1', 'w1')).toEqual({ later: [], dropped: [] })
  })

  it('një vlerë e prishur lexohet si bosh', async () => {
    const store = makeStore()
    for (const bad of ['x', 7, null, { sessionId: 's1' }, { sessionId: 's1', workout: 'w1', later: 'a', dropped: {} }]) {
      await store.writeDevice(SESSION_ORDER_KEY, bad)
      expect(await sessionOrder(store, 's1', 'w1')).toEqual({ later: [], dropped: [] })
    }
    await store.writeDevice(SESSION_ORDER_KEY, { sessionId: 's1', workout: 'w1', later: ['a', 3], dropped: [null, 'b'] })
    expect(await sessionOrder(store, 's1', 'w1')).toEqual({ later: ['a'], dropped: ['b'] })
  })
})
