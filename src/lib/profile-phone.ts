import { useSyncExternalStore } from 'react'
import { isAvatar } from './avatar'
import { safeStorage } from './safe-storage'

// Fotoja e profilit në telefon (V116): kopja e `user_settings.avatar`, që butoni i profilit në krye të ekraneve ta
// tregojë pa pritur bazën dhe pa e lidhur kornizën me të dhënat. E shkruan `data/profile-card.ts` (kur ndryshon foto
// dhe pas çdo sinkronizimi).

const KEY = 'vrull.avatar'
const listeners = new Set<() => void>()

export interface ProfilePhone {
  getAvatar(): string | null
  setAvatar(avatar: string | null): void
}

function read(): string | null {
  try {
    const value = safeStorage.getItem(KEY)
    return isAvatar(value) ? value : null
  } catch {
    return null
  }
}

export const profilePhone: ProfilePhone & { subscribe(listener: () => void): () => void } = {
  getAvatar: read,
  setAvatar(avatar) {
    if (avatar === read()) return
    try {
      if (avatar === null) safeStorage.removeItem(KEY)
      else safeStorage.setItem(KEY, avatar)
    } catch {
      // Pa vend në telefon: butoni mbetet me shenjën, foto del herën tjetër nga baza.
    }
    for (const listener of listeners) listener()
  },
  subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

/** Fotoja për butonin e profilit; null pa foto. */
export function useAvatar(): string | null {
  return useSyncExternalStore(profilePhone.subscribe, profilePhone.getAvatar, () => null)
}
