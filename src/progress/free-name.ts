import { type DayTheme, dayTheme } from './history'

// Emri i stërvitjes së lirë (V231d) nuk ruhet: vjen nga muskujt e ushtrimeve, "Krahë, shpatulla". Lexuesit e japin te
// `dayName`, si emrin e ditës së programit, por si shenjë ("free:arms,shoulders"); `programDayName` e kthen në gjuhën e
// app-it, ndaj çdo vend që tregon emrin e një stërvitjeje e thotë njësoj.

export type FreeTheme = DayTheme | 'full'

const MARK = 'free:'
const THEMES: ReadonlySet<string> = new Set<FreeTheme>(['chest', 'back', 'shoulders', 'arms', 'legs', 'abs', 'full'])
/** Me më shumë pjesë të trupit se kaq, emri është "Gjithë trupi". */
const MOST = 3

/** Shenja e emrit nga ushtrimet me setet e tyre: pjesa me më shumë sete e para, pastaj sipas radhës. */
export function freeName(exercises: readonly { primary: readonly string[]; sets: number }[]): string {
  const sets = new Map<DayTheme, number>()
  for (const exercise of exercises) {
    const theme = dayTheme([...exercise.primary])
    if (theme) sets.set(theme, (sets.get(theme) ?? 0) + exercise.sets)
  }
  const themes = [...sets].sort((a, b) => b[1] - a[1]).map(([theme]) => theme)
  return MARK + (themes.length > MOST ? 'full' : themes.join(','))
}

/** Emri nga setet e një seance. */
export function freeNameOf(sets: readonly { exerciseId: string; loggedAt: string; isWarmup?: boolean }[], primary: ReadonlyMap<string, readonly string[]>): string {
  const working = sets.filter((set) => !set.isWarmup).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  return freeName(working.map((set) => ({ primary: primary.get(set.exerciseId) ?? [], sets: 1 })))
}

/** Pjesët e trupit të një emri; bosh kur asnjë muskul nuk njihet, null kur emri nuk është i një stërvitjeje të lirë. */
export function freeThemes(name: string | null | undefined): FreeTheme[] | null {
  if (!name?.startsWith(MARK)) return null
  const parts = name.slice(MARK.length).split(',').filter(Boolean)
  return parts.every((part) => THEMES.has(part)) ? (parts as FreeTheme[]) : null
}
