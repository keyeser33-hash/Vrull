import { useSyncExternalStore } from 'react'
import type { SyncStatus } from './scheduler'

// A përgjigjet serveri i Vrullit (V180). "Pa internet" e thotë telefoni; këtu është rasti tjetër: ka rrjet, por serveri nuk
// përgjigjet (projekti i ndalur, mirëmbajtje). E di sinkronizimi i fundit, dhe ekranet që varen prej tij e thonë para prekjes.

let down = false
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const serverDown = {
  get: () => down,
  set(next: boolean) {
    if (next === down) return
    down = next
    listeners.forEach((listener) => listener())
  },
}

const synced = new Set<() => void>()
/** Thirret pas çdo sinkronizimi të mbaruar me sukses: serveri u përgjigj, dhe kush e priste mund të lexojë përsëri. */
export function onSynced(listener: () => void): () => void {
  synced.add(listener)
  return () => void synced.delete(listener)
}

/**
 * Gjendja pas një lajmi nga planifikuesi. Vetëm një sinkronizim i mbaruar e ndryshon: ai që sapo nisi mban ende rezultatin e
 * mëparshëm, dhe `offline` nuk e provoi serverin.
 */
export function followSync({ syncing, last }: SyncStatus) {
  if (syncing || !last || last.status === 'offline') return
  serverDown.set(last.status === 'unreachable')
  if (last.status === 'ok') synced.forEach((listener) => listener())
}

/** Ka rrjet, por serveri nuk u përgjigj herën e fundit. Pa internet kthen false: atë e thotë rripi "Pa internet". */
export function useServerDown(): boolean {
  const value = useSyncExternalStore(subscribe, serverDown.get, () => false)
  const online = useSyncExternalStore(onLine, () => navigator.onLine, () => true)
  return value && online
}
const onLine = (listener: () => void) => {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

export interface GateOptions {
  /** Një kërkesë e lehtë: true kur serveri u përgjigj. */
  probe: () => Promise<boolean>
  /** Serveri u kthye: sinkronizimi mund të niset. */
  onBack?: () => void
  isOnline?: () => boolean
  now?: () => number
  limitMs?: number
  rememberMs?: number
}

/**
 * Porta para një thirrjeje te serveri: kur sinkronizimi i fundit nuk mori përgjigje, pyet shkurt në vend që thirrja të presë
 * rifreskimin e sesionit deri në gjysmë minute. Një "jo" vlen pak sekonda, që disa thirrje rresht të mos presin secila.
 */
export function createServerGate({ probe, onBack, isOnline = () => navigator.onLine, now = Date.now, limitMs = 3000, rememberMs = 4000 }: GateOptions) {
  let failedAt = Number.NEGATIVE_INFINITY
  return async function answers(): Promise<boolean> {
    if (!isOnline()) return false
    if (!serverDown.get()) return true
    if (now() - failedAt < rememberMs) return false
    let timer: ReturnType<typeof setTimeout> | undefined
    const ok = await Promise.race([
      probe().catch(() => false),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), limitMs)
      }),
    ])
    clearTimeout(timer)
    if (!ok) failedAt = now()
    else {
      serverDown.set(false)
      onBack?.()
    }
    return ok
  }
}
