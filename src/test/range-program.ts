import type { LocalStore } from '@/data/store'

/**
 * Një program me një ditë dhe të njëjtin interval çdo javë ("8-12"), për provat ku Forca krahason herë me të njëjtin
 * interval (V218b). Kthen kolonat që një seancë duhet të mbajë, që setet e këtyre ushtrimeve të kenë interval.
 */
export async function rangeProgram(store: LocalStore, exerciseIds: readonly string[]) {
  const program = await store.put('programs', { name: 'Provë' })
  const block = await store.put('program_blocks', { program_id: program.id, position: 0, name: 'Faza 1', weeks: 52 })
  const day = await store.put('program_days', { program_id: program.id, position: 0, name: 'Dita' })
  for (const [position, exerciseId] of exerciseIds.entries()) {
    const slot = await store.put('program_slots', { program_id: program.id, day_id: day.id, position, exercise_id: exerciseId, sets: 3, rest_seconds: 90 })
    await store.put('slot_prescriptions', { program_id: program.id, slot_id: slot.id, block_id: null, week: null, prescription: { type: 'rep_ladder', ladder: [{ min: 8, max: 12 }] } })
  }
  return { program_id: program.id, block_id: block.id, day_id: day.id }
}
