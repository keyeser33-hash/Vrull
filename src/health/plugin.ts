import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'

// Ura me Health Connect (V125, SPEC §0.3n): plugin-i native `HealthConnectPlugin.kt` (pjesa 6a). Kohët janë çaste ISO
// (UTC); ndarja sipas ditës së ushqimit (V46) bëhet te JS-i. Provat përdorin `fake-plugin.ts`, jo këtë.

/** available: gati; not_installed: mungon app-i Health Connect (Android 9–13); update_required: duhet përditësuar; unsupported: Android nën 9. */
export type HealthStatus = 'available' | 'not_installed' | 'update_required' | 'unsupported'

/** Lejet që përdor Vrull, dhe asnjë tjetër. */
export interface HealthPermissions {
  steps: boolean
  sleep: boolean
  restingHeartRate: boolean
  writeExercise: boolean
}

/** Llojet e stërvitjes që shkruhen: forca (seanca) dhe llojet e kardios (V112). */
export type HealthExerciseType = 'strength' | 'walking' | 'running' | 'biking' | 'elliptical' | 'rowing' | 'swimming' | 'stairs' | 'jump_rope' | 'hiking' | 'other'

export interface HealthExercise {
  /** `clientRecordId`: e njëjta id përditëson të njëjtin rresht te Health Connect. */
  id: string
  type: HealthExerciseType
  title: string
  start: string
  end: string
}

export interface HealthConnectPlugin {
  status(): Promise<{ status: HealthStatus }>
  permissions(): Promise<HealthPermissions>
  requestPermissions(): Promise<HealthPermissions>
  /** Cilësimet e Health Connect për këtë app (kur dialogu i lejeve nuk del më). */
  openSettings(): Promise<void>
  /** Faqja e Health Connect te Play (kur mungon ose duhet përditësuar). */
  openInstall(): Promise<void>
  readSteps(options: { start: string; end: string }): Promise<{ steps: number }>
  readSleep(options: { start: string; end: string }): Promise<{ sessions: { start: string; end: string }[] }>
  readRestingHeartRate(options: { start: string; end: string }): Promise<{ samples: { time: string; bpm: number }[] }>
  writeExercise(options: HealthExercise): Promise<void>
  /** Fshin ExerciseSession-in me atë `clientRecordId` (kardio e fshirë nga përdoruesi); vetëm me lejen e shkrimit. */
  deleteExercise(options: { id: string }): Promise<void>
  /**
   * 'rationale': Health Connect hapi faqen e arsyes së lejeve (lidhja e privatësisë te dialogu, ose "Përdorimi i
   * lejeve" në Android 14+); app-i hap Cilësimet › Privatësia. Ngjarja ruhet derisa JS-i të dëgjojë (nisja e app-it).
   */
  addListener(event: 'rationale', listener: () => void): Promise<PluginListenerHandle>
}

export const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnect')
