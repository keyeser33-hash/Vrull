import { useState } from 'react'
import { useGatedQuery } from '@/components/layout/page-gate'
import { store } from '@/data/app-data'
import { trainingProgress } from '@/data/progress'

/** Forca, volumi dhe ushqimi i 7 ditëve, të lexuara njëherësh për pjesët e Progresit. */
export function useTrainingProgress() {
  const [now] = useState(() => store.now())
  return useGatedQuery(() => trainingProgress(store, now), [])
}
