import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import { functionAnswer } from './function-answer'
import { serverDown } from './server-state'

// Kush u përgjigj (V180): funksioni ynë, me fjalën e tij te `error`, ose porta e Supabase-it kur projekti është i ndalur.
const http = (status: number, body: string) => ({ data: null, error: new FunctionsHttpError(new Response(body, { status })) })

describe('përgjigjja e një funksioni', () => {
  beforeEach(() => serverDown.set(false))
  afterEach(() => vi.restoreAllMocks())

  it('përgjigjja dhe gabimet e funksionit kalojnë siç janë, edhe një 502 me fjalën e tij', async () => {
    expect(await functionAnswer({ data: { a: 1 }, error: null })).toEqual({ status: 200, body: { a: 1 } })
    expect(await functionAnswer(http(502, '{"error":"ai_failed","costEur":0.01}'))).toEqual({ status: 502, body: { error: 'ai_failed', costEur: 0.01 } })
    expect(await functionAnswer(http(401, 'pa trup'))).toEqual({ status: 401, body: null })
    expect(await functionAnswer({ data: null, error: new SyntaxError('200 pa JSON') })).toEqual({ status: 502, body: null })
    expect(serverDown.get()).toBe(false)
  })

  it('projekti i ndalur (540, që vjen si 503), çdo 5xx i portës dhe lidhja e humbur janë "pa përgjigje", dhe gjendja e mban mend', async () => {
    const silent = [http(503, 'Project paused'), http(540, ''), http(500, '{"code":"BOOT_ERROR","message":"x"}'), { data: null, error: new FunctionsFetchError(new Error('x')) }, { data: null, error: new FunctionsRelayError(new Response('')) }]
    for (const answer of silent) {
      serverDown.set(false)
      expect(await functionAnswer(answer)).toEqual({ status: null, body: null })
      expect(serverDown.get()).toBe(true)
    }
  })

  it('pa rrjet nuk thuhet asgjë për serverin', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(await functionAnswer({ data: null, error: new FunctionsFetchError(new Error('x')) })).toEqual({ status: null, body: null })
    expect(serverDown.get()).toBe(false)
  })
})
