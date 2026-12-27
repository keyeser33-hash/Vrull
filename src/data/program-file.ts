import { PROGRAM_FILE_FORMAT, PROGRAM_FILE_VERSION, type FileExercise, type ProgramFile } from '@/files/program-file'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import type { ImportedProgram } from '@/program/pdf-import'
import type { Prescription, SlotOverride } from '@/program/types'
import { saveImportedDraft } from './pdf-import'
import { rowTemplate } from './program-editor'
import type { LocalStore } from './store'
import { programModel } from './training'

// Programi si skedar (V236c) kundrejt bazës lokale: ndërtimi nga programi i telefonit dhe shtimi si draft i ri, në të
// njëjtën rrugë si importi nga PDF (`saveImportedDraft`). Forma dhe leximi i skedarit: files/program-file.ts.

/** Pa peshat e përdoruesit: nisja e progresit linear dhe sekondat e mbajtura për kthim (V211) nuk dalin. */
function shared(prescription: Prescription | null | undefined): Prescription | null {
  if (!prescription) return null
  if (prescription.type === 'linear') return { ...prescription, startKg: 0 }
  if (prescription.type === 'rir') return { type: 'rir', reps: prescription.reps, rir: prescription.rir }
  return prescription
}

export async function buildProgramFile(store: LocalStore, programId: string): Promise<ProgramFile | null> {
  const model = await programModel(store, programId)
  if (!model) return null
  const { row, engine } = model
  const blocks = [...engine.blocks].sort((a, b) => a.position - b.position)
  const days = [...engine.days].sort((a, b) => a.position - b.position)
  const dayIndex = new Map(days.map((day, index) => [day.id, index]))
  const slots = engine.slots
    .filter((slot) => dayIndex.has(slot.dayId))
    .sort((a, b) => dayIndex.get(a.dayId)! - dayIndex.get(b.dayId)! || a.position - b.position)
  const rows = new Map((await store.all('exercises')).map((exercise) => [exercise.id, exercise]))
  const exercises: FileExercise[] = []
  const indexOf = new Map<string, number>()
  const exerciseIndex = (id: string | null | undefined): number | null => {
    const exercise = id ? rows.get(id) : undefined
    if (!exercise) return null
    let index = indexOf.get(exercise.id)
    if (index === undefined) {
      index = exercises.length
      indexOf.set(exercise.id, index)
      exercises.push({
        libraryId: (exercise.library_id as string | null) ?? null,
        name: String(exercise.name),
        equipment: exercise.equipment as FileExercise['equipment'],
        tracking: exercise.tracking as FileExercise['tracking'],
        primaryMuscles: (exercise.primary_muscles as string[] | undefined) ?? [],
        secondaryMuscles: (exercise.secondary_muscles as string[] | undefined) ?? [],
      })
    }
    return index
  }
  const fileSlots = slots.flatMap((slot) => {
    const exercise = exerciseIndex(slot.exerciseId)
    return exercise === null ? [] : [{ id: slot.id, day: dayIndex.get(slot.dayId)!, exercise, sets: slot.sets, restSeconds: slot.restSeconds, superset: slot.supersetGroup ?? null }]
  })
  const slotIndex = new Map(fileSlots.map((slot, index) => [slot.id, index]))
  const blockIndex = new Map(blocks.map((block, index) => [block.id, index]))
  const rules = engine.overrides
    .filter((rule) => slotIndex.has(rule.slotId) && (rule.blockId === null || blockIndex.has(rule.blockId)))
    // Radha e qëndrueshme para se ushtrimet e rregullave të numërohen: baza i kthen rreshtat sipas id-së.
    .sort((a, b) => slotIndex.get(a.slotId)! - slotIndex.get(b.slotId)! || (blockIndex.get(a.blockId!) ?? -1) - (blockIndex.get(b.blockId!) ?? -1) || (a.week ?? 0) - (b.week ?? 0))
    .map((rule) => ({
      slot: slotIndex.get(rule.slotId)!,
      block: rule.blockId === null ? null : blockIndex.get(rule.blockId)!,
      week: rule.week,
      exercise: exerciseIndex(rule.exerciseId),
      sets: rule.sets ?? null,
      restSeconds: rule.restSeconds ?? null,
      prescription: shared(rule.prescription),
      technique: rule.technique ?? null,
      progression: rule.progression ?? null,
    }))
  return {
    format: PROGRAM_FILE_FORMAT,
    version: PROGRAM_FILE_VERSION,
    name: String(row.name),
    template: rowTemplate(row),
    progression: engine.progression ?? null,
    blocks: blocks.map(({ name, weeks }) => ({ name, weeks })),
    days: days.map(({ name }) => ({ name })),
    exercises,
    slots: fileSlots.map(({ id: _id, ...slot }) => slot),
    rules,
  }
}

/** Skedari si program i motorit, me çdo ushtrim të zgjidhur: i bibliotekës kur njihet, përndryshe i vet me emrin e skedarit. */
export function fileProgram(file: ProgramFile, library: LibraryExercise[]): ImportedProgram {
  const known = new Set(library.map((entry) => entry.id))
  const exercises: ImportedProgram['exercises'] = Object.fromEntries(
    file.exercises.map((exercise, index) => {
      const choice = {
        kind: 'new' as const,
        name: exercise.name,
        equipment: exercise.equipment,
        muscles: [],
        timed: exercise.tracking === 'timed',
        keys: { primary: exercise.primaryMuscles, secondary: exercise.secondaryMuscles },
        // Një id që ky version i bibliotekës s'e ka nuk ruhet: ushtrimi mbetet i vet me emrin e skedarit.
        libraryId: exercise.libraryId && known.has(exercise.libraryId) ? exercise.libraryId : null,
      }
      return [`x${index}`, { name: exercise.name, tracking: exercise.tracking, equipment: exercise.equipment, choice }]
    }),
  )
  const positions = new Map<number, number>()
  const slots = file.slots.map((slot, index) => {
    const position = positions.get(slot.day) ?? 0
    positions.set(slot.day, position + 1)
    return { id: `s${index}`, dayId: `d${slot.day}`, position, exerciseId: `x${slot.exercise}`, sets: slot.sets, restSeconds: slot.restSeconds, supersetGroup: slot.superset }
  })
  const overrides: SlotOverride[] = file.rules.map((rule) => ({
    slotId: `s${rule.slot}`,
    blockId: rule.block === null ? null : `b${rule.block}`,
    week: rule.week,
    exerciseId: rule.exercise === null ? null : `x${rule.exercise}`,
    sets: rule.sets,
    restSeconds: rule.restSeconds,
    prescription: rule.prescription,
    technique: rule.technique,
    progression: rule.progression,
  }))
  return {
    name: file.name,
    template: file.template,
    progression: file.progression,
    program: {
      id: 'file',
      blocks: file.blocks.map((block, position) => ({ id: `b${position}`, position, ...block })),
      days: file.days.map((day, position) => ({ id: `d${position}`, position, ...day })),
      slots,
      overrides,
      exercises: Object.fromEntries(file.exercises.map((exercise, index) => [`x${index}`, { tracking: exercise.tracking, equipment: exercise.equipment }])),
    },
    exercises,
  }
}

/** "Shtoje programin": një draft i ri te programet; kthen id-në. */
export async function addProgramFile(store: LocalStore, file: ProgramFile): Promise<string> {
  return saveImportedDraft(store, fileProgram(file, await loadLibrary()))
}
