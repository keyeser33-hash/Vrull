import { rankWeek } from '@/friends/card'
import { createDatabase } from './db'
import { type CardPayload, cachedFriends, chooseChallenge, forgetFriend, type FriendsRemote, loadFriends, myCardPayload } from './friends'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from './training'
import { weekGoalsView } from './weekly-goals'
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
  const challenges: { monday: string; kind: string; target: number; title: string | null }[] = []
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
    challenges: async (mondays) => challenges.filter((row) => mondays.includes(row.monday)),
    setChallenge: async (monday, challenge) => {
      if (challenges.some((row) => row.monday === monday)) return false
      challenges.push({ monday, ...challenge })
      return true
    },
    cheers: async () => [{ from_user: ARBRI, to_user: ME, subject: 's|2026-12-07|Gjoks' }],
    cheer: async () => {},
    uncheer: async () => {},
    removed: async () => [],
    removeFriend: async () => {},
    restoreFriend: async () => {},
  }
  return { remote, saved, challenges }
}

describe('karta ime', () => {
  it('pa stërvitje: programi dhe java, asgjë tjetër; pesha dhe ushqimi nuk hyjnë', async () => {
    const { store } = await setup()
    const payload = await myCardPayload(store)
    expect(payload).toEqual({ program: 'Shortcut to Size · Java 0', programme: { name: 'Shortcut to Size', template: 'shortcut_to_size', blockName: 'Java 0', blockWeeks: 1, week: 1, run: 1 }, streakWeeks: 0, recordsTotal: 0, sessions: [], records: [], week: { monday: '2026-12-07', foodDays: 0, proteinDays: 0, waterDays: 0, records: 0 } })
    expect(JSON.stringify(payload)).not.toMatch(/weight_kg|kcal|proteinG|carbs|grams/i)
  })

  it('vargu i kartës është ai i Progresit (V175e): të hënën java e re nuk e zeron', async () => {
    const { store, setClock } = await setup()
    for (const day of [1, 3, 4]) {
      setClock(new Date(2026, 11, day, 18, 0))
      const sessionId = await startWorkout(store)
      const [first] = (await trainingSnapshot(store))!.plan.slots
      await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 50, reps: 10 })
      await finishWorkout(store, sessionId)
    }
    setClock(new Date(2026, 11, 7, 21, 0))
    const { streak } = await weekGoalsView(store)
    expect(streak).toBe(1)
    expect((await myCardPayload(store)).streakWeeks).toBe(streak)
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

  it('kopja mban edhe sfidën e javës (V180); javën tjetër mbetet java e leximit, jo një javë e re me zero', async () => {
    const { store } = await setup()
    localStorage.clear()
    const { remote } = memoryRemote([arbri])
    const view = await loadFriends(remote, store, ME)
    const monday = await chooseChallenge(remote, view, { kind: 'water', target: 6, title: 'Uji' })
    expect(cachedFriends(store, ME)).toMatchObject({ source: 'cached', monday, challenge: { kind: 'water', target: 6, title: 'Uji' }, chosen: true })
    const later = { now: () => new Date(store.now().getTime() + 7 * 86_400_000) }
    const copy = cachedFriends(later, ME)
    expect(copy).toMatchObject({ source: 'cached', monday, readAt: store.now().toISOString(), challenge: { kind: 'water', target: 6 }, chosen: true })
    expect(rankWeek(copy.cards, copy.monday, ME).map((row) => row.count)).toEqual([1])
    // Kopja e një versioni më të vjetër nuk e mban kohën e leximit: javën e thotë karta më e re.
    localStorage.removeItem('vrull.friends.readAt')
    expect(cachedFriends(later, ME)).toMatchObject({ monday, chosen: true })
    // Pa karta s'ka asnjë javë për të treguar: mbetet e sotmja.
    localStorage.clear()
    expect(cachedFriends(later, ME)).toMatchObject({ source: 'empty', monday: '2026-12-14', chosen: false })
  })

  it('kur sfidat nuk vijnë por kartat po, mbetet sfida e kopjes për atë javë; pa të thuhet që s’dihet', async () => {
    const { store, setClock } = await setup()
    localStorage.clear()
    const { remote } = memoryRemote([arbri])
    const silent: FriendsRemote = { ...remote, challenges: () => Promise.reject(new Error('friend_challenges')) }
    expect(await loadFriends(silent, store, ME)).toMatchObject({ source: 'live', challenge: { kind: 'training', target: 4 }, chosen: false, challengeUnknown: true })
    await remote.setChallenge('2026-12-07', { kind: 'water', target: 6, title: 'Uji' })
    expect((await loadFriends(remote, store, ME)).challengeUnknown).toBeUndefined()
    const kept = await loadFriends(silent, store, ME)
    expect(kept).toMatchObject({ source: 'live', challenge: { kind: 'water', target: 6, title: 'Uji' }, chosen: true })
    expect(kept.challengeUnknown).toBeUndefined()
    // Javën tjetër sfida e vjetër nuk vlen më.
    setClock(new Date(2026, 11, 14, 9, 0))
    expect(await loadFriends(silent, store, ME)).toMatchObject({ monday: '2026-12-14', challenge: { kind: 'training' }, chosen: false, challengeUnknown: true })
  })

  it('sesioni i mbaruar dallohet nga serveri që nuk përgjigjet (V180)', async () => {
    const { store } = await setup()
    localStorage.clear()
    const refuse = (message: string): FriendsRemote => ({ ...memoryRemote().remote, cards: () => Promise.reject(new Error(message)) })
    expect(await loadFriends(refuse('signed_out'), store, ME)).toMatchObject({ source: 'empty', signedOut: true })
    expect((await loadFriends(refuse('unreachable'), store, ME)).signedOut).toBeUndefined()
  })

  it('i hequri del nga kopja, dhe data e saj mbetet', async () => {
    const { store } = await setup()
    localStorage.clear()
    await loadFriends(memoryRemote([arbri]).remote, store, ME, 'Andi')
    const { readAt } = cachedFriends(store, ME)
    forgetFriend(ARBRI)
    expect(cachedFriends(store, ME)).toMatchObject({ source: 'cached', readAt, cards: [{ name: 'Andi' }] })
  })

  it('sfida (V89): pa zgjedhje vlen "4 stërvitje"; e para zgjedhje merr këtë javë, e dyta javën tjetër, e treta asnjë', async () => {
    const { store } = await setup()
    const { remote } = memoryRemote([arbri])
    const before = await loadFriends(remote, store, ME)
    expect(before).toMatchObject({ challenge: { kind: 'training', target: 4, title: null }, chosen: false, next: null })
    expect(before.cheers).toEqual([{ fromUser: ARBRI, toUser: ME, subject: 's|2026-12-07|Gjoks' }])
    expect(await chooseChallenge(remote, before, { kind: 'protein', target: 5, title: null })).toBe('2026-12-07')
    const chosen = await loadFriends(remote, store, ME)
    expect(chosen).toMatchObject({ challenge: { kind: 'protein', target: 5 }, chosen: true, next: null })
    expect(await chooseChallenge(remote, chosen, { kind: 'water', target: 7, title: 'Uji çdo ditë' })).toBe('2026-12-14')
    const after = await loadFriends(remote, store, ME)
    expect(after.next).toEqual({ kind: 'water', target: 7, title: 'Uji çdo ditë' })
    expect(await chooseChallenge(remote, after, { kind: 'food', target: 5, title: null })).toBeNull()
  })
})
