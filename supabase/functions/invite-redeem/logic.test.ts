import { type Invite, MAX_ACCOUNTS, parseRedeemRequest, redeemInvite, type RedeemStore } from './logic'

// Hyrja me kod ftese (V84, V85).
const NOW = new Date('2026-12-07T10:00:00Z')
const valid = { code: 'abcd-efgh', email: ' Arbri@Example.com ', password: 'fjalekalim1', name: ' Arbri ' }

function memory(invite: Invite | null, options: { accounts?: number; create?: 'email_taken' | 'failed'; race?: boolean; cardFails?: boolean } = {}) {
  const log: string[] = []
  const store: RedeemStore = {
    findInvite: async () => invite,
    claimInvite: async (id) => {
      log.push(`claim ${id}`)
      return !options.race
    },
    releaseInvite: async (id) => void log.push(`release ${id}`),
    countAccounts: async () => options.accounts ?? 1,
    createAccount: async (email) => {
      log.push(`create ${email}`)
      return options.create ? { error: options.create } : { userId: 'u2' }
    },
    finishInvite: async (id, userId) => void log.push(`finish ${id} ${userId}`),
    saveCard: async (userId, name) => {
      if (options.cardFails) throw new Error('rrjeti')
      log.push(`card ${userId} ${name}`)
    },
  }
  return { store, log }
}
const open: Invite = { id: 'i1', expiresAt: '2026-12-10T10:00:00Z', usedAt: null }

describe('kërkesa', () => {
  it('kodi, emaili dhe emri pastrohen', () => {
    expect(parseRedeemRequest(valid)).toEqual({ code: 'ABCDEFGH', email: 'arbri@example.com', password: 'fjalekalim1', name: 'Arbri' })
  })

  it('kod i gabuar, email i gabuar, emër bosh ose i gjatë, fjalëkalim i shkurtër', () => {
    expect(parseRedeemRequest({ ...valid, code: 'ABCD0FGH' })).toEqual({ error: 'invalid_code' })
    expect(parseRedeemRequest({ ...valid, email: 'arbri' })).toEqual({ error: 'bad_request' })
    expect(parseRedeemRequest({ ...valid, name: '   ' })).toEqual({ error: 'bad_request' })
    expect(parseRedeemRequest({ ...valid, name: 'a'.repeat(25) })).toEqual({ error: 'bad_request' })
    expect(parseRedeemRequest({ ...valid, password: '1234567' })).toEqual({ error: 'weak_password' })
    expect(parseRedeemRequest('kot')).toEqual({ error: 'bad_request' })
  })
})

describe('ftesa → llogari', () => {
  const request = parseRedeemRequest(valid) as Exclude<ReturnType<typeof parseRedeemRequest>, { error: unknown }>

  it('ftesa e hapur: merret, krijohet llogaria, mbyllet ftesa dhe ruhet karta me emrin', async () => {
    const { store, log } = memory(open)
    expect(await redeemInvite(store, request, NOW)).toEqual({ ok: true })
    expect(log).toEqual(['claim i1', 'create arbri@example.com', 'finish i1 u2', 'card u2 Arbri'])
  })

  it('kod që s’ekziston, i përdorur ose i skaduar: asnjë llogari', async () => {
    for (const [invite, error] of [
      [null, 'invalid_code'],
      [{ ...open, usedAt: '2026-12-06T10:00:00Z' }, 'used'],
      [{ ...open, expiresAt: '2026-12-07T10:00:00Z' }, 'expired'],
    ] as const) {
      const { store, log } = memory(invite)
      expect(await redeemInvite(store, request, NOW)).toEqual({ error })
      expect(log).toEqual([])
    }
  })

  it('app-i është plot me 20 llogari', async () => {
    const { store, log } = memory(open, { accounts: MAX_ACCOUNTS })
    expect(await redeemInvite(store, request, NOW)).toEqual({ error: 'full' })
    expect(log).toEqual([])
  })

  it('dy veta me të njëjtin kod: i dyti nuk e merr dot ftesën', async () => {
    const { store, log } = memory(open, { race: true })
    expect(await redeemInvite(store, request, NOW)).toEqual({ error: 'used' })
    expect(log).toEqual(['claim i1'])
  })

  it('emaili ekziston: ftesa lirohet dhe kodi vlen ende', async () => {
    const { store, log } = memory(open, { create: 'email_taken' })
    expect(await redeemInvite(store, request, NOW)).toEqual({ error: 'email_taken' })
    expect(log).toEqual(['claim i1', 'create arbri@example.com', 'release i1'])
  })

  it('karta nuk ruhet: hyrja vazhdon', async () => {
    const { store, log } = memory(open, { cardFails: true })
    expect(await redeemInvite(store, request, NOW)).toEqual({ ok: true })
    expect(log).toEqual(['claim i1', 'create arbri@example.com', 'finish i1 u2'])
  })
})
