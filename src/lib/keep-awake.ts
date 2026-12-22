import { Capacitor, registerPlugin } from '@capacitor/core'
import { useEffect } from 'react'

// Ekrani i ndezur sa kohë është e hapur një pamje që punon pa prekje: shtrirja (V191) dhe kamera e fotove (V192).
// Plugin-i lokal: android/app/src/main/java/al/traininghub/app/KeepAwakePlugin.java. Jashtë telefonit nuk bën asgjë.

interface KeepAwakePlugin {
  set(options: { on: boolean }): Promise<void>
}

const KeepAwake = registerPlugin<KeepAwakePlugin>('KeepAwake')

let holders = 0

function apply() {
  if (Capacitor.isNativePlatform()) void KeepAwake.set({ on: holders > 0 }).catch(() => undefined)
}

/** E mban ekranin ndezur deri sa të thirret funksioni i kthyer (një herë); dy pamje njëkohësisht numërohen. */
export function keepAwake(): () => void {
  holders += 1
  if (holders === 1) apply()
  let held = true
  return () => {
    if (!held) return
    held = false
    holders -= 1
    if (holders === 0) apply()
  }
}

/** Ekrani i ndezur sa kohë `on` është e vërtetë dhe pamja është e hapur. */
export function useKeepAwake(on: boolean) {
  useEffect(() => (on ? keepAwake() : undefined), [on])
}
