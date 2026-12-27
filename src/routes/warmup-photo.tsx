import { useEffect, useState } from 'react'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { cn } from '@/lib/cn'
import { useReducedMotion } from '@/lib/music-hooks'

// Dy fotot e lëvizjes që ndërrohen (V229). Me lëvizje të reduktuar rrinë pranë e pranë, pa ndërruar.

const SWAP_MS = 900

export function AlternatingPhoto({ libraryId, running }: { libraryId: string; running: boolean }) {
  const reduced = useReducedMotion()
  const [end, setEnd] = useState(false)
  useEffect(() => {
    if (!running || reduced) return
    const id = window.setInterval(() => setEnd((value) => !value), SWAP_MS)
    return () => window.clearInterval(id)
  }, [running, reduced])
  if (reduced) {
    return (
      <div className="grid w-full shrink-0 grid-cols-2 gap-2">
        <ExercisePhoto libraryId={libraryId} className="aspect-[3/2] h-auto w-full rounded-lg" />
        <ExercisePhoto libraryId={libraryId} frame="end" className="aspect-[3/2] h-auto w-full rounded-lg" />
      </div>
    )
  }
  return (
    <div data-frame={end ? 'end' : 'start'} className="relative aspect-[3/2] h-60 min-h-28 w-auto max-w-full shrink self-center">
      {(['start', 'end'] as const).map((frame) => (
        <ExercisePhoto key={frame} libraryId={libraryId} frame={frame} className={cn('absolute inset-0 size-full rounded-lg', (frame === 'end') !== end && 'opacity-0')} />
      ))}
    </div>
  )
}
