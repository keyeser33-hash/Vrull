import { METRICS, movingAverage } from '@/progress/metrics'
import { type StrengthNorms, strengthNorms } from '@/progress/strength-norms'
import { metricHistory } from './progress'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import { trainingHistory } from './training'

// Forca kundrejt garuesve (V121): leximi për seksionin e Progresit. Pesha e trupit është mesatarja
// 7-ditore e fundit, si paneli i peshës te Progresi (`progressView`); gjinia dhe viti i lindjes nga
// `user_settings`. Logjika e brezave: `src/progress/strength-norms.ts`.

const numberOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

export async function strengthAgainstNorms(store: LocalStore, now: Date): Promise<StrengthNorms | null> {
  const [history, exercises, weights, settings] = await Promise.all([trainingHistory(store), store.all('exercises'), metricHistory(store, METRICS[0].key), settingsRow(store)])
  return strengthNorms({
    sets: history.sets,
    exercises: exercises.map((row) => ({ id: row.id, name: String(row.name ?? ''), libraryId: typeof row.library_id === 'string' ? row.library_id : null })),
    bodyWeightKg: movingAverage(weights).at(-1)?.value ?? null,
    sex: typeof settings?.sex === 'string' ? settings.sex : null,
    birthYear: numberOrNull(settings?.birth_year),
    now,
  })
}
