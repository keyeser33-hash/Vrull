import { cleanName, NAME_MAX } from '@/friends/card'
import { isAvatar } from '@/lib/avatar'
import { type ProfilePhone, profilePhone } from '@/lib/profile-phone'
import { type FriendsRemote, myCardPayload } from './friends'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Profili (V116): emri për miqtë (`user_settings.display_name`, 1–24 shenja, i njëjti emër i kartës V88) dhe fotoja
// (`user_settings.avatar`, data URL JPEG). Shkrimi është lokal dhe i menjëhershëm; kur ka internet, karta e miqve
// rifreskohet me emrin dhe foton e re (`payload.avatar`). Miqtë shohin vetëm emrin dhe foton.

export interface ProfileData {
  /** Emri i ruajtur; null derisa të vihet. */
  name: string | null
  /** Fotoja e ruajtur; null pa foto (atëherë inicialet). */
  avatar: string | null
}

export interface ProfilePatch {
  name?: string
  /** `null` e heq foton. */
  avatar?: string | null
}

export type ProfileProblem = 'bad_name' | 'bad_avatar' | 'no_settings'

export type ProfileSave = { ok: true; published: boolean } | { ok: false; problem: ProfileProblem }

/** Si del karta te miqtë: pa to, ndryshimi mbetet vetëm në telefon dhe del me sinkronizimin e kartës më vonë. */
export interface CardPublisher {
  remote: Pick<FriendsRemote, 'saveCard'>
  userId: string | null
  online: () => boolean
}

export async function readProfile(store: LocalStore): Promise<ProfileData> {
  const row = await settingsRow(store)
  const name = cleanName(row?.display_name)
  return { name: name === '' ? null : name, avatar: isAvatar(row?.avatar) ? row.avatar : null }
}

/**
 * Ruan emrin dhe/ose foton. Emri: 1–24 shenja pas heqjes së hapësirave; foto: data URL i vlefshëm. Kur nuk është
 * asgjë gabim, rreshti shkruhet para çdo gjëje tjetër; dërgimi i kartës është më pas dhe një gabim i tij nuk e prish ruajtjen.
 */
export async function saveProfile(store: LocalStore, patch: ProfilePatch, publisher?: CardPublisher, phone: ProfilePhone = profilePhone): Promise<ProfileSave> {
  const values: { display_name?: string; avatar?: string | null } = {}
  if (patch.name !== undefined) {
    const name = cleanName(patch.name)
    if (name === '' || [...patch.name.trim()].length > NAME_MAX) return { ok: false, problem: 'bad_name' }
    values.display_name = name
  }
  if (patch.avatar !== undefined) {
    if (patch.avatar !== null && !isAvatar(patch.avatar)) return { ok: false, problem: 'bad_avatar' }
    values.avatar = patch.avatar
  }
  const row = await settingsRow(store)
  if (!row) return { ok: false, problem: 'no_settings' }
  await store.put('user_settings', { id: row.id, ...values })
  if (patch.avatar !== undefined) phone.setAvatar(patch.avatar)
  if (values.display_name !== undefined) phone.setName(values.display_name)

  const name = values.display_name ?? cleanName(row.display_name)
  if (!publisher?.userId || !publisher.online() || name === '') return { ok: true, published: false }
  try {
    await publisher.remote.saveCard({ userId: publisher.userId, name, payload: await myCardPayload(store) })
    return { ok: true, published: true }
  } catch {
    return { ok: true, published: false }
  }
}

/**
 * Në nisje dhe pas çdo sinkronizimi: fotoja dhe emri i ruajtur (mund të vijnë nga telefoni tjetër) fitojnë te kopja e
 * telefonit; pa rresht cilësimesh (llogari e re në këtë telefon) kopjet hiqen.
 */
export async function adoptSavedProfile(store: LocalStore, phone: ProfilePhone = profilePhone) {
  const row = await settingsRow(store)
  phone.setAvatar(row && isAvatar(row.avatar) ? row.avatar : null)
  phone.setName(row ? cleanName(row.display_name) || null : null)
}
