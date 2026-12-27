import { Sheet } from '@/components/layout/sheet'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { capitalize, monthName } from './history-format'

// Fleta e muajve (V263c): vitet me muajt e tyre dhe sa stërvitje kishte secili. Një muaj pa stërvitje brenda historisë
// është i qetë por zgjidhet: edhe shigjetat e kalendarit ndalen te ai (aty janë pushimet dhe pauzat). Para stërvitjes së
// parë dhe pas muajit të sotëm s'ka muaj.

export function MonthsSheet({
  first,
  current,
  selected,
  counts,
  onPick,
  onClose,
}: {
  /** "YYYY-MM" e stërvitjes së parë dhe e muajit të sotëm. */
  first: string
  current: string
  selected: string
  counts: ReadonlyMap<string, number>
  onPick: (month: string) => void
  onClose: () => void
}) {
  const { t, fmt, lang } = useI18n()
  const years: number[] = []
  for (let year = Number(current.slice(0, 4)); year >= Number(first.slice(0, 4)); year--) years.push(year)
  return (
    <Sheet title={t('history.months.title')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {years.map((year) => {
          const months = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
          const total = months.reduce((sum, key) => sum + (counts.get(key) ?? 0), 0)
          return (
            <section key={year} aria-label={String(year)} className="flex flex-col gap-1.5">
              <h3 className="flex items-baseline justify-between gap-2">
                <span className="type-title tabular-nums">{year}</span>
                <span className="type-caption text-muted-foreground tabular-nums">{t('history.months.count', { count: total })}</span>
              </h3>
              <ul className="grid grid-cols-3 gap-1.5">
                {months.map((key, index) => {
                  if (key < first || key > current) return <li key={key} aria-hidden />
                  const count = counts.get(key) ?? 0
                  const name = capitalize(monthName(fmt, year, index), lang)
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        aria-label={t('history.months.month', { month: `${name} ${year}`, count })}
                        aria-current={key === selected ? 'date' : undefined}
                        onClick={() => onPick(key)}
                        className={cn(
                          'flex min-h-row w-full min-w-0 flex-col items-center justify-center rounded-md border px-1 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                          key === selected ? 'border-foreground bg-foreground text-background' : count > 0 ? 'border-subtle bg-surface-2' : 'border-border text-muted-foreground',
                        )}
                      >
                        <span className="max-w-full text-sm leading-5 font-semibold wrap-anywhere">{name}</span>
                        <span className={cn('text-[13px] leading-4 tabular-nums', key !== selected && 'text-muted-foreground')}>{count > 0 ? fmt.number(count) : '–'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </Sheet>
  )
}
