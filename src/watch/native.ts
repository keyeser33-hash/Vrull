import { Capacitor } from '@capacitor/core'
import { Watch, type WatchPlugin } from './plugin'

// Plugin-i i orës vetëm në telefon; në web null: gjendja del "unsupported" dhe asgjë nuk dërgohet.
// Provat e ekraneve e zëvendësojnë këtë modul me plugin-in e rremë (`fake-plugin.ts`).

export function watchPlugin(): WatchPlugin | null {
  return Capacitor.isNativePlatform() ? Watch : null
}
