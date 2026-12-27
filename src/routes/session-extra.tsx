import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import type { SessionProgress } from '@/program/session-progress'
import type { TrainingSnapshot } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { extraSlots, takesAnother, techniqueSet } from '@/program/extra-work'
import { FreeSetCount } from './session-free'

// "Edhe një set" te seanca (V241b): te pushimi pas setit të fundit të një ushtrimi, te ushtrimi i bërë dhe te "Kontrollo
// setet". Shkrimet: `data/extra-work.ts`; ushtrimi i shtuar ka të njëjtat butona si stërvitja e lirë.

export function AnotherSetButton({ exercise, onAdd, className }: { exercise: string; onAdd: () => void; className?: string }) {
  const { t } = useI18n()
  return (
    <Button variant="outline" ground="page" className={className} aria-label={t('extra.set.addFor', { exercise })} onClick={onAdd}>
      <Icon name="plus" size={18} />
      {t('extra.set.add')}
    </Button>
  )
}

/** Poshtë tabelës së seteve te një stërvitje e programit: "Edhe një set" pas të fundit, dhe heqja e një rreshti ende bosh. */
export function ExtraSetCount({
  entry,
  slots,
  dropped,
  exercise,
  onChange,
}: {
  entry: SessionProgress['slots'][number]
  slots: TrainingSnapshot['plan']['slots']
  dropped: TrainingSnapshot['dropped']
  exercise: string
  onChange: (change: 1 | -1) => void
}) {
  const { t } = useI18n()
  const { slot, done } = entry
  // "Jo sot" me sete të bëra (V270f): setet janë të planit, dhe s'ka rresht për t'u hequr.
  if (dropped.some((other) => other.slotId === slot.slotId)) return null
  if (extraSlots(slots).some((other) => other.slotId === slot.slotId)) return <FreeSetCount sets={slot.sets} done={done} onChange={(sets) => onChange(sets > slot.sets ? 1 : -1)} />
  if (takesAnother(entry, dropped)) return <AnotherSetButton exercise={exercise} onAdd={() => onChange(1)} />
  if (done < techniqueSet(slot)) return null
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="type-caption text-muted-foreground">{t('extra.set.note')}</p>
      <Button variant="ghost" className="shrink-0" aria-label={t('extra.set.removeFor', { exercise })} onClick={() => onChange(-1)}>
        {t('extra.set.remove')}
      </Button>
    </div>
  )
}
