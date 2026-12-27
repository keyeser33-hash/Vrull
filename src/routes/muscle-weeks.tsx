import { Link } from 'react-router'
import { WEEKLY_TARGET } from '@/body/body-map'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { buttonVariants } from '@/components/ui/button-variants'
import { Button } from '@/components/ui/button'
import { store, useLocalQuery } from '@/data/app-data'
import { muscleWeeksView } from '@/data/muscle-weeks'
import { muscleName, programBlockName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { useToday } from '@/lib/use-today'
import { type MuscleWeek, weeksSummary } from '@/progress/muscle-weeks'
import { dayText } from './progress-text'

// Setet për muskul ndër javë (V244): fleta `?javet=<grupi>` me 12 shtylla, brezin e objektivit, fazat dhe fjalinë.
// Hapet nga rreshti i muskulit te Progresi › Volumi javor dhe nga fleta e muskulit te Trupi.

export const WEEKS_SHEET = 'javet'

/** Java e papërfunduar: vija të pjerrëta me ngjyrën e të dhënave. */
const STRIPES = 'repeating-linear-gradient(135deg, var(--color-data) 0 2px, transparent 2px 5px)'

/** Butoni te fleta e muskulit te Trupi, me fletën e vet sipër asaj. */
export function MuscleWeeksButton({ group }: { group: string }) {
  const { t } = useI18n()
  const [shown, show, close] = useSheetParam(WEEKS_SHEET)
  return (
    <>
      <Button variant="outline" className="shrink-0" onClick={() => show(group)}>
        {t('muscleweeks.open')}
      </Button>
      {shown === group ? <MuscleWeeksSheet group={group} onClose={() => void close()} /> : null}
    </>
  )
}

export function MuscleWeeksSheet({ group, onClose, toBody = false }: { group: string; onClose: () => void; /** Me lidhjen te Trupi (nga Progresi). */ toBody?: boolean }) {
  const { t, fmt } = useI18n()
  const today = useToday()
  const weeks = useLocalQuery(() => muscleWeeksView(store, group, store.now()), [group, today])
  if (weeks === null) return null
  const name = muscleName(t, group)
  const { min, max } = WEEKLY_TARGET
  return (
    <Sheet title={name} description={t('muscleweeks.description', { min: fmt.number(min), max: fmt.number(max) })} onClose={onClose}>
      {weeks ? <Weeks name={name} weeks={weeks} /> : <div aria-hidden className="h-52 shrink-0 rounded-lg bg-surface-2" />}
      {toBody ? (
        <Link to={`/progresi/trupi?pamja=volumi&muskuli=${group}`} className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}>
          {t('muscleweeks.body')}
        </Link>
      ) : null}
    </Sheet>
  )
}

function Weeks({ name, weeks }: { name: string; weeks: MuscleWeek[] }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const { min, max } = WEEKLY_TARGET
  const scale = Math.max(max, ...weeks.map((week) => week.sets))
  const at = (value: number) => `${(value / scale) * 100}%`
  const { below, total } = weeksSummary(weeks)
  const phases = phasesOf(weeks)
  // Vija e hollë ku nis një fazë tjetër.
  const starts = new Set(phases.slice(1).map((phase) => phase.from))
  const label = (week: MuscleWeek) => {
    const values = { date: dayText(i18n, week.monday), value: fmt.number(week.sets), count: week.sets }
    if (week.current) return t('muscleweeks.weekCurrent', values)
    if (week.mark) return t('muscleweeks.weekMarked', { ...values, mark: t(`muscleweeks.${week.mark}`) })
    return week.beforeStart ? t('muscleweeks.weekBefore', values) : t('muscleweeks.week', values)
  }
  return (
    <>
      <p className="type-body-l shrink-0 tabular-nums">
        {total === 0 ? t('muscleweeks.notYet', { muscle: name }) : below === 0 ? t('muscleweeks.belowNone', { muscle: name, count: total }) : t('muscleweeks.belowSome', { muscle: name, below: fmt.number(below), count: total })}
      </p>
      <figure className="flex shrink-0 flex-col gap-1.5">
        <div className="relative flex gap-1.5">
          {/* Numrat e brezit, majtas, në lartësinë e vijave të tij. */}
          <div aria-hidden className="relative mt-4 h-36 w-5 shrink-0 text-right text-[11px] leading-none text-muted-foreground tabular-nums">
            {[min, max].map((value) => (
              <span key={value} className="absolute right-0 translate-y-1/2" style={{ bottom: at(value) }}>
                {fmt.number(value)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1 pt-4">
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-36">
              <div className="absolute inset-x-0 border-y border-muted-foreground/50 bg-surface-2" style={{ bottom: at(min), height: at(max - min) }} />
            </div>
            <ol aria-label={t('muscleweeks.chart', { muscle: name })} className="relative grid h-36 grid-cols-12 items-end gap-1 border-b border-border">
              {weeks.map((week) => (
                <li key={week.monday} aria-label={label(week)} className={cn('relative flex h-full flex-col justify-end', starts.has(week.monday) && 'before:absolute before:inset-y-0 before:-left-0.5 before:border-l before:border-dashed before:border-foreground')}>
                  {week.beforeStart ? null : (
                    <>
                      <span aria-hidden className="absolute inset-x-0 mb-0.5 text-center text-[11px] leading-none font-semibold whitespace-nowrap tabular-nums" style={{ bottom: at(week.sets) }}>
                        {fmt.number(week.sets)}
                      </span>
                      <span
                        aria-hidden
                        className={cn('rounded-t-[4px]', week.current ? 'border border-b-0 border-data' : week.mark ? 'bg-muted-foreground' : 'bg-data')}
                        style={{ height: at(week.sets), minHeight: week.sets > 0 ? 3 : 0, ...(week.current && week.sets > 0 ? { backgroundImage: STRIPES } : {}) }}
                      />
                    </>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div aria-hidden className="ml-[26px] flex justify-between text-[11px] leading-4 text-muted-foreground tabular-nums">
          <span>{dayText(i18n, weeks[0].monday)}</span>
          <span>{t('muscleweeks.now')}</span>
        </div>
        {weeks.some((week) => week.mark) ? (
          <div aria-hidden className="ml-[26px] grid grid-cols-12 gap-1 text-center text-[11px] leading-4 font-semibold text-muted-foreground">
            {weeks.map((week) => (
              <span key={week.monday}>{week.mark === 'pause' ? 'P' : week.mark === 'light' ? 'L' : ''}</span>
            ))}
          </div>
        ) : null}
        <figcaption className="type-caption text-muted-foreground">
          {t('muscleweeks.unfinished')}
          {weeks.some((week) => week.mark) ? ` ${t('muscleweeks.marked')}` : null}
        </figcaption>
      </figure>
      {phases.length > 0 ? (
        <section aria-labelledby="weeks-phases" className="flex shrink-0 flex-col gap-1">
          <h3 id="weeks-phases" className="type-label text-muted-foreground">
            {t('muscleweeks.phases')}
          </h3>
          <ul className="flex flex-col">
            {phases.map((phase) => (
              <li key={phase.from} className="flex min-h-9 items-center justify-between gap-3 border-t border-border first:border-t-0 type-body">
                <span className="min-w-0 truncate">{programBlockName(t, phase.name, phase.template)}</span>
                <span className="shrink-0 type-caption text-muted-foreground tabular-nums">{t('muscleweeks.phaseRange', { from: dayText(i18n, phase.from), to: dayText(i18n, shiftDate(phase.to, 6)) })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

/** Javët me të njëjtën fazë njëra pas tjetrës; një javë pa stërvitje nuk e ndan. */
function phasesOf(weeks: MuscleWeek[]) {
  const phases: { key: string; name: string; template: string | null; from: string; to: string }[] = []
  for (const { monday, phase } of weeks) {
    if (!phase) continue
    const last = phases.at(-1)
    if (last?.key === phase.key) last.to = monday
    else phases.push({ ...phase, from: monday, to: monday })
  }
  return phases
}
