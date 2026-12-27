import { compareText } from '@/lib/compare-text'
import { setsOf } from '@/program/history-index'
import { e1rm, e1rmRecord, type HistorySet, personalRecords, recordThreshold } from '@/program/loads'
import { type ExerciseRecord, sameExercises, sessionRecords } from './history'

// Rekordi te seanca (SPEC §0.3a, §6; V2-E1-07), mbi funksionet e progresit (E1-04) dhe të
// historikut (E1-15): pragu që ekrani i setit thotë me peshën e zgjedhur, rekordi i setit në moment
// dhe rekordet e një seance kundrejt historisë para saj.

export type RecordHint =
  /** "12 përsëritje të japin rekord të ri: e1RM 87,5 kg". */
  | { kind: 'reps'; reps: number; e1rmKg: number }
  /** Pragu bie nën minimumin: çdo set i intervalit jep rekord; e1RM-ja me minimumin. */
  | { kind: 'any'; reps: number; e1rmKg: number }

/**
 * Pragu i rekordit për peshën e zgjedhur (`recordThreshold`). Kur bie nën kufirin e poshtëm,
 * ekrani nuk e fsheh: thotë që çdo set i intervalit jep rekord, por vetëm kur gjithë intervali jep
 * e1RM (deri në 15 përsëritje). Null pa e1RM të mëparshme, pa peshë, me përsëritje të lira, ose kur
 * do të duheshin më shumë se 2 përsëritje mbi kufirin e sipërm.
 */
export function recordHint(history: HistorySet[], at: { exerciseId: string; weightKg: number; min: number; max: number | null; sessionId?: string }): RecordHint | null {
  if (at.weightKg <= 0 || at.min < 1) return null
  const top = at.max ?? at.min
  const found = recordThreshold(history, { exerciseId: at.exerciseId, weightKg: at.weightKg, min: 1, max: top, sessionId: at.sessionId })
  if (!found) return null
  if (found.reps >= at.min) return { kind: 'reps', ...found }
  const atMin = e1rm(at.weightKg, at.min)
  return top <= 15 && atMin !== null ? { kind: 'any', reps: at.min, e1rmKg: atMin } : null
}

export type SetRecordResult =
  | { kind: 'e1rm'; e1rmKg: number; previousBestKg: number; gainKg: number }
  | { kind: 'weight'; weightKg: number; reps: number }

/**
 * Rekordi i një seti në moment (§6): e1RM më e lartë, ose pesha më e madhe për këto përsëritje.
 * Rekordi i e1RM-së kërkon një e1RM të mëparshme për të kaluar (`e1rmRecord`): ushtrimi pa e1RM (p.sh.
 * pulpat me 30 përsëritje) nuk merr "rekord +105 kg" me e1RM-në e parë.
 */
export function setRecord(set: HistorySet, history: HistorySet[]): SetRecordResult | null {
  const gain = e1rmRecord(set, history)
  if (gain) return { kind: 'e1rm', ...gain }
  return personalRecords(set, history).weightForReps && set.weightKg && set.reps ? { kind: 'weight', weightKg: set.weightKg, reps: set.reps } : null
}

export const isRecord = (set: HistorySet, history: HistorySet[]) => setRecord(set, history) !== null

const chronological = (a: HistorySet, b: HistorySet) => compareText(a.loggedAt, b.loggedAt) || compareText(a.id, b.id)

/** Çdo set i seancës me rekordin e tij në kohën kur u bë: krahasuar vetëm me setet para tij. */
function atTheirTime(history: HistorySet[], sessionId: string): { set: HistorySet; record: SetRecordResult }[] {
  const sorted = sameExercises(history, sessionId).sort(chronological)
  return sorted.flatMap((set) => {
    if (set.sessionId !== sessionId || set.isWarmup) return []
    const mine = setsOf(sorted, set.exerciseId)
    const record = setRecord(set, mine.slice(0, mine.indexOf(set)))
    return record ? [{ set, record }] : []
  })
}

/**
 * "Rekord" (V217): vetëm e1RM-ja. Setet e seancës që ishin rekord në kohën e vet, për kupën te tabela,
 * pushimi dhe fleta e ndryshimit; seti 1 mbetet rekord edhe kur seti 2 e kalon.
 */
export function sessionSetRecords(history: HistorySet[], sessionId: string): Map<string, SetRecordResult> {
  return new Map(atTheirTime(history, sessionId).flatMap(({ set, record }) => (record.kind === 'e1rm' ? [[set.id, record] as const] : [])))
}

export interface WeightRecord {
  exerciseId: string
  setNumber: number
  weightKg: number
  reps: number
}

/**
 * Lloji tjetër i §6, "Pesha më e madhe për N përsëritje" (pa kupë, V217): setet e seancës që e arritën pa
 * rekord të e1RM-së. Te pushimi, "Kontrollo setet" dhe mbyllja, me të njëjtin emër.
 */
export function sessionWeightRecords(history: HistorySet[], sessionId: string): Map<string, WeightRecord> {
  return new Map(
    atTheirTime(history, sessionId).flatMap(({ set, record }) =>
      record.kind === 'weight' ? [[set.id, { exerciseId: set.exerciseId, setNumber: set.setNumber, weightKg: record.weightKg, reps: record.reps }] as const] : [],
    ),
  )
}

/**
 * Ato që mbeten të vërteta në fund të seancës: një set tjetër i të njëjtit ushtrim me po aq ose më shumë
 * peshë dhe përsëritje e mbulon të parin.
 */
export function standingWeightRecords(records: ReadonlyMap<string, WeightRecord>): WeightRecord[] {
  const all = [...records.values()]
  return all.filter(
    (record, index) =>
      !all.some((other, at) => {
        if (at === index || other.exerciseId !== record.exerciseId || other.weightKg < record.weightKg || other.reps < record.reps) return false
        return other.weightKg > record.weightKg || other.reps > record.reps || at > index
      }),
  )
}

/**
 * Rekordet e seancës (`sessionRecords` i historikut: seti më i mirë që theu rekord, kundrejt më të
 * mirit para seancës); më i madhi i pari. Një ushtrim i bërë për herë të parë s'është rekord (V249c).
 */
export function sessionBests(history: HistorySet[], sessionId: string): ExerciseRecord[] {
  return sessionRecords(history, sessionId).sort((a, b) => b.gainKg - a.gainKg)
}
