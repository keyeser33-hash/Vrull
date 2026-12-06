import { createMusicLibrary } from './library'
import { nativeLocalMusic } from './native'
import { createLocalPlayer } from './player'

// Singleton-ët e "Muzikës sime": lista (Dexie, vetëm në telefon) dhe luajtësi (plugin-i native). Baza merret kur duhet,
// që moduli të mos varet nga `app-data` te provat që nuk e prekin muzikën.

export const localPlayer = createLocalPlayer(nativeLocalMusic)
export const localLibrary = createMusicLibrary(() => import('@/data/app-data').then((module) => module.db), nativeLocalMusic)

// Një skedar që nuk hapet: shënohet "Nuk gjendet" dhe kapërcehet.
localPlayer.onMissing((uri) => void localLibrary.setMissing(uri, true))

export { chooseSource } from './source'
export { VRULL_APP_NAME, VRULL_PACKAGE } from './types'

/** "Luaj muzikën time": gjithë lista nga e para (ose nga `startUri`); skedarët që mungojnë kapërcehen. */
export async function playMyMusic(options: { startUri?: string; shuffle?: boolean } = {}) {
  return localPlayer.playList(await localLibrary.list(), options)
}
