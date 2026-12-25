import { clearSentDraft, FEEDBACK_DRAFT_KEY, FEEDBACK_MAX, type FeedbackRemote, listFeedback, markRead, parseFeedback, readDraft, saveDraft, sendFeedback } from './feedback'

// Sugjerimet (V117): dërgimi, lista për adminin, "Shëno si të lexuar".
const ENV = { online: true, version: '0.41.0', lastSync: { status: 'ok', at: '2026-12-07T20:00:00.000Z' } }

function memoryRemote(rows: unknown[] = []) {
  const sent: Parameters<FeedbackRemote['send']>[0][] = []
  const read: { id: string; at: string }[] = []
  let fail: Error | null = null
  const remote: FeedbackRemote = {
    send: async (entry) => {
      if (fail) throw fail
      sent.push(entry)
    },
    list: async () => {
      if (fail) throw fail
      return rows
    },
    markRead: async (id, at) => {
      if (fail) throw fail
      read.push({ id, at })
    },
  }
  return { remote, sent, read, failWith: (error: Error | null) => (fail = error) }
}

describe('dërgimi', () => {
  it('shton vetë versionin dhe gjendjen e fundit të sinkronizimit', async () => {
    const { remote, sent } = memoryRemote()
    expect(await sendFeedback(remote, { kind: 'problem', body: '  Sinkronizimi ngec pas sesionit.  ' }, ENV)).toEqual({ ok: true })
    expect(sent).toEqual([{ kind: 'problem', body: 'Sinkronizimi ngec pas sesionit.', app_version: '0.41.0', diagnostics: { sync: { status: 'ok', at: '2026-12-07T20:00:00.000Z' } } }])
  })

  it('pa sinkronizim të mëparshëm diagnostika e thotë', async () => {
    const { remote, sent } = memoryRemote()
    await sendFeedback(remote, { kind: 'idea', body: 'Një ide e mirë për ekranin' }, { ...ENV, lastSync: null })
    expect(sent[0].diagnostics).toEqual({ sync: null })
  })

  it('teksti 10–1 000 shenja pas heqjes së hapësirave', async () => {
    const { remote, sent } = memoryRemote()
    expect(await sendFeedback(remote, { kind: 'idea', body: '   shkurt   ' }, ENV)).toEqual({ ok: false, problem: 'too_short' })
    expect(await sendFeedback(remote, { kind: 'idea', body: 'a'.repeat(FEEDBACK_MAX + 1) }, ENV)).toEqual({ ok: false, problem: 'too_long' })
    expect(await sendFeedback(remote, { kind: 'idea', body: 'a'.repeat(10) }, ENV)).toEqual({ ok: true })
    expect(await sendFeedback(remote, { kind: 'idea', body: 'a'.repeat(FEEDBACK_MAX) }, ENV)).toEqual({ ok: true })
    expect(sent).toHaveLength(2)
  })

  it('pa internet nuk dërgon asgjë', async () => {
    const { remote, sent } = memoryRemote()
    expect(await sendFeedback(remote, { kind: 'idea', body: 'Një ide e mirë për ekranin' }, { ...ENV, online: false })).toEqual({ ok: false, problem: 'offline' })
    expect(sent).toHaveLength(0)
  })

  it('gabimi i serverit kthehet si "failed"', async () => {
    const { remote, failWith } = memoryRemote()
    failWith(new Error('500'))
    expect(await sendFeedback(remote, { kind: 'idea', body: 'Një ide e mirë për ekranin' }, ENV)).toEqual({ ok: false, problem: 'failed' })
  })
})

describe('lista për adminin', () => {
  const row = (id: string, createdAt: string, extra: Record<string, unknown> = {}) => ({ id, kind: 'idea', body: `Tekst ${id}`, app_version: '0.41.0', diagnostics: {}, created_at: createdAt, read_at: null, ...extra })

  it('më të rejat të parat; rreshtat e dëmtuar anashkalohen', async () => {
    const { remote } = memoryRemote([row('a', '2026-12-05T10:00:00Z'), row('b', '2026-12-07T10:00:00Z', { kind: 'problem', diagnostics: { sync: { status: 'error', at: '2026-12-07T09:00:00Z' } } }), { id: 'x' }, null])
    const result = await listFeedback(remote)
    expect(result.ok && result.items.map((item) => item.id)).toEqual(['b', 'a'])
    expect(result.ok && result.items[0]).toMatchObject({ kind: 'problem', sync: { status: 'error', at: '2026-12-07T09:00:00Z' }, readAt: null })
  })

  it('pa internet, pa leje dhe me gabim', async () => {
    const { remote, failWith } = memoryRemote()
    expect(await listFeedback(remote, false)).toEqual({ ok: false, error: 'offline' })
    failWith(new Error('42501'))
    expect(await listFeedback(remote)).toEqual({ ok: false, error: 'forbidden' })
    failWith(new Error('500'))
    expect(await listFeedback(remote)).toEqual({ ok: false, error: 'failed' })
  })

  it('parseFeedback pret fushat dhe e kthen llojin e panjohur te "idea"', () => {
    const item = parseFeedback(row('a', '2026-12-05T10:00:00Z', { kind: 'tjetër', body: 'x'.repeat(2000), app_version: 'v'.repeat(50), read_at: '2026-12-06T10:00:00Z' }))
    expect(item).toMatchObject({ kind: 'idea', readAt: '2026-12-06T10:00:00Z' })
    expect(item?.body).toHaveLength(FEEDBACK_MAX)
    expect(item?.appVersion).toHaveLength(20)
  })

  it('"Shëno si të lexuar" dërgon orën e dhënë dhe thotë a u pranua', async () => {
    const { remote, read, failWith } = memoryRemote()
    expect(await markRead(remote, 'a', new Date('2026-12-07T21:00:00Z'))).toBe(true)
    expect(read).toEqual([{ id: 'a', at: '2026-12-07T21:00:00.000Z' }])
    failWith(new Error('500'))
    expect(await markRead(remote, 'a', new Date('2026-12-07T21:00:00Z'))).toBe(false)
  })
})

describe('arsyeja e dështimit (V225i)', () => {
  const failing = (message: string): FeedbackRemote => ({ send: async () => Promise.reject(new Error(message)), list: async () => [], markRead: async () => {} })

  it.each([
    ['unreachable', 'unreachable'],
    ['signed_out', 'signed_out'],
    ['23514', 'failed'],
  ])('gabimi "%s" kthehet si "%s"', async (message, problem) => {
    expect(await sendFeedback(failing(message), { kind: 'idea', body: 'Një ide e mirë për ekranin' }, ENV)).toEqual({ ok: false, problem })
  })
})

describe('drafti i sugjerimit në telefon (V225i)', () => {
  const storage = () => {
    const map = new Map<string, string>()
    return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key) }
  }

  it('ruhet ndërsa shkruhet dhe lexohet me llojin e vet; bosh ose i prishur jep draft bosh', () => {
    const phone = storage()
    expect(readDraft(phone)).toEqual({ kind: 'idea', body: '' })
    saveDraft({ kind: 'problem', body: 'Ora ngec' }, phone)
    expect(readDraft(phone)).toEqual({ kind: 'problem', body: 'Ora ngec' })
    saveDraft({ kind: 'problem', body: '' }, phone)
    expect(phone.getItem(FEEDBACK_DRAFT_KEY)).toBeNull()
    phone.setItem(FEEDBACK_DRAFT_KEY, '{')
    expect(readDraft(phone)).toEqual({ kind: 'idea', body: '' })
  })

  it('hiqet pasi dërgohet; një tekst tjetër i shkruar ndërkohë mbetet', () => {
    const phone = storage()
    saveDraft({ kind: 'idea', body: 'i pari' }, phone)
    clearSentDraft('tjetër', phone)
    expect(readDraft(phone).body).toBe('i pari')
    clearSentDraft('i pari', phone)
    expect(readDraft(phone).body).toBe('')
  })
})
