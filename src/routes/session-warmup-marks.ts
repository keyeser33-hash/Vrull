import { useState } from 'react'
import { safeStorage } from '@/lib/safe-storage'
import type { WarmupSet } from '@/program/warmup'

// Shenjat "e bërë" të ngrohjes (V156): vetëm në telefon, për seancën dhe ushtrimin, te një çelës i vetëm
// (`th:warmup`) që seanca tjetër e mbishkruan; asnjë set nuk ruhet dhe asgjë nuk sinkronizohet.

const STORAGE_KEY = 'th:warmup'

/** Seti i ngrohjes si "pesha × përsëritjet", që shenja të mbetet kur pesha e punës ndryshon pak. */
const markOf = (set: WarmupSet) => `${set.weightKg}x${set.reps}`

function readMarks(sessionId: string, slotId: string): string[] {
  try {
    const saved = JSON.parse(safeStorage.getItem(STORAGE_KEY) ?? 'null') as { sessionId?: unknown; slotId?: unknown; done?: unknown } | null
    if (saved?.sessionId !== sessionId || saved.slotId !== slotId || !Array.isArray(saved.done)) return []
    return saved.done.filter((mark): mark is string => typeof mark === 'string')
  } catch {
    return []
  }
}

/** Setet e ngrohjes të shënuara si të bëra për këtë seancë dhe ushtrim, dhe ndërrimi i një shenje. */
export function useWarmupMarks(sessionId: string, slotId: string) {
  const [marks, setMarks] = useState(() => readMarks(sessionId, slotId))
  // Nga gjendja e fundit, që dy prekje të shpejta të mos humbasin njëra-tjetrën; shkrimi është i njëjtë sa herë të thirret.
  const toggle = (set: WarmupSet) => {
    const mark = markOf(set)
    setMarks((current) => {
      const next = current.includes(mark) ? current.filter((entry) => entry !== mark) : [...current, mark]
      safeStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, slotId, done: next }))
      return next
    })
  }
  return { isDone: (set: WarmupSet) => marks.includes(markOf(set)), toggle }
}

export type WarmupMarks = ReturnType<typeof useWarmupMarks>
