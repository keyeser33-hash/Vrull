import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'
import type { SlotProgress } from '@/program/session-progress'

// Pjesët e rreshtave të listës së ushtrimeve, të përbashkëta për seancën e programit dhe të lirën.

/** Kufiri i butonave me kontur mbi fletë: `subtle` (dekor), si te bordi; `border` mbi `surface` del pothuajse i padukshëm. */
export const SHEET_OUTLINE = 'border-subtle'

/** "4/4" për syrin, "4 nga 4 sete" për lexuesin e ekranit. */
export function SetCount({ entry }: { entry: SlotProgress }) {
  const { t, fmt } = useI18n()
  return (
    <span className="shrink-0 font-display text-lg font-bold text-muted-foreground tabular-nums">
      <span aria-hidden>
        {fmt.number(entry.done)}/{fmt.number(entry.slot.sets)}
      </span>
      <span className="sr-only">{t('session.list.countSpoken', { done: entry.done, sets: entry.slot.sets })}</span>
    </span>
  )
}

/** Miniatura e ushtrimit (bardh e zi, 44 px), me shenjën e të bërit kur setet mbaruan. */
export function Thumb({ libraryId, done }: { libraryId: string | null; done: boolean }) {
  const { t } = useI18n()
  return (
    <span className="relative shrink-0">
      <ExercisePhoto libraryId={libraryId} size="square" ground="card" />
      {done ? (
        <span role="img" aria-label={t('session.list.done')} className="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-pill border-2 border-surface bg-foreground text-background">
          <Icon name="zgjedhur" size={12} />
        </span>
      ) : null}
    </span>
  )
}
