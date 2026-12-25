import type { Prescription } from '@/program/types'
import type { LocalStore } from './store'

/** A ka sloti një ushtrim me kohë: si ushtrimin e vet, ose me një rregull në një nivel. */
async function holds(store: LocalStore, slotId: string): Promise<boolean> {
  const slot = await store.get('program_slots', slotId)
  if (!slot) return false
  const rules = await store.where('slot_prescriptions', 'slot_id', slotId)
  for (const id of [slot.exercise_id, ...rules.map((rule) => rule.exercise_id)]) {
    if (id && (await store.get('exercises', String(id)))?.tracking === 'timed') return true
  }
  return false
}

/**
 * Një ndryshim ushtrimi te sloti (V211), në çfarëdo niveli. Kur pas tij sloti s'ka më asnjë ushtrim me kohë, rreshtat me
 * sekonda bëhen 8–12 dhe i mbajnë ato, që të kthehen kur ushtrimi me kohë kthehet. Sa kohë ka ende një të tillë, ose kur
 * s'kishte fare (një recetë "Kohë" e vënë vetë), recetat nuk preken: motori (`fitPrescription`) u jep përsëritje javëve
 * të ushtrimeve të tjera.
 */
export async function keepingSeconds(store: LocalStore, slotId: string, change: () => Promise<unknown>): Promise<void> {
  const held = await holds(store, slotId)
  await change()
  if (!held || (await holds(store, slotId))) return
  for (const rule of await store.where('slot_prescriptions', 'slot_id', slotId)) {
    const recipe = rule.prescription as Prescription | null | undefined
    if (recipe?.type !== 'timed') continue
    await store.put('slot_prescriptions', { id: rule.id, prescription: { type: 'rir', reps: { min: 8, max: 12 }, rir: { min: 2, max: 2 }, holdSeconds: recipe.seconds } })
  }
}
