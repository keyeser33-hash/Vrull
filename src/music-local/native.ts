import { Capacitor, registerPlugin } from '@capacitor/core'
import type { LocalMusicBridge } from './types'

// Plugin-i lokal i app-it: android/app/src/main/java/al/traininghub/app/LocalMusicPlugin.kt. I disponueshëm vetëm
// kur ura native e shpall (app-i në Android); në shfletues lista nuk luhet.

type NativeLocalMusic = Omit<LocalMusicBridge, 'available'>

const LocalMusic = registerPlugin<NativeLocalMusic>('LocalMusic')

export const nativeLocalMusic: LocalMusicBridge = {
  available: () => Capacitor.isPluginAvailable('LocalMusic'),
  pickFiles: () => LocalMusic.pickFiles(),
  pickFolder: () => LocalMusic.pickFolder(),
  setQueue: (request) => LocalMusic.setQueue(request),
  play: () => LocalMusic.play(),
  pause: () => LocalMusic.pause(),
  next: () => LocalMusic.next(),
  previous: () => LocalMusic.previous(),
  seekTo: (options) => LocalMusic.seekTo(options),
  skipTo: (options) => LocalMusic.skipTo(options),
  setShuffle: (options) => LocalMusic.setShuffle(options),
  stop: () => LocalMusic.stop(),
  getState: () => LocalMusic.getState(),
  checkFiles: (options) => LocalMusic.checkFiles(options),
  releaseFiles: (options) => LocalMusic.releaseFiles(options),
  releaseAll: () => LocalMusic.releaseAll(),
  addListener: (event, listener) => LocalMusic.addListener(event, listener),
}

/** Plugin-i vetëm në telefon; në web null (si `watchPlugin()`). */
export const localMusicPlugin = (): LocalMusicBridge | null => (nativeLocalMusic.available() ? nativeLocalMusic : null)
