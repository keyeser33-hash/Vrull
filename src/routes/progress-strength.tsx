import type { ReactNode } from 'react'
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
import { useToday } from '@/lib/use-today'
import { shownChangeKg, weightUnit as phoneUnit } from '@/lib/weight-unit'
import type { StrengthAverage } from '@/progress/main-lifts'
import { liftPercent } from '@/progress/stage-review'
import { type StrengthRow, strengthShown } from '@/progress/strength'
import { outlookDetail } from './goal-format'
import { changeText, dayText, deltaText, numberText, valueText, WEIGHT } from './progress-text'
import { useTrainingProgress } from './progress-training'

// Progresi › Forca (bordi "Progresi"; V186d, V188).

const STRENGTH_ROWS = 8

type Outlooks = ReadonlyMap<string, LiftOutlook>
type Pinned = { goals: ReadonlySet<string>; stalled: ReadonlySet<string> }

/** Forca (bordi "Progresi"): ndryshimi i ushtrimeve kryesore në 28 ditë (V218b), pastaj lista e tyre. */
export function StrengthSection() {
  const progress = useTrainingProgress()
  const today = useToday()
  const outlooks = useGatedQuery(() => liftOutlooks(store), [today])
  if (!progress || !outlooks) return null
  const ids = (match: (outlook: LiftOutlook) => boolean) => new Set([...outlooks].flatMap(([id, outlook]) => (match(outlook) ? [id] : [])))
  const pinned = { goals: ids((outlook) => outlook.goal !== null), stalled: ids((outlook) => outlook.stall !== null) }
  return <Strength rows={listed(progress.strength, progress.main, pinned)} average={progress.average} outlooks={outlooks} hasGoal={pinned.goals.size > 0} />
}

/**
 * Lista (V218d): ata me synim të parët, pastaj ushtrimet kryesore dhe ata që kanë ngecur. Pa asnjë ushtrim kryesor
 * (vetëm izolime, ose një pushim i gjatë) mbeten tetë më të fundit, si më parë.
 */
function listed(rows: StrengthRow[], main: readonly string[], pinned: Pinned): StrengthRow[] {
  const lifts = main.flatMap((id) => rows.find((row) => row.exerciseId === id) ?? [])
  // Ata me synim dhe të ngecurit nuk mbeten jashtë (V218d).
  if (lifts.length === 0) return strengthShown(rows, pinned, Math.max(STRENGTH_ROWS, rows.filter((row) => pinned.goals.has(row.exerciseId) || pinned.stalled.has(row.exerciseId)).length))
  const others = rows.filter((row) => !main.includes(row.exerciseId))
  const goals = others.filter((row) => pinned.goals.has(row.exerciseId))
  const stalled = others.filter((row) => pinned.stalled.has(row.exerciseId) && !pinned.goals.has(row.exerciseId))
  const shown = [...lifts, ...stalled, ...goals]
  return strengthShown(shown, pinned, shown.length)
}

/**
 * Rreshti nën emër: ndryshimi i 1RM-së në 28 ditë dhe synimi bashkë (V218d); pa synim, ngecja ose ndryshimi me datën e
 * vet. Rritja dallohet nga shenja "+" dhe nga shkronjat më të forta, jo vetëm nga ngjyra.
 */
function strengthDetail(i18n: I18n, row: StrengthRow, outlooks: Outlooks): ReactNode {
  const today = localDate(store.now())
  // I njëjti prag dhe të njëjtët numra si te "{count} nga {total} u rritën".
  const delta = row.change ? shownChangeKg(row.change.from.value, row.latest.value, phoneUnit.get()) : 0
  const up = row.change !== null && liftPercent({ fromKg: row.change.from.value, toKg: row.latest.value }) >= 1
  const grew = (text: string) => (up ? <span className="font-semibold text-data tabular-nums">{text}</span> : text)
  // Ngecja matet kundrejt më të mirës së muajve: kur rreshti u rrit, nuk thotë njëkohësisht "pa rritje".
  const found = outlooks.get(row.exerciseId)
  const outlook = up && found ? { ...found, stall: null } : found
  if (outlook?.goal && row.change) {
    return (
      <>
        {grew(delta === 0 ? i18n.t('progress.strength.noChange') : deltaText(i18n, WEIGHT, delta))}
        {' · '}
        {outlookDetail(i18n, outlook, phoneUnit.get(), today, { after: true })}
      </>
    )
  }
  const own = outlookDetail(i18n, outlook, phoneUnit.get(), today)
  if (own) return own
  return row.change ? grew(changeText(i18n, WEIGHT, row.change)) : dayText(i18n, row.latest.date)
}

/** Ushtrimi i parë kur s'ka mesatare: pa asnjë krahasim, synim a ngecje thuhet kur del ndryshimi (V218b). */
function leadDetail(i18n: I18n, row: StrengthRow, outlooks: Outlooks): ReactNode {
  const outlook = outlooks.get(row.exerciseId)
  const young = !row.change && !outlook?.goal && !outlook?.stall
  return young ? i18n.t('progress.strength.later') : strengthDetail(i18n, row, outlooks)
}

/** "+6%", "−3%", "0%". */
const percentText = ({ fmt }: I18n, percent: number) => `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${fmt.number(Math.abs(percent))}%`

const bigClass = 'font-display text-[72px] leading-[0.85] font-extrabold tracking-[-0.02em] tabular-nums'
const exercisePath = (exerciseId: string) => `/progresi/ushtrimi/${exerciseId}`

function Strength({ rows, average, outlooks, hasGoal }: { rows: StrengthRow[]; average: StrengthAverage | null; outlooks: Outlooks; hasGoal: boolean }) {
  const i18n = useI18n()
  const { t } = i18n
  if (rows.length === 0) {
    return <p className="type-caption text-muted-foreground">{t('progress.strengthEmpty')}</p>
  }
  const [lead, ...rest] = rows
  const listedRows = average ? rows : rest
  return (
    <section aria-labelledby="strength-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="strength-title" className="type-label text-muted-foreground">
          {t('progress.strength')}
        </h2>
        {average ? null : (
          <Link
            to={exercisePath(lead.exerciseId)}
            className="-my-3 -mr-2 flex min-h-12 min-w-0 items-center truncate rounded-md px-2 text-sm font-semibold underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-foreground"
          >
            {lead.name}
          </Link>
        )}
      </div>
      {average ? (
        <div className="flex items-end gap-3">
          <span className={bigClass}>{percentText(i18n, average.percent)}</span>
          <span className="flex min-w-0 flex-col gap-px pb-0.5 text-[15px]">
            <span className="text-muted-foreground">{t('progress.strength.period')}</span>
            <span className="font-semibold text-data tabular-nums">{t('progress.strength.up', { count: average.up, total: average.total })}</span>
          </span>
        </div>
      ) : (
        <div className="flex items-end gap-3">
          <span className={bigClass}>{numberText(i18n, lead.latest.value)}</span>
          <span className="flex min-w-0 flex-col gap-px pb-0.5 text-[15px]">
            <span className="text-muted-foreground">{phoneUnit.get()}</span>
            <span className="text-muted-foreground tabular-nums">{leadDetail(i18n, lead, outlooks)}</span>
          </span>
        </div>
      )}
      {listedRows.length > 0 || !hasGoal ? (
        <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
          {listedRows.map((row) => (
            <LinkRow key={row.exerciseId} to={exercisePath(row.exerciseId)} label={row.name} value={valueText(i18n, WEIGHT, row.latest.value)} detail={strengthDetail(i18n, row, outlooks)} />
          ))}
          {hasGoal ? null : <LinkRow to={`${exercisePath(lead.exerciseId)}?ndrysho=synimi`} label={t('goal.set')} detail={lead.name} />}
        </div>
      ) : null}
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
