import { alternatives, HOME_EQUIPMENT } from './alternatives'
import { type LibraryExercise, libraryTracking } from './library'
import type { ProgramTemplate } from './templates'

// "Mos e propozo" te programet e propozuara (V243): një ushtrim i hequr i shabllonit zëvendësohet me
// alternativën e parë për të njëjtin muskul, si te "Ndrysho ushtrimin". Kur s'ka asnjë, mbetet ai i shabllonit.

/** ID-ja e ushtrimit te shablloni → zëvendësimi i bibliotekës, vetëm për ato të hequra. */
export function templateSubstitutes(template: ProgramTemplate, library: LibraryExercise[], hidden: ReadonlySet<string>): Map<string, LibraryExercise> {
  const found = new Map<string, LibraryExercise>()
  if (!hidden.size) return found
  const used = [...new Set([...template.program.slots.map((slot) => slot.exerciseId), ...template.program.overrides.flatMap((row) => (row.exerciseId ? [row.exerciseId] : []))])]
  const source = template.source
  const byId = new Map(library.map((entry) => [entry.id, entry]))
  const current = used.map((id) => {
    if (source.kind === 'library') {
      const entry = byId.get(id)
      return { id, libraryId: id, name: entry?.name ?? id, tracking: source.tracking[id] ?? (entry ? libraryTracking(entry) : ('weight_reps' as const)), primary: [] as string[] }
    }
    const def = source.exercises.find((candidate) => candidate.id === id)
    return { id, libraryId: def?.libraryId ?? null, name: def?.name ?? id, tracking: def?.tracking ?? ('weight_reps' as const), primary: def?.primary ?? [] }
  })
  const exclude = current.map(({ name, libraryId }) => ({ name, libraryId }))
  for (const exercise of current) {
    if (!exercise.libraryId || !hidden.has(exercise.libraryId)) continue
    const substitute = alternatives({ library, current: exercise, exclude, place: template.place, hidden, limit: library.length }).find(
      (item) => libraryTracking(item) === exercise.tracking && (template.place !== 'home' || HOME_EQUIPMENT.includes(item.equipment)),
    )
    if (!substitute) continue
    found.set(exercise.id, substitute)
    exclude.push({ name: substitute.name, libraryId: substitute.id })
  }
  return found
}
