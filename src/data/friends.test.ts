import { createDatabase } from './db'
import { type CardPayload, type FriendsRemote, loadFriends, myCardPayload } from './friends'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from './training'
import { saveWorkoutAfter, workoutAfter } from './workout-after'

// Miqtë, vala 4a (V85–V88). E hënë 07.12.2026, 21:00.
const ME = '11111111-1111-4111-8111-111111111111'
const ARBRI = '22222222-2222-4222-8222-222222222222'

async function setup() {
  let clock = new Date(2026, 11, 7, 21, 0)
  const store = createLocalStore(createDatabase(`friends-${crypto.randomUUID()}`), { userId: () => ME, now: () => clock })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(2026, 11, 1, 8, 0))
  return { store, setClock: (next: Date) => (clock = next) }
}

function memoryRemote(initial: unknown[] = [], fail = false) {
  let rows = [...initial]
  const saved: { userId: string; name: string; payload: CardPayload }[] = []
  const remote: FriendsRemote = {
    cards: async () => {
      if (fail) throw new Error('pa rrjet')
      return rows
    },
    saveCard: async (card) => {
      saved.push(card)
      rows = [...rows.filter((row) => (row as { user_id: string }).user_id !== card.userId), { user_id: card.userId, name: card.name, payload: card.payload, updated_at: '2026-12-07T20:00:00Z' }]
    },
    invites: async () => [],
    createInvite: async () => {},
    removeInvite: async () => {},
    redeem: async () => ({ ok: true }),
  }
  return { remote, saved }
}

describe('karta ime', () => {
  it('pa stërvitje: programi dhe java, asgjë tjetër; pesha dhe ushqimi nuk hyjnë', async () => {
    const { store } = await setup()
    const payload = await myCardPayload(store)
    expect(payload).toEqual({ program: 'Shortcut to Size · Java 0', streakWeeks: 0, recordsTotal: 0, sessions: [], records: [] })
    expect(JSON.stringify(payload)).not.toMatch(/weight_kg|kcal|protein/i)
  })

  it('stërvitja e matur ka minuta; e shënuara më pas jo; seti i parë i një ushtrimi nuk është rekord', async () => {
    const { store, setClock } = await setup()
    const id = await startWorkout(store)
    const snapshot = (await trainingSnapshot(store))!
    await saveSet(store, { sessionId: id, slot: snapshot.plan.slots[0], setNumber: 1, weightKg: 40, reps: 12 })
    setClock(new Date(2026, 11, 7, 21, 50))
    await finishWorkout(store, id)
    setClock(new Date(2026, 11, 8, 21, 0))
    const after = (await workoutAfter(store))!
    await saveWorkoutAfter(store, '2026-12-08', [{ ...after.rows[0], sets: after.rows[0].sets.map((set) => ({ ...set, weightKg: 30, reps: 10 })) }])
    const payload = await myCardPayload(store)
    expect(payload.sessions.map((session) => `${session.date} ${session.dayName} ${session.minutes} ${session.sets}`)).toEqual([
      `2026-12-08 ${after.dayName} null ${after.rows[0].sets.length}`,
      '2026-12-07 Gjoks, triceps, pulpa 50 1',
    ])
    expect(payload).toMatchObject({ recordsTotal: 0, records: [] })
  })
})

describe('hapja e Miqve', () => {
  const arbri = { user_id: ARBRI, name: 'Arbri', payload: { program: 'Shortcut to Size · Java 3', streakWeeks: 3, recordsTotal: 7, sessions: [{ date: '2026-12-07', dayName: 'Shpinë', minutes: 52, sets: 27 }], records: [] }, updated_at: '2026-12-07T08:00:00Z' }

  it('pa emër: lexon grupin, por nuk shkruan kartë', async () => {
    const { store } = await setup()
    const { remote, saved } = memoryRemote([arbri])
    const view = await loadFriends(remote, store, ME)
    expect(view).toMatchObject({ source: 'live', myName: null, monday: '2026-12-07' })
    expect(view.cards.map((card) => card.name)).toEqual(['Arbri'])
    expect(saved).toHaveLength(0)
  })

  it('me emër: shkruan kartën time dhe unë dal te grupi; herën tjetër emri vjen nga serveri', async () => {
    const { store } = await setup()
    const { remote, saved } = memoryRemote([arbri])
    const view = await loadFriends(remote, store, ME, '  Andi  ')
    expect(view.myName).toBe('Andi')
    expect(view.cards.map((card) => card.name).sort()).toEqual(['Andi', 'Arbri'])
    expect(saved[0]).toMatchObject({ userId: ME, name: 'Andi', payload: { program: 'Shortcut to Size · Java 0' } })
    expect((await loadFriends(remote, store, ME)).myName).toBe('Andi')
    expect(saved).toHaveLength(2)
  })

  it('pa internet: kopja e fundit, ose bosh kur s’ka', async () => {
    const { store } = await setup()
    localStorage.clear()
    expect(await loadFriends(memoryRemote([], true).remote, store, ME)).toMatchObject({ source: 'empty', cards: [], myName: null })
    await loadFriends(memoryRemote([arbri]).remote, store, ME, 'Andi')
    const offline = await loadFriends(memoryRemote([], true).remote, store, ME)
    expect(offline).toMatchObject({ source: 'cached', myName: 'Andi' })
    expect(offline.cards).toHaveLength(2)
  })
})
