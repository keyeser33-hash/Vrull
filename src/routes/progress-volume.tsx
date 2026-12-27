import { Link } from 'react-router'
import { WEEKLY_TARGET } from '@/body/body-map'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { surfaceClass } from '@/components/ui/surface'
import type { ComplianceDay, VolumeRow } from '@/data/progress'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { percentOf } from '@/progress/weekly-goals'
import { MuscleWeeksSheet, WEEKS_SHEET } from './muscle-weeks'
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

/**
 * Volumi javor si te Trupi (V221a): kryesori 1 set, ndihmësi 0,5. Brezi 10–20 është sfondi më i çelët i
 * shiritit, me dy vijat e kufijve mbi mbushjen. Prekja e një muskuli hap 12 javët e tij (V244).
 */
function Volume({ rows }: { rows: VolumeRow[] }) {
  const { t, fmt } = useI18n()
  const [shown, show, close] = useSheetParam(WEEKS_SHEET)
  if (rows.length === 0) return null
  // Pas një pushimi të gjatë një fjali, jo një listë me "0 · 0" për çdo muskul; dy javët e fundit janë bosh te të gjithë.
  const idle = rows.every((row) => row.thisWeek === 0 && row.lastWeek === 0)
  const { min, max } = WEEKLY_TARGET
  const scale = Math.max(max, ...rows.map((row) => row.thisWeek))
  const at = (value: number) => `${(value / scale) * 100}%`
  const focus = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground'
  return (
    <section aria-labelledby="volume-title" className="flex flex-col gap-2">
      <h2 id="volume-title" className="type-label text-muted-foreground">
        {t('progress.volumeTitle')}
      </h2>
      <div className={cn(surfaceClass, 'flex flex-col rounded-lg px-4 pt-4 pb-1 tabular-nums')}>
        <span className="pb-1 type-caption text-muted-foreground">{idle ? t('progress.volumeIdle') : t('progress.volumeTarget', { min, max })}</span>
        <ul className="flex flex-col">
          {(idle ? [] : rows).map((row) => {
            const name = muscleName(t, row.group.id)
            return (
              <li key={row.group.id}>
                <button
                  type="button"
                  aria-label={`${t('muscleweeks.openFor', { muscle: name })}. ${fmt.number(row.thisWeek)} ${t('progress.thisWeek')}, ${fmt.number(row.lastWeek)} ${t('progress.lastWeek')}`}
                  onClick={() => show(row.group.id)}
                  className={cn('flex min-h-touch w-full flex-col justify-center gap-1.5 py-1.5 text-left', focus)}
                >
                  <span className="flex items-baseline justify-between gap-3 type-caption">
                    <span>{name}</span>
                    <span className="text-muted-foreground">
                      <b className="font-semibold text-foreground">{fmt.number(row.thisWeek)}</b> {t('progress.thisWeek')} · {fmt.number(row.lastWeek)} {t('progress.lastWeek')}
                    </span>
                  </span>
                  <span aria-hidden className="relative block h-1.5 overflow-hidden rounded-pill bg-surface-2">
                    <span className="absolute inset-y-0 bg-track" style={{ left: at(min), width: at(max - min) }} />
                    <span className="absolute inset-y-0 left-0 rounded-pill bg-data" style={{ width: at(row.thisWeek) }} />
                    <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground" style={{ left: at(min) }} />
                    <span className="absolute inset-y-0 w-0.5 -translate-x-full bg-foreground" style={{ left: at(max) }} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <Link to="/progresi/trupi?pamja=volumi" className={cn('flex min-h-touch items-center border-t border-border type-caption font-semibold text-ember-text', focus)}>
          {t('muscleweeks.body')}
        </Link>
      </div>
      {shown ? <MuscleWeeksSheet group={shown} onClose={() => void close()} toBody /> : null}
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
            const percent = day.target ? percentOf(day.kcal, day.target) : null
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
            const percent = day.target ? percentOf(day.kcal, day.target) : null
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
