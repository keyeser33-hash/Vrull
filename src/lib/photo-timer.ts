import { safeStorage } from './safe-storage'

// Kohëmatësi i kamerës së fotove (V192): sekondat para marrjes, 0, 5 ose 10. Mbahet vetëm në telefon, si tema.

export const PHOTO_TIMERS = [0, 5, 10] as const
export type PhotoTimer = (typeof PHOTO_TIMERS)[number]

const STORAGE_KEY = 'th-photo-timer'

export const photoTimer = {
  get: (): PhotoTimer => PHOTO_TIMERS.find((seconds) => String(seconds) === safeStorage.getItem(STORAGE_KEY)) ?? 0,
  set: (seconds: PhotoTimer) => safeStorage.setItem(STORAGE_KEY, String(seconds)),
}
