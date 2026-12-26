import { cardTemplate, cleanName, newInviteCode, normalizeInviteCode, parseCard, rankWeek, showInviteCode, weekCount } from './card'

const card = (userId: string, name: string, dates: string[], streakWeeks = 0) =>
  parseCard({ user_id: userId, name, payload: { program: 'Shortcut to Size · Java 3', streakWeeks, recordsTotal: 2, sessions: dates.map((date) => ({ date, dayName: 'Gjoks', minutes: 50, sets: 27 })), records: [] }, updated_at: '2026-12-09T10:00:00Z' })!

describe('karta e mikut', () => {
  it('rreshti i serverit pastrohet: fusha të panjohura, numra jashtë kufijve dhe data të gabuara bien', () => {
    const parsed = parseCard({
      user_id: 'u1',
      name: '  Arbri  ',
      payload: {
        program: 'x'.repeat(200),
        streakWeeks: -3,
        recordsTotal: 'shumë',
        weightKg: 82,
        sessions: [{ date: '2026-12-07', dayName: 'Gjoks', minutes: 99999, sets: 27, kcal: 3000 }, { date: 'dje', dayName: 'x' }, 'kot', { date: '2026-12-08', dayName: 'Shpinë', minutes: null, sets: 20 }],
        records: [{ exercise: 'Bench Press', weightKg: 60.04, reps: 10, e1rmKg: 80, date: '2026-12-07' }, { exercise: '', date: '2026-12-07' }],
      },
      updated_at: '2026-12-09T10:00:00Z',
    })!
    expect(parsed.name).toBe('Arbri')
    expect(parsed.program).toHaveLength(80)
    expect(parsed).toMatchObject({ streakWeeks: 0, recordsTotal: 0 })
    expect(parsed.sessions).toEqual([
      { date: '2026-12-08', dayName: 'Shpinë', minutes: null, sets: 20 },
      { date: '2026-12-07', dayName: 'Gjoks', minutes: 600, sets: 27 },
    ])
    expect(parsed.records).toEqual([{ exercise: 'Bench Press', weightKg: 60, reps: 10, e1rmKg: 80, date: '2026-12-07' }])
    expect(Object.keys(parsed)).not.toContain('weightKg')
  })

  it('pa emër ose pa përdorues nuk ka kartë', () => {
    expect(parseCard({ user_id: 'u1', name: '   ', payload: {} })).toBeNull()
    expect(parseCard({ name: 'Arbri', payload: {} })).toBeNull()
    expect(parseCard(null)).toBeNull()
    expect(cleanName('a'.repeat(40))).toHaveLength(24)
  })

  it('java numëron vetëm stërvitjet nga e hëna te e diela', () => {
    expect(weekCount(card('u1', 'Arbri', ['2026-12-06', '2026-12-07', '2026-12-13', '2026-12-14']), '2026-12-07')).toBe(2)
  })

  it('renditja: stërvitjet, pastaj vargu, pastaj emri; numri i njëjtë jep vendin e njëjtë', () => {
    const ranked = rankWeek([card('me', 'Andi', ['2026-12-07', '2026-12-08'], 1), card('a', 'Arbri', ['2026-12-07', '2026-12-08', '2026-12-09'], 3), card('d', 'Dea', ['2026-12-07', '2026-12-09'], 2), card('z', 'Zana', [])], '2026-12-07', 'me')
    expect(ranked.map((row) => `${row.rank} ${row.card.name} ${row.count}${row.me ? ' (unë)' : ''}`)).toEqual(['1 Arbri 3', '2 Dea 2', '2 Andi 2 (unë)', '4 Zana 0'])
  })
})

describe('kodi i ftesës', () => {
  it('8 shenja pa shkronja që ngatërrohen; shkruhet me vizë', () => {
    const code = newInviteCode()
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
    expect(showInviteCode('ABCDEFGH')).toBe('ABCD-EFGH')
  })

  it('kodi i mikut pranohet me hapësira, vizë dhe shkronja të vogla; të tjerat jo', () => {
    expect(normalizeInviteCode(' abcd-efgh ')).toBe('ABCDEFGH')
    expect(normalizeInviteCode('abcd efg')).toBeNull()
    expect(normalizeInviteCode('ABCD0FGH')).toBeNull()
    expect(normalizeInviteCode(12345678)).toBeNull()
  })
})

describe('emrat e programit te karta', () => {
  it('hapësira në fund (emër i shkruar nga miku) mbetet; pa shabllon, emrat e Shortcut to Size përkthehen si më parë', () => {
    const parsed = parseCard({ user_id: 'u1', name: 'Arbri', payload: { programme: { name: 'Mass ', blockName: 'Deload ' }, sessions: [{ date: '2026-12-07', dayName: 'Glutes ', sets: 3 }] } })!
    expect([parsed.programme!.name, parsed.programme!.blockName, parsed.sessions[0].dayName]).toEqual(['Mass ', 'Deload ', 'Glutes '])
    expect(cardTemplate(parsed.sessions[0].template)).toBe('shortcut_to_size')
    expect(cardTemplate('ppl_6')).toBe('ppl_6')
  })
})
