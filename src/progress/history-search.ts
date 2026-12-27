import { normalize } from '@/catalog/words'

// "Kërko te historiku" (V263b): sipas ushtrimit, muskulit dhe emrit të stërvitjes, pa shenja dhe pa dallim shkronjash.
// Çdo fjalë duhet të nisë një fjalë të ndonjë fushe. Kur disa fjalë gjenden të gjitha te emri i një ushtrimi ("leg
// extension"), dalin vetëm seancat me të; përndryshe fjalët mund të bien te fusha të ndryshme. Treguesi
// ndërtohet një herë për historinë, dhe çdo shkronjë vetëm e lexon.

export interface SearchExercise {
  id: string
  name: string
  /** Grupet e muskujve me emrat e tyre në të dy gjuhët. */
  muscles: readonly string[]
}

export interface SearchSession {
  id: string
  /** Emri i stërvitjes, me aq forma sa ka. */
  names: readonly string[]
  exercises: readonly SearchExercise[]
}

export interface SearchHit {
  id: string
  /** Ushtrimet që u gjetën nga emri i tyre, ai me më shumë fjalë i pari. */
  exerciseIds: string[]
}

/** Çdo fushë si " fjalë fjalë", që fillimi i fjalës të kërkohet me " " përpara. */
type Indexed = { id: string; all: string; exercises: { id: string; text: string }[] }

export function buildSearchIndex(sessions: readonly SearchSession[]): Indexed[] {
  const seen = new Map<string, string>()
  const fold = (value: string) => {
    let text = seen.get(value)
    if (text === undefined) seen.set(value, (text = ` ${normalize(value)}`))
    return text
  }
  return sessions.map((session) => {
    const exercises = session.exercises.map((exercise) => ({ id: exercise.id, text: fold(exercise.name) }))
    const rest = [...session.names.map(fold), ...session.exercises.flatMap((exercise) => exercise.muscles.map(fold))]
    return { id: session.id, all: [...exercises.map((exercise) => exercise.text), ...rest].join(''), exercises }
  })
}

/** Radha e seancave mbetet ajo e treguesit. */
export function searchHistory(index: readonly Indexed[], query: string): SearchHit[] {
  const words = normalize(query).split(' ').filter(Boolean).map((word) => ` ${word}`)
  if (words.length === 0) return []
  const hits: SearchHit[] = []
  const named: SearchHit[] = []
  for (const session of index) {
    if (!words.every((word) => session.all.includes(word))) continue
    const matched = session.exercises
      .map((exercise) => ({ id: exercise.id, count: words.filter((word) => exercise.text.includes(word)).length }))
      .filter((exercise) => exercise.count > 0)
      .sort((a, b) => b.count - a.count)
    hits.push({ id: session.id, exerciseIds: matched.map((exercise) => exercise.id) })
    const whole = words.length > 1 ? matched.filter((exercise) => exercise.count === words.length) : []
    if (whole.length > 0) named.push({ id: session.id, exerciseIds: whole.map((exercise) => exercise.id) })
  }
  return named.length > 0 ? named : hits
}
