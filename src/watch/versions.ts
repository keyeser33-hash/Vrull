import { compareVersions } from '@/update/updater'

// Versioni i app-it të orës kundrejt atij të telefonit (V129): APK-ja e orës nuk përditësohet brenda app-it, ndaj
// Cilësimet › Ora tregon kur ora ka version më të vjetër.

export type WatchVersionNote = 'unknown' | 'older' | 'same' | 'newer'

const FORM = /^\d+\.\d+\.\d+$/

export function watchVersionNote(watchVersion: string | null | undefined, phoneVersion: string): WatchVersionNote {
  if (!watchVersion || !FORM.test(watchVersion) || !FORM.test(phoneVersion)) return 'unknown'
  const order = compareVersions(watchVersion, phoneVersion)
  return order < 0 ? 'older' : order > 0 ? 'newer' : 'same'
}
