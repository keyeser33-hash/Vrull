import { localDate } from '@/lib/calendar'
import type { LocalStore } from './store'

// 1RM-ja me dorë te `one_rm_overrides` (V254), një rresht për ushtrim. E lexon vetëm `trainingHistory`: vlen për
// peshat derisa një set pas saj të japë më shumë (`currentOneRm`); te rekordet, "Forca" dhe karta e mikut nuk hyn.

export interface ManualOneRm {
  kg: number
  setAt: string
}

/** Rreshtat e ushtrimit, më i riu i fundit (dy telefona para sinkronizimit mund të kenë shkruar nga një). */
async function rows(store: LocalStore, exerciseId: string) {
  return (await store.where('one_rm_overrides', 'exercise_id', exerciseId)).slice().sort((a, b) => String(a.set_at).localeCompare(String(b.set_at)))
}

export async function manualOneRm(store: LocalStore, exerciseId: string): Promise<ManualOneRm | null> {
  const row = (await rows(store, exerciseId)).at(-1)
  return row ? { kg: Number(row.one_rm_kg), setAt: String(row.set_at) } : null
}

/** `date` është dita e matjes: sot vlen nga ky çast, një ditë e kaluar pas seteve të saj. */
export async function setManualOneRm(store: LocalStore, exerciseId: string, kg: number, date: string) {
  const today = localDate(store.now())
  if (date > today) throw new Error('Data është në të ardhmen.')
  const setAt = date === today ? store.now() : new Date(`${date}T23:59:59`)
  const old = await rows(store, exerciseId)
  await store.put('one_rm_overrides', { id: old.at(-1)?.id, exercise_id: exerciseId, one_rm_kg: kg, set_at: setAt.toISOString() })
  for (const row of old.slice(0, -1)) await store.remove('one_rm_overrides', row.id)
}

export async function removeManualOneRm(store: LocalStore, exerciseId: string) {
  for (const row of await rows(store, exerciseId)) await store.remove('one_rm_overrides', row.id)
}
