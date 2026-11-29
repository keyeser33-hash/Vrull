// Hyrja me kod ftese (V84, V85; SPEC §0.5 "§3 (Supabase)"): regjistrimet janë të mbyllura, ndaj llogarinë e mikut
// e krijon ky funksion, me çelësin sekret, vetëm kundrejt një ftese të hapur të pronarit.
//
// - verify_jwt i fikur: miku nuk ka ende llogari. Mbrojtja është kodi (8 shenja nga 31, i vlefshëm 7 ditë, një
//   përdorim) dhe kufiri i 20 llogarive.
// - Kërkesa: JSON { code, email, password, name }.
// - Përgjigja 200: { ok: true }; pastaj app-i hyn me emailin dhe fjalëkalimin si zakonisht.
// - Gabimet: 400 bad_request | weak_password, 404 invalid_code, 409 used | email_taken | full, 410 expired,
//   502 failed, 503 not_configured. Emaili dhe fjalëkalimi nuk shkruhen në log.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { parseRedeemRequest, redeemInvite, type RedeemError, type RedeemStore } from './logic.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const STATUS: Record<RedeemError, number> = { bad_request: 400, weak_password: 400, invalid_code: 404, used: 409, email_taken: 409, full: 409, expired: 410, failed: 502 }

function secretKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    if (keys.default) return keys.default
  } catch {
    // Pa çelësat e rinj: mbetet çelësi i vjetër.
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'bad_request' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const secret = secretKey()
  if (!url || !secret) return json({ error: 'not_configured' }, 503)

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  const request = parseRedeemRequest(raw)
  if ('error' in request) return json({ error: request.error }, STATUS[request.error])

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const store: RedeemStore = {
    async findInvite(code) {
      const { data, error } = await admin.from('friend_invites').select('id, expires_at, used_at').eq('code', code).limit(1)
      if (error) throw new Error(`ftesa: ${error.code ?? 'pa kod'}`)
      const row = data?.[0]
      return row ? { id: row.id as string, expiresAt: row.expires_at as string, usedAt: (row.used_at as string | null) ?? null } : null
    },
    async claimInvite(id, at) {
      const { data, error } = await admin.from('friend_invites').update({ used_at: at }).eq('id', id).is('used_at', null).select('id')
      if (error) throw new Error(`marrja: ${error.code ?? 'pa kod'}`)
      return (data?.length ?? 0) === 1
    },
    async releaseInvite(id) {
      await admin.from('friend_invites').update({ used_at: null }).eq('id', id).is('used_by', null)
    },
    async countAccounts() {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
      if (error) throw new Error('llogaritë')
      return data.users.length
    },
    async createAccount(email, password) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      if (error || !data.user) return { error: error?.code === 'email_exists' || error?.status === 422 ? 'email_taken' : 'failed' }
      return { userId: data.user.id }
    },
    async finishInvite(id, userId) {
      const { error } = await admin.from('friend_invites').update({ used_by: userId }).eq('id', id)
      if (error) throw new Error(`mbyllja: ${error.code ?? 'pa kod'}`)
    },
    async saveCard(userId, name) {
      const { error } = await admin.from('friend_cards').upsert({ user_id: userId, name, payload: {} }, { onConflict: 'user_id' })
      if (error) throw new Error(`karta: ${error.code ?? 'pa kod'}`)
    },
  }

  try {
    const result = await redeemInvite(store, request, new Date())
    if ('error' in result) return json({ error: result.error }, STATUS[result.error])
    return json({ ok: true })
  } catch (error) {
    console.error('invite-redeem', error instanceof Error ? error.message : 'gabim')
    return json({ error: 'failed' }, 502)
  }
})
