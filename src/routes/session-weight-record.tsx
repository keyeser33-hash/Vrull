import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'

// "Pesha më e madhe për N përsëritje" (§6, V217): lloji i dytë i rekordit, si rresht i qetë pa kupë dhe
// pa festim, me të njëjtin emër te pushimi, "Kontrollo setet" dhe mbyllja.

export function useWeightRecordText() {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  return (record: { weightKg: number; reps: number }) => t('session.record.weight', { count: record.reps, weight: formatWeight(fmt, record.weightKg, unit) })
}

export function WeightRecordLine({ record, exercise, className }: { record: { weightKg: number; reps: number }; exercise?: string; className?: string }) {
  const text = useWeightRecordText()
  return <p className={cn('type-caption text-muted-foreground tabular-nums', className)}>{exercise ? `${exercise} · ${text(record)}` : text(record)}</p>
}
