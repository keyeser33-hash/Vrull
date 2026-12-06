import { useSyncExternalStore } from 'react'
import { isAvatar } from './avatar'
import { safeStorage } from './safe-storage'

// Fotoja dhe emri i profilit në telefon (V116): kopjet e `user_settings.avatar` dhe `display_name`, që butoni i profilit
// në krye të ekraneve t'i tregojë pa pritur bazën dhe pa e lidhur kornizën me të dhënat. I shkruan `data/profile-card.ts`
// (kur ndryshojnë dhe pas çdo sinkronizimi).

const KEY = 'vrull.avatar'
export const NAME_KEY = 'vrull.profile.name'
const listeners = new Set<() => void>()

export interface ProfilePhone {
  getAvatar(): string | null
  setAvatar(avatar: string | null): void
  getName(): string | null
  setName(name: string | null): void
}

function readName(): string | null {
  const value = safeStorage.getItem(NAME_KEY)
  return value && value.trim() !== '' ? value : null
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
  getName: readName,
  setName(name) {
    const next = name && name.trim() !== '' ? name : null
    if (next === readName()) return
    if (next === null) safeStorage.removeItem(NAME_KEY)
    else safeStorage.setItem(NAME_KEY, next)
    for (const listener of listeners) listener()
  },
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

/** Emri për inicialet e butonit të profilit kur s'ka foto; null pa emër. */
export function useProfileName(): string | null {
  return useSyncExternalStore(profilePhone.subscribe, profilePhone.getName, () => null)
}
