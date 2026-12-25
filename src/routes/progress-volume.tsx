import { surfaceClass } from '@/components/ui/surface'
import type { ComplianceDay } from '@/data/progress'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import type { VolumeRow } from '@/progress/strength'
import { atNoon } from './progress-text'
import { useTrainingProgress } from './progress-training'

// Progresi › Volumi javor dhe Ushqimi i 7 ditëve.

/** Volumi javor dhe ushqimi i 7 ditëve, pas peshës. */
export function TrainingExtras() {
  const progress = useTrainingProgress()
  if (!progress) return null
  return (
    <>
      <Volume rows={progress.volume} />
      <Compliance days={progress.compliance} />
    </>
  )
}

function Volume({ rows }: { rows: VolumeRow[] }) {
  const { t, fmt } = useI18n()
  if (rows.length === 0) return null
  const max = Math.max(...rows.map((row) => Math.max(row.thisWeek, row.lastWeek)), 1)
  return (
    <section aria-labelledby="volume-title" className="flex flex-col gap-2">
      <h2 id="volume-title" className="type-label text-muted-foreground">
        {t('progress.volumeTitle')}
      </h2>
      <dl className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4 tabular-nums')}>
        {rows.map((row) => (
          <div key={row.group.id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 type-caption">
              <dt>{muscleName(t, row.group.id)}</dt>
              <dd className="text-muted-foreground">
                <b className="font-semibold text-foreground">{fmt.number(row.thisWeek)}</b> {t('progress.thisWeek')} · {fmt.number(row.lastWeek)} {t('progress.lastWeek')}
              </dd>
            </div>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
              <div className="h-full rounded-pill bg-data" style={{ width: `${(row.thisWeek / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Dita ISO e javës (1 = e hënë … 7 = e diel) e një date. */
const isoDay = (date: string) => (atNoon(date).getDay() || 7) as 1 | 2 | 3 | 4 | 5 | 6 | 7

function Compliance({ days }: { days: ComplianceDay[] }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  if (days.every((day) => day.kcal === 0)) return null
  return (
    <section aria-labelledby="compliance-title" className="flex flex-col gap-2">
      <h2 id="compliance-title" className="type-label text-muted-foreground">
        {t('progress.foodTitle')}
      </h2>
      <div className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-4')}>
        <ol className="relative grid h-32 grid-cols-7 items-end gap-2 border-b border-border">
          <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted-foreground" style={{ bottom: `${(100 / 130) * 100}%` }} />
          {days.map((day) => {
            const percent = day.target ? Math.round((day.kcal / day.target) * 100) : null
            const kcal = fmt.number(Math.round(day.kcal))
            const date = fmt.date(atNoon(day.date), { weekday: true })
            return (
              <li
                key={day.date}
                aria-label={percent === null ? t('progress.foodDay', { date, kcal }) : t('progress.foodDayTarget', { date, kcal, percent: String(percent) })}
                className="flex h-full flex-col justify-end"
              >
                <span className="rounded-t-[4px] bg-foreground" style={{ height: `${Math.min(percent ?? 0, 130) / 1.3}%`, minHeight: day.kcal > 0 ? 2 : 0 }} />
              </li>
            )
          })}
        </ol>
        <div aria-hidden className="grid grid-cols-7 gap-2 text-center text-xs leading-4 text-muted-foreground tabular-nums">
          {days.map((day) => {
            const percent = day.target ? Math.round((day.kcal / day.target) * 100) : null
            return (
              <span key={day.date} className="flex flex-col">
                <span className="font-medium text-foreground">{percent === null ? '–' : `${fmt.number(percent)}%`}</span>
                <span>{t(`day.short.${isoDay(day.date)}`)}</span>
              </span>
            )
          })}
        </div>
        <p className="type-caption text-muted-foreground">{t('progress.foodTarget')}</p>
      </div>
    </section>
  )
}
