import { parseCard } from './card'
import { challengeScore, cheersFor, parseChallenge, parseCheer, recentEvents } from './challenge'

const card = (userId: string, name: string, week: unknown, sessions: string[] = [], records: string[] = []) =>
  parseCard({
    user_id: userId,
    name,
    payload: { week, sessions: sessions.map((date) => ({ date, dayName: 'Gjoks', minutes: 50, sets: 20 })), records: records.map((date) => ({ exercise: 'Bench Press', weightKg: 60, reps: 10, e1rmKg: 80, date })) },
  })!

describe('sfida e javës', () => {
  it('rreshti i serverit: lloji dhe numri kontrollohen, emri pritet', () => {
    expect(parseChallenge({ monday: '2026-12-07', kind: 'protein', target: 5, title: '  ' })).toEqual({ monday: '2026-12-07', kind: 'protein', target: 5, title: null })
    expect(parseChallenge({ monday: '2026-12-07', kind: 'water', target: 7, title: 'x'.repeat(60) })?.title).toHaveLength(40)
    expect(parseChallenge({ monday: '2026-12-07', kind: 'kilogramë', target: 5 })).toBeNull()
    expect(parseChallenge({ monday: '2026-12-07', kind: 'food', target: 9 })).toBeNull()
    expect(parseChallenge({ monday: 'dje', kind: 'food', target: 5 })).toBeNull()
  })

  it('pikët: stërvitjet nga karta; ushqimi, proteina, uji dhe rekordet vetëm nga numrat e së njëjtës javë', () => {
    const week = { monday: '2026-12-07', foodDays: 3, proteinDays: 2, waterDays: 9, records: 1, kcal: 3000 }
    const arbri = card('a', 'Arbri', week, ['2026-12-07', '2026-12-08', '2026-11-30'])
    expect(challengeScore(arbri, { kind: 'training' }, '2026-12-07')).toBe(2)
    expect(challengeScore(arbri, { kind: 'food' }, '2026-12-07')).toBe(3)
    expect(challengeScore(arbri, { kind: 'protein' }, '2026-12-07')).toBe(2)
    // Numri jashtë kufirit pritet te 7.
    expect(challengeScore(arbri, { kind: 'water' }, '2026-12-07')).toBe(7)
    expect(challengeScore(arbri, { kind: 'record' }, '2026-12-07')).toBe(1)
    // Numrat e javës së kaluar nuk vlejnë për këtë javë; karta pa numra jep zero.
    expect(challengeScore(arbri, { kind: 'food' }, '2026-12-14')).toBe(0)
    expect(challengeScore(card('d', 'Dea', null), { kind: 'food' }, '2026-12-07')).toBe(0)
    expect(JSON.stringify(arbri.week)).not.toContain('kcal')
  })
})

describe('së fundi dhe Bravo', () => {
  it('ngjarjet e grupit, më të rejat të parat, me çelësin e Bravo-s', () => {
    const events = recentEvents([card('a', 'Arbri', null, ['2026-12-08', '2026-12-07'], ['2026-12-08']), card('d', 'Dea', null, ['2026-12-09'])], 3)
    expect(events.map((event) => `${event.date} ${event.name} ${event.kind}`)).toEqual(['2026-12-09 Dea session', '2026-12-08 Arbri record', '2026-12-08 Arbri session'])
    expect(events[1]).toMatchObject({ subject: 'r|2026-12-08|Bench Press', weightKg: 60, reps: 10 })
    expect(events[2].subject).toBe('s|2026-12-08|Gjoks')
  })

  it('Bravo numërohet për ngjarjen dhe personin e saj', () => {
    const cheers = [{ from_user: 'me', to_user: 'a', subject: 's|2026-12-08|Gjoks' }, { from_user: 'd', to_user: 'a', subject: 's|2026-12-08|Gjoks' }, { from_user: 'me', to_user: 'd', subject: 's|2026-12-08|Gjoks' }, { from_user: 1 }].flatMap((row) => parseCheer(row) ?? [])
    expect(cheers).toHaveLength(3)
    expect(cheersFor(cheers, { userId: 'a', subject: 's|2026-12-08|Gjoks' }, 'me')).toEqual({ count: 2, mine: true })
    expect(cheersFor(cheers, { userId: 'a', subject: 's|2026-12-08|Gjoks' }, 'x')).toEqual({ count: 2, mine: false })
    expect(cheersFor(cheers, { userId: 'a', subject: 'r|2026-12-08|Bench Press' }, 'me')).toEqual({ count: 0, mine: false })
  })
})
