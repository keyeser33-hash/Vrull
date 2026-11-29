// Logjika e hyrjes me kod ftese (V84, V85), pa rrjet: kontrolli i kërkesës dhe radha e hapave. `index.ts` jep
// depon e vërtetë (Supabase me çelësin sekret); provat japin një depo në kujtesë.

/** Të njëjtat rregulla si `src/friends/card.ts` (funksioni Edge nuk e importon dot kodin e app-it). */
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const INVITE_LENGTH = 8
const NAME_MAX = 24
export const PASSWORD_MIN = 8
/** Sa llogari mban app-i gjithsej (V11: deri në 20 telefona). */
export const MAX_ACCOUNTS = 20

export interface RedeemRequest {
  code: string
  email: string
  password: string
  name: string
}

export type RedeemError = 'bad_request' | 'weak_password' | 'invalid_code' | 'expired' | 'used' | 'full' | 'email_taken' | 'failed'

export function parseRedeemRequest(raw: unknown): RedeemRequest | { error: RedeemError } {
  if (typeof raw !== 'object' || raw === null) return { error: 'bad_request' }
  const body = raw as Record<string, unknown>
  const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[\s-]/g, '') : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (code.length !== INVITE_LENGTH || ![...code].every((char) => INVITE_ALPHABET.includes(char))) return { error: 'invalid_code' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || name.length < 1 || name.length > NAME_MAX) return { error: 'bad_request' }
  if (password.length < PASSWORD_MIN || password.length > 72) return { error: 'weak_password' }
  return { code, email, password, name }
}

export interface Invite {
  id: string
  expiresAt: string
  usedAt: string | null
}

export interface RedeemStore {
  findInvite(code: string): Promise<Invite | null>
  /** E merr ftesën vetëm nëse është ende e lirë (një UPDATE me kusht); false kur e mori dikush tjetër ndërkohë. */
  claimInvite(id: string, at: string): Promise<boolean>
  releaseInvite(id: string): Promise<void>
  countAccounts(): Promise<number>
  /** Krijon llogarinë me email të konfirmuar; 'email_taken' kur emaili ekziston. */
  createAccount(email: string, password: string): Promise<{ userId: string } | { error: 'email_taken' | 'failed' }>
  finishInvite(id: string, userId: string): Promise<void>
  saveCard(userId: string, name: string): Promise<void>
}

/**
 * Ftesa → llogari. Ftesa merret para se të krijohet llogaria, që dy veta me të njëjtin kod të mos hyjnë të dy;
 * kur llogaria nuk krijohet, ftesa lirohet dhe kodi vlen ende.
 */
export async function redeemInvite(store: RedeemStore, request: RedeemRequest, now: Date): Promise<{ ok: true } | { error: RedeemError }> {
  const invite = await store.findInvite(request.code)
  if (!invite) return { error: 'invalid_code' }
  if (invite.usedAt) return { error: 'used' }
  if (Date.parse(invite.expiresAt) <= now.getTime()) return { error: 'expired' }
  if ((await store.countAccounts()) >= MAX_ACCOUNTS) return { error: 'full' }
  if (!(await store.claimInvite(invite.id, now.toISOString()))) return { error: 'used' }
  const created = await store.createAccount(request.email, request.password)
  if ('error' in created) {
    await store.releaseInvite(invite.id)
    return { error: created.error }
  }
  // Llogaria ekziston dhe ftesa është marrë: një dështim më poshtë nuk e prish hyrjen. Emri vihet edhe nga app-i.
  try {
    await store.finishInvite(invite.id, created.userId)
    await store.saveCard(created.userId, request.name)
  } catch {
    // Llogaria ekziston dhe ftesa u përdor: hyrja vazhdon.
  }
  return { ok: true }
}
