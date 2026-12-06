import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import type { HeartSample } from './summary'

// Ura me orën (V129–V131, SPEC §0.3o): plugin-i native `WatchPlugin.kt` (pjesa 7a). Provat përdorin `fake-plugin.ts`.

/** connected: ora ka app-in e Vrullit; no_app: ora është lidhur por pa app-in; no_watch: asnjë orë e lidhur; unsupported: web ose pa Google Play Services. */
export type WatchConnection = 'connected' | 'no_app' | 'no_watch' | 'unsupported'

export interface WatchStatus {
  state: WatchConnection
  /** Versioni i app-it të orës (nga `/vrull/hello`); null kur nuk dihet. */
  watchVersion: string | null
}

export interface WatchPlugin {
  status(): Promise<WatchStatus>
  /** "Provo në orë": telefoni dërgon `/vrull/ping` dhe ora dridhet një herë. Refuzon kur ora s'arrihet. */
  ping(): Promise<void>
  /** Mostrat e seancës që ka mbledhur telefoni (nga `/vrull/hr`), nga e para te e fundit. */
  heartRate(options: { sessionId: string }): Promise<{ samples: HeartSample[] }>
  clearHeartRate(options: { sessionId: string }): Promise<void>
  /** Fshin mostrat dhe versionin e orës nga telefoni (llogaria u fshi ose dolën). */
  clearAll(): Promise<void>
  /** Ritmi i fundit sapo vjen nga ora; ngjarja jeton vetëm sa kohë app-i është gjallë. */
  addListener(event: 'heartRate', listener: (sample: { bpm: number; at: number }) => void): Promise<PluginListenerHandle>
}

export const Watch = registerPlugin<WatchPlugin>('Watch')
