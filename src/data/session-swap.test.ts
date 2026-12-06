import { createDatabase } from './db'
import { createLocalStore } from './store'
import { revertToday, SESSION_SWAPS_KEY, sessionSwaps, swapToday } from './session-swap'

// "Vetëm sot" (V111, SPEC §0.3k): ndërrimi i ushtrimit të një sloti vetëm për seancën e hapur, në telefon
// me id-në e seancës dhe çelësin e stërvitjes; pa vlerë në telefon, nga setet e ruajta të seancës.

const USER = '11111111-1111-4111-8111-111111111111'
const WORKOUT = 'faza-1|2|dita-1'
const planned = [
  { slotId: 's1', exerciseId: 'bench' },
  { slotId: 's2', exerciseId: 'incline' },
]

function setup() {
  return createLocalStore(createDatabase(`session-swap-${crypto.randomUUID()}`), { userId: () => USER, now: () => new Date(2026, 11, 7, 18, 0) })
}

const set = (slotId: string | null, exerciseId: string, minute: number) => ({ slotId, exerciseId, loggedAt: new Date(2026, 11, 7, 18, minute).toISOString() })

describe('"Vetëm sot" në telefon (V111)', () => {
  it('ruhet me seancën dhe stërvitjen, dhe lexohet për seancën e hapur', async () => {
    const store = setup()
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', exerciseId: 'db-press' })
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's2', exerciseId: 'pushups' })
    expect(await store.readDevice(SESSION_SWAPS_KEY)).toEqual({ sessionId: 'a', workout: WORKOUT, slots: { s1: 'db-press', s2: 'pushups' } })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [] })).toEqual({ s1: 'db-press', s2: 'pushups' })
  })

  it('pa vlerë në telefon njihet nga ushtrimi i setit të fundit të slotit, kur ndryshon nga plani', async () => {
    const store = setup()
    // Seti i fundit (sipas kohës, jo radhës së listës) i s1 është me Dumbbell Press; s2 me ushtrimin e planit.
    const sets = [set('s1', 'db-press', 12), set('s1', 'bench', 5), set('s2', 'incline', 20), set(null, 'curl', 25)]
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets })).toEqual({ s1: 'db-press' })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [set('s1', 'db-press', 5), set('s1', 'bench', 12)] })).toEqual({})
  })

  it('"Kthe ushtrimin e programit" e zhbën, edhe kur sloti ka sete me ushtrimin e sotëm', async () => {
    const store = setup()
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', exerciseId: 'db-press' })
    await revertToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', programExerciseId: 'bench' })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [set('s1', 'db-press', 5)] })).toEqual({})
  })

  it('vlera e telefonit vendos për slotin e saj; një slot tjetër njihet nga setet', async () => {
    const store = setup()
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', exerciseId: 'machine-press' })
    const sets = [set('s1', 'db-press', 5), set('s2', 'cable-flye', 10)]
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets })).toEqual({ s1: 'machine-press', s2: 'cable-flye' })
  })

  it('një seancë tjetër nuk e merr, as e njëjta seancë për një stërvitje tjetër', async () => {
    const store = setup()
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', exerciseId: 'db-press' })
    expect(await sessionSwaps(store, { sessionId: 'b', workout: WORKOUT, planned, sets: [] })).toEqual({})
    expect(await sessionSwaps(store, { sessionId: 'a', workout: 'faza-1|3|dita-1', planned, sets: [] })).toEqual({})
    // Ndërrimi i seancës tjetër zë vendin e të parës; e para mbetet me setet e saj.
    await swapToday(store, { sessionId: 'b', workout: WORKOUT, slotId: 's2', exerciseId: 'pushups' })
    expect(await sessionSwaps(store, { sessionId: 'b', workout: WORKOUT, planned, sets: [] })).toEqual({ s2: 'pushups' })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [] })).toEqual({})
  })

  it('një vlerë e prishur në telefon nuk prish leximin', async () => {
    const store = setup()
    await store.writeDevice(SESSION_SWAPS_KEY, { sessionId: 'a', workout: WORKOUT, slots: 'jo' })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [] })).toEqual({})
    await swapToday(store, { sessionId: 'a', workout: WORKOUT, slotId: 's1', exerciseId: 'db-press' })
    expect(await sessionSwaps(store, { sessionId: 'a', workout: WORKOUT, planned, sets: [] })).toEqual({ s1: 'db-press' })
  })
})
