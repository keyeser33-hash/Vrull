import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { Sheet } from '@/components/layout/sheet'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, formatWeightNumber, type WeightUnit } from '@/lib/weight-unit'
import type { WarmupSet } from '@/program/warmup'
import type { WarmupMarks as Marks } from './session-warmup-marks'

// Ngrohja te seanca (V156, SPEC §0.3v; si "Warm-up calculator" i Hevy): rreshti "Ngrohja · 3 sete" nën
// nëntitullin e setit të parë të ushtrimit të parë të rëndë, me peshat × përsëritjet në një vështrim, dhe
// fleta me setet (40/60/80 %, shufra bosh, disqet për anë). Shenjat "e bërë" jetojnë vetëm në telefon
// (`session-warmup-marks.ts`); ngrohja nuk ruhet si set.

/** Rreshti nën nëntitullin e setit: sa sete, sa u bënë, dhe peshat × përsëritjet; prekja hap fletën. */
export function WarmupRow({ sets, marks, unit, joined = false, onOpen }: { sets: WarmupSet[]; marks: Marks; unit: WeightUnit; joined?: boolean; onOpen: () => void }) {
  const { t, fmt } = useI18n()
  const done = sets.filter(marks.isDone).length
  const title =
    done === sets.length ? t('warmup.row.done') : done > 0 ? t('warmup.row.progress', { done, total: sets.length }) : t('warmup.row.sets', { count: sets.length })
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cn(
        surfaceClass,
        'flex min-h-row w-full items-center gap-3 rounded-lg px-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        // Nën "Ngrohja me hapa": e njëjta kartë, me një vijë ndarëse.
        joined && 'rounded-t-none border-t-border',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body-strong tabular-nums">{title}</span>
        <span className="type-caption text-muted-foreground tabular-nums">
          {sets.map((set) => t('warmup.set', { weight: formatWeightNumber(fmt, set.weightKg, unit), reps: set.reps })).join(' · ')}
        </span>
      </span>
      <Icon name={done === sets.length ? 'zgjedhur' : 'chevron-djathtas'} size={20} className={done === sets.length ? 'text-foreground' : 'text-muted-foreground'} />
    </button>
  )
}

/**
 * Fleta e ngrohjes: pesha e punës (me shufrën te ushtrimet me shufër), çdo set si kuti që shënohet, me
 * përqindjen ose "Shufra bosh" dhe disqet për anë (vetëm në kg, si te karta e setit).
 */
export function WarmupSheet({
  sets,
  marks,
  workKg,
  barKg,
  unit,
  onClose,
}: {
  sets: WarmupSet[]
  marks: Marks
  workKg: number
  /** Shufra e ushtrimit, kur ushtrimi është me shufër dhe ka shufër. */
  barKg: number | null
  unit: WeightUnit
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const weight = formatWeight(fmt, workKg, unit)
  return (
    <Sheet
      title={t('warmup.title')}
      description={barKg ? t('warmup.sheet.forBar', { weight, bar: formatWeight(fmt, barKg, unit) }) : t('warmup.sheet.for', { weight })}
      onClose={onClose}
      footer={
        <Button variant="secondary" size="lg" className="w-full" onClick={onClose}>
          {t('warmup.sheet.back')}
        </Button>
      }
    >
      <ul role="group" aria-label={t('warmup.title')} className="flex flex-col">
        {sets.map((set) => {
          const checked = marks.isDone(set)
          const plates = unit === 'kg' && set.plates?.length ? t('session.perSide', { plates: set.plates.map((plate) => fmt.number(plate)).join(' + ') }) : null
          const label = set.percent === null ? t('warmup.emptyBar') : t('warmup.percent', { percent: set.percent })
          return (
            <li key={`${set.percent ?? 'bar'}:${set.weightKg}`} className="border-b border-border last:border-b-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => marks.toggle(set)}
                className="flex min-h-row w-full items-center gap-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-sm border-2',
                    checked ? 'border-foreground bg-foreground text-background' : 'border-subtle text-transparent',
                  )}
                >
                  <Icon name="zgjedhur" size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-display text-xl font-bold tabular-nums">{t('warmup.set', { weight: formatWeight(fmt, set.weightKg, unit), reps: set.reps })}</span>
                  <span className="type-caption text-muted-foreground tabular-nums">{plates ? `${label} · ${plates}` : label}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="type-caption text-muted-foreground">{t('warmup.sheet.note')}</p>
    </Sheet>
  )
}
