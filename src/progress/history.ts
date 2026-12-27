import { localDate } from '@/lib/calendar'
import { compareText } from '@/lib/compare-text'
import { e1rm, e1rmGain, type HistorySet } from '@/program/loads'
import type { MuscleGroup } from '@/program/muscles'
import type { Target, Technique } from '@/program/types'

// Historiku i seancave (V2-E1-15), pa UI dhe pa bazë. Rekordet nuk ruhen: llogariten nga setet,
// secili kundrejt vetëm seteve para tij (`e1rmGain` i §0.3a, me një kalim të vetëm, V249d), ndaj ndryshimi i një seti të kaluar
// i rillogarit vetë, edhe rekordet që vijnë pas tij.

export interface SetRecord {
  e1rmKg: number
  previousBestKg: number
  gainKg: number
}

const chronological = (a: HistorySet, b: HistorySet) => compareText(a.loggedAt, b.loggedAt) || compareText(a.id, b.id)

const knownRecords = new WeakMap<readonly HistorySet[], Map<string, SetRecord>>()

/** Rekordi i e1RM-së i çdo seti në kohën kur u bë: krahasuar vetëm me setet e ushtrimit para tij. Një herë për çdo listë. */
export function recordsAtTheTime(history: HistorySet[]): Map<string, SetRecord> {
  let records = knownRecords.get(history)
  if (!records) knownRecords.set(history, (records = findRecords(history)))
  return records
}

function findRecords(history: HistorySet[]): Map<string, SetRecord> {
  // Për çdo ushtrim: më i miri deri këtu, seanca e parë me e1RM dhe a ka pasur një të dytë.
  const exercises = new Map<string, { best: number; session: string; several: boolean }>()
  const records = new Map<string, SetRecord>()
  for (const entry of [...history].sort(chronological)) {
    const value = setE1rm(entry)
    if (value === null) continue
    const state = exercises.get(entry.exerciseId)
    if (!state) {
      exercises.set(entry.exerciseId, { best: value, session: entry.sessionId, several: false })
      continue
    }
    const record = e1rmGain(value, state.best, state.several || state.session !== entry.sessionId)
    if (record) records.set(entry.id, record)
    state.best = Math.max(state.best, value)
    state.several ||= state.session !== entry.sessionId
  }
  return records
}

const setE1rm = (entry: HistorySet) => (entry.isWarmup ? null : e1rm(entry.weightKg, entry.reps, entry.rir))

/** Parapamja e një seti të ndryshuar: e1RM-ja e re dhe nëse do të ishte rekord në kohën e vet. */
export function previewEdit(
  history: HistorySet[],
  setId: string,
  change: { weightKg: number | null; reps: number; rir: number | null },
): { e1rmKg: number | null; record: SetRecord | null } {
  const edited = history.map((entry) => (entry.id === setId ? { ...entry, ...change } : entry))
  const target = edited.find((entry) => entry.id === setId)
  if (!target) return { e1rmKg: null, record: null }
  return { e1rmKg: setE1rm(target), record: recordsAtTheTime(edited).get(setId) ?? null }
}

export interface ExerciseRecord {
  exerciseId: string
  setId: string
  e1rmKg: number
  /** Më i miri para seancës; gjithmonë mbi 0, se hera e parë s'është rekord (V249c). */
  previousBestKg: number
  gainKg: number
  /** Seti që mbante më të mirin para seancës ("50 × 14, RIR 2" i Javës 0). */
  previous: HistorySet | null
}

/**
 * Rekordet e çdo seance me një kalim të vetëm (V249d): për çdo ushtrim të seancës, seti me e1RM-në më të lartë nga ata
 * që thyen rekord, me shtesën kundrejt më të mirit para seancës. Radha brenda seancës: si ushtrimet në të. Një seancë
 * pa rekorde mungon. Kush numëron shumë seanca e thërret një herë, jo `sessionRecords` për secilën.
 */
export function recordsBySession(history: HistorySet[], records = recordsAtTheTime(history)): Map<string, ExerciseRecord[]> {
  // Më i miri i çdo ushtrimi nga setet para çastit të tanishëm; setet e të njëjtit çast presin te `waiting`.
  const tops = new Map<string, HistorySet>()
  let waiting: HistorySet[] = []
  const sessions = new Map<string, Map<string, { previous: HistorySet | null; best: HistorySet | null }>>()
  // I fundit nga më të mirët e barabartë: referenca më e afërt në kohë.
  const flush = () => {
    for (const entry of waiting) {
      const top = tops.get(entry.exerciseId)
      if (!top || setE1rm(top)! <= setE1rm(entry)!) tops.set(entry.exerciseId, entry)
    }
    waiting = []
  }
  for (const entry of [...history].sort(chronological)) {
    if (entry.isWarmup) continue
    if (waiting.length && waiting[0].loggedAt !== entry.loggedAt) flush()
    let mine = sessions.get(entry.sessionId)
    if (!mine) sessions.set(entry.sessionId, (mine = new Map()))
    let exercise = mine.get(entry.exerciseId)
    // Para setit të parë të ushtrimit në seancë asnjë set i saj s'ka hyrë ende te `tops`.
    if (!exercise) mine.set(entry.exerciseId, (exercise = { previous: tops.get(entry.exerciseId) ?? null, best: null }))
    if (records.has(entry.id) && (!exercise.best || setE1rm(exercise.best)! < setE1rm(entry)!)) exercise.best = entry
    if (setE1rm(entry) !== null) waiting.push(entry)
  }
  const out = new Map<string, ExerciseRecord[]>()
  for (const [sessionId, mine] of sessions) {
    const found = [...mine].flatMap(([exerciseId, { previous, best }]) => {
      if (!best || !previous) return []
      const e1rmKg = setE1rm(best)!
      const previousBestKg = setE1rm(previous)!
      return [{ exerciseId, setId: best.id, e1rmKg, previousBestKg, gainKg: e1rmKg - previousBestKg, previous }]
    })
    if (found.length) out.set(sessionId, found)
  }
  return out
}

/** Vetëm setet e ushtrimeve të kësaj seance: rekordi i një seti s'varet nga ushtrimet e tjera. */
export function sameExercises(history: HistorySet[], sessionId: string): HistorySet[] {
  const mine = new Set(history.filter((set) => set.sessionId === sessionId).map((set) => set.exerciseId))
  return history.filter((set) => mine.has(set.exerciseId))
}

/** Rekordet e një seance të vetme. */
export function sessionRecords(history: HistorySet[], sessionId: string, records?: Map<string, SetRecord>): ExerciseRecord[] {
  const own = sameExercises(history, sessionId)
  return recordsBySession(own, records ?? recordsAtTheTime(own)).get(sessionId) ?? []
}

/** Setet e seancës për çdo grup (kryesori 1, ndihmësi 0,5, si te Volumi javor), nga më i madhi. */
export function sessionVolume(
  sets: { exerciseId: string; isWarmup: boolean }[],
  muscles: Record<string, { primary: string[]; secondary: string[] }>,
  groups: MuscleGroup[],
): { groupId: string; sets: number }[] {
  const load = new Map(groups.map((group) => [group.id, 0]))
  for (const entry of sets) {
    if (entry.isWarmup) continue
    const { primary = [], secondary = [] } = muscles[entry.exerciseId] ?? {}
    for (const group of groups) {
      if (primary.some((key) => group.keys.includes(key))) load.set(group.id, load.get(group.id)! + 1)
      else if (secondary.some((key) => group.keys.includes(key))) load.set(group.id, load.get(group.id)! + 0.5)
    }
  }
  return groups
    .map((group) => ({ groupId: group.id, sets: load.get(group.id)! }))
    .filter((entry) => entry.sets > 0)
    .sort((a, b) => b.sets - a.sets)
}

export type DayTheme = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'abs'

const THEME_KEYS: [DayTheme, string[]][] = [
  ['chest', ['pectoralis_major_clavicular', 'pectoralis_major_sternocostal', 'pectoralis_minor']],
  ['back', ['latissimus_dorsi', 'rhomboid_major', 'rhomboid_minor', 'teres_major', 'infraspinatus', 'erector_spinae']],
  ['shoulders', ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior', 'trapezius']],
  ['arms', ['biceps_brachii', 'brachialis', 'triceps_brachii', 'brachioradialis', 'forearm_flexors']],
  ['abs', ['rectus_abdominis', 'external_oblique']],
  [
    'legs',
    [
      'rectus_femoris',
      'vastus_lateralis',
      'vastus_medialis',
      'biceps_femoris',
      'semitendinosus',
      'semimembranosus',
      'gluteus_maximus',
      'gluteus_medius',
      'tensor_fasciae_latae',
      'adductor_magnus',
      'adductor_longus',
      'gastrocnemius',
      'soleus',
    ],
  ],
]

/** "Dita e gjoksit": nga muskuli kryesor i parë i ushtrimit të parë të seancës; null kur s'njihet. */
export function dayTheme(primary: string[]): DayTheme | null {
  for (const key of primary) {
    const found = THEME_KEYS.find(([, keys]) => keys.includes(key))
    if (found) return found[0]
  }
  return null
}

/** Mbi kaq orari nuk është kohë stërvitjeje: "dje bëra…" te kutia nis dje në mesditë dhe mbyllet sot (V97a: 12 orë). */
const LONGEST_MINUTES = 12 * 60

/** Minutat e seancës, të rrumbullakosura; null pa fillim, pa mbyllje, mbi 12 orë, ose kur fillimi është mbyllja (e shënuar më pas, V74). */
export function durationMinutes(startedAt: string | null, endedAt: string | null): number | null {
  if (!startedAt || !endedAt || Date.parse(startedAt) === Date.parse(endedAt)) return null
  const minutes = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000)
  return Number.isFinite(minutes) && minutes >= 0 && minutes < LONGEST_MINUTES ? minutes : null
}

export interface WeekGroup<S> {
  /** programi|xhiro|blloku|java */
  key: string
  sessions: S[]
}

/** Seancat sipas javës së programit (xhiro, bllok, javë), java më e re e para dhe brenda saj seanca më e re. */
export function byProgramWeek<S extends { programId: string | null; run: number; blockId: string | null; week: number; endedAt: string }>(
  sessions: S[],
): WeekGroup<S>[] {
  const groups = new Map<string, S[]>()
  for (const session of [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt))) {
    const key = `${session.programId ?? ''}|${session.run}|${session.blockId ?? ''}|${session.week}`
    groups.set(key, [...(groups.get(key) ?? []), session])
  }
  return [...groups.entries()].map(([key, list]) => ({ key, sessions: list }))
}

export interface DayMark {
  date: string
  day: number
  kind: 'session' | 'rest' | 'pause' | 'future'
  today: boolean
  /** Dita e parë e javës së programit (etiketat 1, 8, 15… poshtë shiritave). */
  weekStart: boolean
}

/**
 * Ditët e muajit (monthIndex 0–11) për kalendarin e historikut; weekStartDay 0 = e diel … 6 = e shtunë. `paused`: ditët
 * në pauzë (V233), që nuk janë thjesht pushim.
 */
export function monthMarks(year: number, monthIndex: number, sessionDates: Set<string>, today: string, weekStartDay: number, paused: (date: string) => boolean = () => false): DayMark[] {
  const days = new Date(year, monthIndex + 1, 0).getDate()
  return Array.from({ length: days }, (_, index) => {
    const at = new Date(year, monthIndex, index + 1)
    const date = localDate(at)
    const kind = sessionDates.has(date) ? 'session' : date > today ? 'future' : paused(date) ? 'pause' : 'rest'
    return { date, day: index + 1, kind, today: date === today, weekStart: at.getDay() === weekStartDay }
  })
}

export interface RepRange {
  min: number
  max: number | null
}

export interface TargetSummary {
  /** Intervali i shumicës së ushtrimeve ("12–15"). */
  main: RepRange | null
  /** Të tjerët, me grupin e ushtrimeve ("pulpat 25–30"). */
  others: { groupIds: string[]; range: RepRange }[]
  techniques: Exclude<Technique['type'], 'none'>[]
}

/**
 * "12–15 · pulpat 25–30 · + rest-pause": recetat e seancës me intervale përsëritjesh. `lead`: intervali i ushtrimit kryesor,
 * që del i pari edhe kur ndihmësit janë më shumë (harta, V271c).
 */
export function targetSummary(slots: { target: Target; technique: Technique; groupId: string | null }[], lead?: Target | null): TargetSummary {
  const ranges = new Map<string, { range: RepRange; count: number; groups: Map<string, number> }>()
  for (const slot of slots) {
    if (slot.target.kind !== 'reps' || slot.target.min <= 0) continue
    const range = { min: slot.target.min, max: slot.target.max }
    const key = `${range.min}-${range.max}`
    const entry = ranges.get(key) ?? { range, count: 0, groups: new Map<string, number>() }
    entry.count += 1
    if (slot.groupId) entry.groups.set(slot.groupId, (entry.groups.get(slot.groupId) ?? 0) + 1)
    ranges.set(key, entry)
  }
  const entries = [...ranges.values()]
  const led = lead?.kind === 'reps' ? ranges.get(`${lead.min}-${lead.max}`) : undefined
  const main = led ?? entries.reduce<(typeof entries)[number] | null>((top, entry) => (top && top.count >= entry.count ? top : entry), null)
  // Një muskul nuk përsëritet (V253h): mbetet te intervali ku ka më shumë ushtrime; në barazim te kryesori.
  const home = new Map<string, (typeof entries)[number]>()
  for (const entry of main ? [main, ...entries] : entries) {
    for (const [id, count] of entry.groups) if (count > (home.get(id)?.groups.get(id) ?? 0)) home.set(id, entry)
  }
  const techniques = [...new Set(slots.map((slot) => slot.technique.type))].filter((type): type is TargetSummary['techniques'][number] => type !== 'none')
  return {
    main: main?.range ?? null,
    others: entries
      .filter((entry) => entry !== main)
      .flatMap((entry) => {
        const groupIds = [...entry.groups.keys()].filter((id) => home.get(id) === entry)
        // Një interval që i humbi të gjithë muskujt nuk shfaqet.
        return entry.groups.size > 0 && groupIds.length === 0 ? [] : [{ groupIds, range: entry.range }]
      }),
    techniques,
  }
}
