import { muscleKeys } from './library'
import { MUSCLE_GROUPS } from './muscles'
import { planSession } from './engine'
import type { ProgramTemplate } from './templates'
import type { SessionPlan } from './types'
import { workoutSeconds } from './week-plan'

// Faktet e një shablloni për faqen e programit (V103: "Si ecën", "Java tipike", "Setet në javë", kohëzgjatja)
// dhe për provat e programeve (V101), logjikë pa UI. Setet në javë numërohen nga muskujt e ushtrimit:
// kryesori një set, ndihmësi gjysmë set, një herë për grup (si te kontrolli i listës së miratuar).

/** Muskujt e një ushtrimi si çelësa të Shtojcës D. */
export interface ExerciseMuscles {
  primary: string[]
  secondary: string[]
}

/** Ushtrimet e bibliotekës që i duhen shabllonit (`library.json` ngarkohet nga ekrani, jo në nisje). */
export interface LibraryMuscles {
  id: string
  primary: string[]
  secondary: string[]
}

/** Muskujt e çdo ushtrimi të shabllonit: Shtojca E për Shortcut to Size, biblioteka për të tjerët. */
export function templateMuscles(template: ProgramTemplate, library: readonly LibraryMuscles[]): (exerciseId: string) => ExerciseMuscles | null {
  if (template.source.kind === 'defs') {
    const defs = new Map(template.source.exercises.map((exercise) => [exercise.id, exercise]))
    return (exerciseId) => {
      const exercise = defs.get(exerciseId)
      return exercise ? { primary: exercise.primary, secondary: exercise.secondary } : null
    }
  }
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]))
  return (exerciseId) => {
    const exercise = byId.get(exerciseId)
    return exercise ? { primary: muscleKeys(exercise.primary), secondary: muscleKeys(exercise.secondary) } : null
  }
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

/** Blloku që përshkruan programin: i pari me më shumë se një javë (java hyrëse e teknikës nuk e tregon, V253h). */
const mainBlock = ({ program }: ProgramTemplate) => Math.max(0, [...program.blocks].sort(byPosition).findIndex((block) => block.weeks > 1))

/** Seancat e javës së parë të një blloku, një për çdo ditë të programit. */
export function blockWeek(template: ProgramTemplate, blockIndex = mainBlock(template)): SessionPlan[] {
  const { program } = template
  const block = [...program.blocks].sort(byPosition)[blockIndex]
  return [...program.days].sort(byPosition).map((day) => planSession(program, { run: 1, blockId: block.id, week: 1, dayId: day.id, completed: false }))
}

/** Setet në javë për çdo grup muskujsh (`MUSCLE_GROUPS`), te java e parë e bllokut. */
export function weeklySets(template: ProgramTemplate, muscles: (exerciseId: string) => ExerciseMuscles | null, blockIndex = mainBlock(template)): Record<string, number> {
  const totals: Record<string, number> = Object.fromEntries(MUSCLE_GROUPS.map((group) => [group.id, 0]))
  for (const session of blockWeek(template, blockIndex)) {
    for (const slot of session.slots) {
      const exercise = muscles(slot.exerciseId)
      if (!exercise) continue
      for (const group of MUSCLE_GROUPS) {
        if (exercise.primary.some((key) => group.keys.includes(key))) totals[group.id] += slot.sets
        else if (exercise.secondary.some((key) => group.keys.includes(key))) totals[group.id] += slot.sets / 2
      }
    }
  }
  return totals
}

/** Ngrohja e seancës; setet dhe pushimet nga `workoutSeconds`. */
const WARMUP_MINUTES = 8

/** Kohëzgjatja mesatare e një seance te blloku kryesor, e rrumbullakosur me 5 minuta ("~50 min"). */
export function sessionMinutes(template: ProgramTemplate): number {
  const sessions = blockWeek(template)
  // Superset-et (V110): pushimi vetëm pas raundit, si te `workoutMinutes`.
  const seconds = sessions.map((session) => workoutSeconds(session.slots))
  const average = seconds.reduce((sum, value) => sum + value, 0) / sessions.length / 60 + WARMUP_MINUTES
  return Math.round(average / 5) * 5
}

export interface BlockOutline {
  /** Emri i bllokut si te shablloni (çelës për shabllonet `localized`). */
  name: string
  weeks: number
  /** Intervali i ushtrimit të parë të ditës së parë te java e parë; null kur është me kohë ose pa kufi. */
  reps: { min: number; max: number } | null
  /** Intervali i javës së fundit të bllokut (V144); mungon kur është i njëjti me të javës së parë. */
  lastReps?: { min: number; max: number }
  rir: number | null
}

/** Intervali i ushtrimit të parë të ditës së parë në një javë të bllokut; null kur është me kohë ose pa kufi. */
function weekReps(template: ProgramTemplate, blockIndex: number, week: number) {
  const { program } = template
  const block = [...program.blocks].sort(byPosition)[blockIndex]
  const day = [...program.days].sort(byPosition)[0]
  const [first] = planSession(program, { run: 1, blockId: block.id, week, dayId: day.id, completed: false }).slots
  const target = first?.target
  return {
    reps: target?.kind === 'reps' && target.max !== null ? { min: target.min, max: target.max } : null,
    rir: target?.kind === 'reps' && target.rir ? target.rir.min : null,
  }
}

/** "Si ecën": blloqet me intervalin e ushtrimit kryesor, javën e parë dhe të fundit (V103, V144). */
export function blockOutline(template: ProgramTemplate): BlockOutline[] {
  const blocks = [...template.program.blocks].sort(byPosition)
  return blocks.map((block, index) => {
    const { reps, rir } = weekReps(template, index, 1)
    const last = block.weeks > 1 ? weekReps(template, index, block.weeks).reps : null
    const changed = reps && last && (last.min !== reps.min || last.max !== reps.max)
    return { name: block.name, weeks: block.weeks, reps, ...(changed ? { lastReps: last } : {}), rir }
  })
}
