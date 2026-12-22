import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { CopyFiles } from '@/data/auto-copy'
import { nativeMusicBridge } from './music-native'

// Skedarët e kopjes automatike (V165): Documents/Vrull, që mbetet edhe kur app-i hiqet. Vetëm në telefon me Android 11+:
// atje app-i shkruan, lexon dhe fshin skedarët e vet te Documents pa asnjë leje (`runWithPermission` e Filesystem-it kërkon
// leje vetëm për një shteg pa dosje bazë). Nën API 30 do të kërkohej leja e ruajtjes, ndaj kopja nuk ofrohet fare.

export const COPY_FOLDER = 'Vrull'
const MIN_SDK = 30

const directory = Directory.Documents
const pathOf = (name: string) => `${COPY_FOLDER}/${name}`

export const copyFiles: CopyFiles = {
  async supported() {
    if (!Capacitor.isNativePlatform()) return false
    try {
      // Versionin e Android-it (API) e jep plugin-i i muzikës, pa asnjë leje.
      const { sdk } = await nativeMusicBridge.getAccess()
      return typeof sdk === 'number' && sdk >= MIN_SDK
    } catch {
      return false
    }
  },
  async list() {
    const { files } = await Filesystem.readdir({ path: COPY_FOLDER, directory })
    return files.filter((file) => file.type === 'file').map((file) => file.name)
  },
  async write(name, data) {
    // Pa riemërtim: Android-i e regjistron një skedar të sapombyllur te Documents në sfond, dhe një riemërtim i menjëhershëm lë pas
    // emrin e vjetër te regjistri; shkrimi i radhës me atë emër refuzohet (prova në emulator, API 35).
    try {
      await Filesystem.writeFile({ path: pathOf(name), data, directory, encoding: Encoding.UTF8, recursive: true })
    } catch (error) {
      // Një gjysmë skedari (p.sh. pa vend) nuk duhet të duket si kopje.
      await Filesystem.deleteFile({ path: pathOf(name), directory }).catch(() => {})
      throw error
    }
  },
  async remove(name) {
    await Filesystem.deleteFile({ path: pathOf(name), directory })
  },
}
