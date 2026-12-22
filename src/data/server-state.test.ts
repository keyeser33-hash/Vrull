import { createServerGate, followSync, onSynced, serverDown } from './server-state'
import type { SyncResult } from './sync'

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

describe('gjendja nga sinkronizimi', () => {
  beforeEach(() => serverDown.set(false))
  const last = (status: SyncResult['status']): SyncResult => ({ status, at: '2026-12-22T10:00:00.000Z', pushed: 0, pulled: 0, rejected: 0 })

  it('ndryshon vetëm kur një sinkronizim mbaron: i nisuri me rezultatin e vjetër dhe "pa internet" nuk e prekin', () => {
    followSync({ syncing: false, last: last('unreachable') })
    expect(serverDown.get()).toBe(true)
    // Telefoni pa rrjet nuk e provoi serverin.
    followSync({ syncing: false, last: last('offline') })
    expect(serverDown.get()).toBe(true)
    // Sonda tha "po": sinkronizimi që niset mban ende rezultatin e mëparshëm.
    serverDown.set(false)
    followSync({ syncing: true, last: last('unreachable') })
    expect(serverDown.get()).toBe(false)
    followSync({ syncing: false, last: last('unreachable') })
    followSync({ syncing: false, last: last('ok') })
    expect(serverDown.get()).toBe(false)
  })

  it('kush pret serverin e merr vesh çdo sinkronizim të mbaruar me sukses, jo të tjerët', () => {
    const listener = vi.fn()
    const stop = onSynced(listener)
    followSync({ syncing: true, last: last('ok') })
    followSync({ syncing: false, last: last('unreachable') })
    expect(listener).not.toHaveBeenCalled()
    followSync({ syncing: false, last: last('ok') })
    expect(listener).toHaveBeenCalledOnce()
    stop()
    followSync({ syncing: false, last: last('ok') })
    expect(listener).toHaveBeenCalledOnce()
  })
})
