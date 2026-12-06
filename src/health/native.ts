import { Capacitor } from '@capacitor/core'
import { HealthConnect, type HealthConnectPlugin } from './plugin'

// Plugin-i i Health Connect vetëm në telefon; në web null, që çdo thirrje e `connection.ts` të mos bëjë asgjë.
// Provat e ekraneve e zëvendësojnë këtë modul me plugin-in e rremë (`fake-plugin.ts`).

export function healthPlugin(): HealthConnectPlugin | null {
  return Capacitor.isNativePlatform() ? HealthConnect : null
}
