import { registerPlugin } from '@capacitor/core'
import type { MusicBridge } from './music'

// Plugin-i native `Music` (MusicPlugin.java) mban edhe "Info e app-it" të Vrullit në telefon, që e përdorin muzika dhe
// rikujtuesit (V225j). Regjistrohet një herë këtu; muzika e merr nga ky skedar, jo rikujtuesit nga muzika.
export const appPlugin = registerPlugin<Omit<MusicBridge, 'available'>>('Music')

export const openAppInfo = () => appPlugin.openAppInfo()
