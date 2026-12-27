import { type Gym, gymKnown, parseGym } from '@/program/gym'
import type { Equipment } from '@/program/types'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'

// Ruajtja e pajisjeve të palestrës (V227c): disqet dhe dumbbell-i më i rëndë te `user_settings.reminders.gym`, hapat
// te `user_settings.weight_steps`, të dyja me bashkim që çelësat e tjerë të mbeten.

export async function readGym(store: LocalStore): Promise<Gym> {
  return parseGym((await settingsRow(store))?.reminders)
}

export async function saveGym(store: LocalStore, patch: Partial<Gym>) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'reminders', (current) => ({ gym: { ...parseGym(current), ...patch } }))
}

export async function saveGymStep(store: LocalStore, equipment: Extract<Equipment, 'dumbbell' | 'cable' | 'machine'>, step: number) {
  const row = await settingsRow(store)
  if (!row) return
  await store.patchKeys('user_settings', row.id, 'weight_steps', { [equipment]: step })
  if (!gymKnown(row.reminders)) await saveGym(store, {})
}
