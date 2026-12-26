import { useGatedQuery } from '@/components/layout/page-gate'
import { store } from '@/data/app-data'
import { trainingProgress } from '@/data/progress'
import { useToday } from '@/lib/use-today'

/** Forca, volumi dhe ushqimi i 7 ditëve, të lexuara njëherësh për pjesët e Progresit. */
export function useTrainingProgress() {
  const today = useToday()
  return useGatedQuery(() => trainingProgress(store, store.now()), [today])
}
