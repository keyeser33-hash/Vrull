import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { swapToday } from '@/data/session-swap'
import { keepQuestion, type KeepKey, type LastSwap, rememberKeep } from '@/data/swap-memory'
import { replaceExerciseForBlock } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import type { SessionPlan } from '@/program/types'

// Ndërrimi që mbahet mend (V243): zëvendësuesi i herës së fundit te "Ndrysho ushtrimin", dhe pyetja e qetë
// "Mbaje për gjithë fazën?" te seanca.

/** Rreshti i zëvendësuesit të herës së fundit: foto, emri, pesha dhe data. */
export function LastSwapRow({ swap, busy, onPick }: { swap: LastSwap; busy: boolean; onPick: () => void }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const date = fmt.date(new Date(swap.at), { weekday: false })
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onPick}
      className="flex min-h-row w-full items-center gap-3 py-1.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50"
    >
      <ExercisePhoto libraryId={swap.libraryId} size="square" ground="card" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span lang="en" className="type-body-strong">
          {swap.exercise.name}
        </span>
        <span className="type-caption text-muted-foreground tabular-nums">
          {swap.weightKg ? t('swaps.lastWeight', { weight: formatWeight(fmt, swap.weightKg, weightUnit), date }) : t('swaps.last', { date })}
        </span>
      </span>
    </button>
  )
}

/**
 * "Mbaje për gjithë fazën?" nën emrin e ushtrimit të ndërruar, pa prush. Shfaqet vetëm në seancën ku u pyet
 * për herë të parë; "Po" e bën ndërrimin si "Për gjithë fazën", "Jo" mbahet mend.
 */
export function KeepSwapRow({
  keep,
  plan,
  name,
  planned,
}: {
  keep: KeepKey
  plan: SessionPlan
  /** Emri i ushtrimit të sotëm. */
  name: string
  /** Ushtrimi i programit për slotin. */
  planned: { id: string; name: string }
}) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const due = useLocalQuery(() => keepQuestion(store, keep), [keep.sessionId, keep.workout, keep.slotId, keep.exerciseId])
  useEffect(() => {
    if (due) void rememberKeep(store, keep.slotId, keep.exerciseId, keep.sessionId)
  }, [due, keep.slotId, keep.exerciseId, keep.sessionId])
  if (!due) return null

  async function answer(yes: boolean) {
    setBusy(true)
    if (yes) {
      // "Për gjithë fazën" zëvendëson ushtrimin e programit te plani i tij, jo atë të sotëm.
      const program = { ...plan, slots: plan.slots.map((slot) => (slot.slotId === keep.slotId ? { ...slot, exerciseId: planned.id } : slot)) }
      await replaceExerciseForBlock(store, { plan: program, slotId: keep.slotId, exerciseId: keep.exerciseId })
      await swapToday(store, keep)
    }
    await rememberKeep(store, keep.slotId, keep.exerciseId, yes ? 'yes' : 'no')
    setBusy(false)
  }

  return (
    <section aria-label={t('swaps.keep.title')} className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-3')}>
      <div className="flex flex-col gap-0.5">
        <h2 className="type-body-strong">{t('swaps.keep.title')}</h2>
        <p className="type-caption text-muted-foreground">{t('swaps.keep.text', { exercise: name, planned: planned.name })}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => void answer(true)}>
          {t('swaps.keep.yes')}
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void answer(false)}>
          {t('swaps.keep.no')}
        </Button>
      </div>
    </section>
  )
}
