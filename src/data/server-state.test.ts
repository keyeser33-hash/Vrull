import { createServerGate, serverDown } from './server-state'

// Porta e serverit (V180): pyet vetëm kur sinkronizimi i fundit nuk mori përgjigje.
describe('porta e serverit', () => {
  beforeEach(() => serverDown.set(false))
  afterEach(() => vi.useRealTimers())

  it('kur serveri u përgjigj herën e fundit, thirrja kalon pa pyetje; pa internet ndalet menjëherë', async () => {
    const probe = vi.fn(async () => true)
    await expect(createServerGate({ probe, isOnline: () => true })()).resolves.toBe(true)
    await expect(createServerGate({ probe, isOnline: () => false })()).resolves.toBe(false)
    expect(probe).not.toHaveBeenCalled()
  })

  it('kur nuk u përgjigj: pyet, dhe "jo" vlen pak sekonda; kur kthehet, gjendja dhe sinkronizimi e marrin vesh', async () => {
    serverDown.set(true)
    let clock = 0
    let up = false
    const probe = vi.fn(async () => up)
    const onBack = vi.fn()
    const answers = createServerGate({ probe, onBack, isOnline: () => true, now: () => clock })
    await expect(answers()).resolves.toBe(false)
    clock = 3000
    await expect(answers()).resolves.toBe(false)
    expect(probe).toHaveBeenCalledOnce()
    clock = 5000
    up = true
    await expect(answers()).resolves.toBe(true)
    expect(onBack).toHaveBeenCalledOnce()
    expect(serverDown.get()).toBe(false)
  })

  it('një server që hesht ose një gabim rrjeti është "jo" pas tre sekondash', async () => {
    vi.useFakeTimers()
    serverDown.set(true)
    const silent = createServerGate({ probe: () => new Promise(() => {}), isOnline: () => true })()
    await vi.advanceTimersByTimeAsync(3000)
    await expect(silent).resolves.toBe(false)
    await expect(createServerGate({ probe: () => Promise.reject(new Error('rrjeti')), isOnline: () => true })()).resolves.toBe(false)
  })
})
