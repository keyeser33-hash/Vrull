import { Link } from 'react-router'
import { LinkRow } from '@/components/layout/list-group'
import { useGatedQuery } from '@/components/layout/page-gate'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store } from '@/data/app-data'
import { type LiftOutlook, liftOutlooks } from '@/data/exercise-goals'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { weightUnit as phoneUnit } from '@/lib/weight-unit'
import { type StrengthRow, strengthShown } from '@/progress/strength'
import { outlookDetail } from './goal-format'
import { changeText, dayText, numberText, valueText, WEIGHT } from './progress-text'
import { useTrainingProgress } from './progress-training'

// Progresi › Forca (bordi "Progresi"; V186d, V188).

const STRENGTH_ROWS = 8

/** Forca (bordi "Progresi"): ushtrimi i parë me e1RM-në e madhe dhe ndryshimin, pastaj të tjerët si lista. */
export function StrengthSection() {
  const progress = useTrainingProgress()
  const outlooks = useGatedQuery(() => liftOutlooks(store), [])
  if (!progress || !outlooks) return null
  const ids = (match: (outlook: LiftOutlook) => boolean) => new Set([...outlooks].flatMap(([id, outlook]) => (match(outlook) ? [id] : [])))
  const pinned = { goals: ids((outlook) => outlook.goal !== null), stalled: ids((outlook) => outlook.stall !== null) }
  return <Strength rows={strengthShown(progress.strength, pinned, STRENGTH_ROWS)} outlooks={outlooks} />
}

type Outlooks = ReadonlyMap<string, LiftOutlook>

/** Rreshti nën emër: synimi ose ngecja; pa to, ndryshimi i 1RM-së në 28 ditë. */
const strengthDetail = (i18n: I18n, row: StrengthRow, outlooks: Outlooks) =>
  outlookDetail(i18n, outlooks.get(row.exerciseId), phoneUnit.get(), localDate(store.now())) ?? (row.change ? changeText(i18n, WEIGHT, row.change) : dayText(i18n, row.latest.date))

function Strength({ rows, outlooks }: { rows: StrengthRow[]; outlooks: Outlooks }) {
  const i18n = useI18n()
  const { t } = i18n
  if (rows.length === 0) {
    return <p className="type-caption text-muted-foreground">{t('progress.strengthEmpty')}</p>
  }
  const [lead, ...rest] = rows
  return (
    <section aria-labelledby="strength-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="strength-title" className="type-label text-muted-foreground">
          {t('progress.strength')}
        </h2>
        <Link
          to={`/ushtrimi/${lead.exerciseId}`}
          className="-my-3 -mr-2 flex min-h-12 min-w-0 items-center truncate rounded-md px-2 text-sm font-semibold underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-foreground"
        >
          {lead.name}
        </Link>
      </div>
      <div className="flex items-end gap-3">
        <span className="font-display text-[72px] leading-[0.85] font-extrabold tracking-[-0.02em] tabular-nums">{numberText(i18n, lead.latest.value)}</span>
        <span className="flex flex-col gap-px pb-0.5 text-[15px]">
          <span className="text-muted-foreground">{phoneUnit.get()}</span>
          <span className="font-semibold text-data tabular-nums">{strengthDetail(i18n, lead, outlooks)}</span>
        </span>
      </div>
      {rest.length > 0 ? <StrengthList rows={rest} outlooks={outlooks} /> : null}
      <Link
        to="/progresi/rekordet"
        className="-mx-2 flex min-h-12 items-center justify-between gap-2 rounded-md px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-foreground"
      >
        {t('records.link')}
        <Icon name="hap" size={16} className="text-muted-foreground" />
      </Link>
    </section>
  )
}

function StrengthList({ rows, outlooks }: { rows: StrengthRow[]; outlooks: Outlooks }) {
  const i18n = useI18n()
  return (
    <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
      {rows.map((row) => (
        <LinkRow
          key={row.exerciseId}
          to={`/ushtrimi/${row.exerciseId}`}
          label={row.name}
          value={valueText(i18n, WEIGHT, row.latest.value)}
          detail={strengthDetail(i18n, row, outlooks)}
        />
      ))}
    </div>
  )
}
