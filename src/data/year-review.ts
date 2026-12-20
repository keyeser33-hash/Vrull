import { reviewYear, type YearReview, yearReview } from '@/progress/year-review'
import { currentFoodDate } from './nutrition'
import type { LocalStore } from './store'
import { trainingHistory } from './training'
import { trainingWeeks } from './weekly-goals'

// Viti yt në Vrull (V157, SPEC §0.3v) nga baza lokale: seancat e mbyllura, setet, emrat e ushtrimeve dhe javët e
// stërvitjes. Rregullat jetojnë te `progress/year-review.ts`; asgjë nuk ruhet. "E parë" e rrethit ruhet vetëm në
// telefon (`today/stories.ts`). Pesha, matjet, ushqimi dhe uji nuk lexohen këtu.

const dateOf = (value: unknown) => String(value ?? '').slice(0, 10)

/** Viti `year` deri sot (dita e ushqimit); null për një vit që s'ka ardhur ose pa seancë të mbyllur. */
export async function yearReviewOf(store: LocalStore, year: number): Promise<YearReview | null> {
  const today = await currentFoodDate(store, store.now())
  if (year > Number(today.slice(0, 4))) return null
  const [rows, history, exercises, weeks] = await Promise.all([store.all('workout_sessions'), trainingHistory(store), store.all('exercises'), trainingWeeks(store)])
  return yearReview({
    year,
    today,
    sessions: rows
      .filter((row) => row.status === 'completed')
      .map((row) => ({ id: row.id, date: dateOf(row.date), startedAt: (row.started_at as string | null) ?? null, endedAt: (row.ended_at as string | null) ?? null })),
    sets: history.sets,
    names: new Map(exercises.map((row) => [row.id, String(row.name ?? '')])),
    weeks,
  })
}

/**
 * Viti që tregojnë rrethi "Viti yt" te Sot dhe rreshti te Progresi, me stërvitjet e mbyllura të tij: nga 20 dhjetori
 * deri më 7 janar (në janar viti i kaluar), vetëm kur ai vit ka të paktën një seancë të mbyllur; përndryshe null.
 */
export async function availableReviewYear(store: LocalStore, today?: string): Promise<{ year: number; sessions: number } | null> {
  const date = today ?? (await currentFoodDate(store, store.now()))
  const year = reviewYear(date)
  if (year === null) return null
  const prefix = `${year}-`
  const sessions = (await store.all('workout_sessions')).filter((row) => row.status === 'completed' && dateOf(row.date).startsWith(prefix) && dateOf(row.date) <= date).length
  return sessions > 0 ? { year, sessions } : null
}
