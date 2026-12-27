import { localDate, shiftDate } from '@/lib/calendar'
import { dayOfSet } from '@/program/history-index'
import type { HistorySet } from '@/program/loads'
import { e1rmSeries } from './strength'

// Forca kundrejt garuesve (V121, SPEC §0.3m): e1RM i Squat-it, Bench Press-it dhe Deadlift-it ÷ pesha e
// trupit, kundrejt decileve të garuesve pa pajisje, sipas gjinisë dhe moshës.
//
// Burimi: van den Hoek DJ, Beaumont PL, van den Hoek AK, Owen PJ, Garrett JM, Buhmann R, Latella C.
// "Normative data for the squat, bench press and deadlift exercises in powerlifting: Data from 809,986
// competition entries". J Sci Med Sport 27(10):734–742 (2024), doi:10.1016/j.jsams.2024.07.005.
// Licenca CC BY 4.0. Tabela 3 (gratë) dhe Tabela 4 (burrat): decilet 10–90 të forcës relative (kg të
// ngritura për kg peshë trupi), sipas klasave të moshës së OKB-së. Si u lexuan, çfarë mungon (përqindjet 25
// dhe 75) dhe si lidhen moshat: docs/research/strength-norms.md.

/** Burimi siç del te ekrani (emri i artikullit nuk përkthehet). */
export const NORM_SOURCE = 'van den Hoek et al. 2024, Normative data for the squat, bench press and deadlift exercises in powerlifting (J Sci Med Sport, CC BY 4.0)'

export type Lift = 'squat' | 'bench' | 'deadlift'
export const LIFTS: readonly Lift[] = ['squat', 'bench', 'deadlift']

export type NormSex = 'male' | 'female'
export type AgeGroup = '12-17' | '18-35' | '36-59' | '60-79' | '80+'

/** Klasat e moshës së artikullit (OKB); `max` null = pa kufi sipër. */
export const AGE_GROUPS: readonly { id: AgeGroup; min: number; max: number | null }[] = [
  { id: '12-17', min: 12, max: 17 },
  { id: '18-35', min: 18, max: 35 },
  { id: '36-59', min: 36, max: 59 },
  { id: '60-79', min: 60, max: 79 },
  { id: '80+', min: 80, max: null },
]

/** Përqindjet e çdo rreshti të tabelave: burimi jep vetëm decile. */
export const DECILES = [10, 20, 30, 40, 50, 60, 70, 80, 90] as const

type Table = Record<AgeGroup, Record<Lift, readonly number[]>>

/** Decilet 10…90 (kg / kg peshë trupi), të kopjuara nga tabelat 3 dhe 4 pa ndryshim. */
export const NORMS: Record<NormSex, Table> = {
  // Tabela 4, burrat.
  male: {
    '12-17': {
      squat: [1.32, 1.52, 1.67, 1.8, 1.92, 2.04, 2.16, 2.3, 2.5],
      bench: [0.85, 0.99, 1.09, 1.17, 1.24, 1.32, 1.4, 1.49, 1.63],
      deadlift: [1.61, 1.85, 2.01, 2.15, 2.28, 2.41, 2.53, 2.69, 2.9],
    },
    '18-35': {
      squat: [1.75, 1.93, 2.06, 2.17, 2.28, 2.38, 2.5, 2.63, 2.83],
      // 90-ja: tabela 1.96, abstrakti 1.95; mbahet tabela.
      bench: [1.19, 1.31, 1.4, 1.48, 1.56, 1.63, 1.71, 1.81, 1.96],
      deadlift: [2.03, 2.24, 2.4, 2.51, 2.63, 2.75, 2.87, 3.03, 3.25],
    },
    '36-59': {
      squat: [1.48, 1.67, 1.81, 1.92, 2.03, 2.13, 2.24, 2.38, 2.58],
      bench: [1.13, 1.26, 1.36, 1.44, 1.51, 1.59, 1.67, 1.77, 1.92],
      deadlift: [1.75, 1.95, 2.09, 2.22, 2.34, 2.46, 2.59, 2.75, 2.98],
    },
    '60-79': {
      squat: [1.04, 1.23, 1.38, 1.5, 1.62, 1.74, 1.85, 1.98, 2.16],
      bench: [0.88, 1.0, 1.09, 1.16, 1.23, 1.3, 1.38, 1.47, 1.6],
      deadlift: [1.42, 1.61, 1.75, 1.89, 2.02, 2.14, 2.27, 2.44, 2.64],
    },
    '80+': {
      squat: [0.52, 0.79, 0.89, 0.99, 1.11, 1.22, 1.37, 1.52, 1.72],
      bench: [0.61, 0.73, 0.8, 0.86, 0.93, 1.0, 1.1, 1.21, 1.31],
      deadlift: [0.96, 1.12, 1.24, 1.4, 1.5, 1.63, 1.81, 2.07, 2.3],
    },
  },
  // Tabela 3, gratë.
  female: {
    '12-17': {
      squat: [1.01, 1.15, 1.26, 1.36, 1.45, 1.55, 1.65, 1.77, 1.95],
      bench: [0.56, 0.63, 0.7, 0.75, 0.81, 0.87, 0.94, 1.02, 1.14],
      deadlift: [1.26, 1.43, 1.55, 1.66, 1.76, 1.87, 1.98, 2.11, 2.3],
    },
    '18-35': {
      squat: [1.23, 1.4, 1.52, 1.62, 1.72, 1.82, 1.93, 2.07, 2.26],
      bench: [0.67, 0.77, 0.84, 0.9, 0.96, 1.03, 1.1, 1.2, 1.35],
      deadlift: [1.49, 1.68, 1.82, 1.94, 2.06, 2.17, 2.3, 2.45, 2.66],
    },
    '36-59': {
      squat: [1.01, 1.17, 1.3, 1.41, 1.51, 1.61, 1.73, 1.85, 2.05],
      bench: [0.62, 0.7, 0.77, 0.84, 0.9, 0.97, 1.04, 1.14, 1.28],
      deadlift: [1.32, 1.5, 1.64, 1.76, 1.88, 2.0, 2.13, 2.28, 2.51],
    },
    '60-79': {
      squat: [0.72, 0.87, 0.99, 1.08, 1.17, 1.26, 1.36, 1.48, 1.65],
      bench: [0.49, 0.56, 0.62, 0.67, 0.72, 0.77, 0.85, 0.93, 1.04],
      deadlift: [1.11, 1.27, 1.39, 1.49, 1.6, 1.71, 1.85, 1.98, 2.19],
    },
    '80+': {
      squat: [0.29, 0.32, 0.49, 0.55, 0.67, 0.78, 0.9, 0.96, 1.01],
      bench: [0.41, 0.43, 0.46, 0.49, 0.55, 0.59, 0.67, 0.74, 0.92],
      deadlift: [0.61, 0.7, 0.84, 0.97, 1.16, 1.28, 1.47, 1.61, 1.68],
    },
  },
}

/**
 * Kufijtë e brezave (përqindje). V121 kërkonte 10/25/50/75/90, por burimi nuk ka 25 dhe 75: kufijtë e
 * brendshëm janë decilet më të afërta (30, 70), pa interpolim. Teksti i brezit i merr si parametra.
 */
export const BAND_EDGES = [10, 30, 50, 70, 90] as const

export interface NormGroup {
  sex: NormSex
  age: AgeGroup
  /** Gjinia mungonte te profili: krahasohet me burrat. */
  assumedSex: boolean
  /** Mosha mungonte (ose s'ka tabelë): krahasohet me 18–35. */
  assumedAge: boolean
}

export interface NormBand {
  /** 0 = nën kufirin e parë … BAND_EDGES.length = mbi të fundit. */
  index: number
  /** Kufiri i poshtëm (përqindja), null nën të parin. */
  from: number | null
  /** Kufiri i sipërm, null mbi të fundit. */
  to: number | null
  group: NormGroup
}

const LIFT_BY_LIBRARY: Record<string, Lift> = {
  Barbell_Squat: 'squat',
  Barbell_Full_Squat: 'squat',
  'Barbell_Bench_Press_-_Medium_Grip': 'bench',
  Barbell_Deadlift: 'deadlift',
  Sumo_Deadlift: 'deadlift',
}

/** Ushtrimi i garës për një ushtrim të bibliotekës (`exercises.library_id`), ose null. */
export function liftOf(libraryId: string | null | undefined): Lift | null {
  return (libraryId && LIFT_BY_LIBRARY[libraryId]) || null
}

/** Grupi i tabelës: pa gjini burrat, pa moshë (ose nën 12 vjeç) 18–35. */
export function normGroup(person: { sex: string | null | undefined; age: number | null | undefined }): NormGroup {
  const sex = person.sex === 'male' || person.sex === 'female' ? person.sex : null
  const age = typeof person.age === 'number' && Number.isFinite(person.age) ? AGE_GROUPS.find((group) => person.age! >= group.min && (group.max === null || person.age! <= group.max)) : undefined
  return { sex: sex ?? 'male', age: age?.id ?? '18-35', assumedSex: sex === null, assumedAge: !age }
}

/** Brezi i një raporti (kg / kg peshë trupi); një vlerë e barabartë me kufirin hyn te brezi sipër tij. */
export function normBand(lift: Lift, ratio: number, person: { sex: string | null | undefined; age: number | null | undefined }): NormBand {
  const group = normGroup(person)
  const values = NORMS[group.sex][group.age][lift]
  const at = (percentile: number) => values[DECILES.indexOf(percentile as (typeof DECILES)[number])]
  const index = BAND_EDGES.filter((edge) => ratio >= at(edge)).length
  return { index, from: index === 0 ? null : BAND_EDGES[index - 1], to: index === BAND_EDGES.length ? null : BAND_EDGES[index], group }
}

export interface NormRow {
  lift: Lift
  /** Ushtrimi që dha e1RM-në më të mirë (Barbell Full Squat, Sumo Deadlift…). */
  exerciseId: string
  name: string
  e1rmKg: number
  /** Dita e e1RM-së më të mirë. */
  date: string
  /** e1RM ÷ pesha e trupit, me dy shifra si tabelat. */
  ratio: number
  band: NormBand
}

export interface StrengthNorms {
  rows: NormRow[]
  group: NormGroup
  bodyWeightKg: number
}

/** Dritarja e e1RM-së: 8 javë, sot përfshirë. */
export const NORM_WINDOW_DAYS = 56

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * Rreshtat e seksionit: për çdo ushtrim gare me sete në 8 javët e fundit, e1RM më i mirë (nga çdo ushtrim i
 * bibliotekës që i përket, edhe nga programet) ÷ pesha e trupit. Null pa peshë trupi ose pa asnjë rresht.
 */
export function strengthNorms(input: {
  sets: HistorySet[]
  exercises: { id: string; name: string; libraryId: string | null }[]
  bodyWeightKg: number | null
  sex: string | null | undefined
  birthYear: number | null | undefined
  now: Date
}): StrengthNorms | null {
  const { bodyWeightKg, now } = input
  if (!bodyWeightKg || bodyWeightKg <= 0) return null
  const today = localDate(now)
  const start = shiftDate(today, -(NORM_WINDOW_DAYS - 1))
  const recent = input.sets.filter((set) => {
    const day = dayOfSet(set)
    return day >= start && day <= today
  })
  const birthYear = typeof input.birthYear === 'number' && Number.isFinite(input.birthYear) ? input.birthYear : null
  const person = { sex: input.sex, age: birthYear === null ? null : Number(today.slice(0, 4)) - birthYear }
  const best = new Map<Lift, { exerciseId: string; name: string; e1rmKg: number; date: string }>()
  for (const exercise of input.exercises) {
    const lift = liftOf(exercise.libraryId)
    if (!lift) continue
    for (const point of e1rmSeries(recent, exercise.id)) {
      const current = best.get(lift)
      if (!current || point.value > current.e1rmKg) best.set(lift, { exerciseId: exercise.id, name: exercise.name, e1rmKg: point.value, date: point.date })
    }
  }
  const rows = LIFTS.flatMap((lift) => {
    const top = best.get(lift)
    if (!top) return []
    const ratio = round2(top.e1rmKg / bodyWeightKg)
    return [{ lift, ...top, ratio, band: normBand(lift, ratio, person) }]
  })
  if (rows.length === 0) return null
  return { rows, group: normGroup(person), bodyWeightKg }
}
