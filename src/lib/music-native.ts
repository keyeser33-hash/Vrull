import { Capacitor } from '@capacitor/core'
import { appPlugin as Music } from './app-info-native'
import type { MusicBridge } from './music'

// Plugin-i lokal i app-it: android/app/src/main/java/al/traininghub/app/MusicPlugin.java. I disponueshëm
// vetëm kur ura native e shpall (app-i në Android); në shfletues muzika nuk ofrohet.

export const nativeMusicBridge: MusicBridge = {
  available: () => Capacitor.isPluginAvailable('Music'),
  getAccess: () => Music.getAccess(),
  openAccessSettings: () => Music.openAccessSettings(),
  openAppInfo: () => Music.openAppInfo(),
  getNowPlaying: () => Music.getNowPlaying(),
  control: (options) => Music.control(options),
  openApp: () => Music.openApp(),
  startListening: () => Music.startListening(),
  stopListening: () => Music.stopListening(),
  addListener: (event, listener) => Music.addListener(event, listener),
}
